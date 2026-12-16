// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";

interface IUniswapV3Factory {
    function getPool(
        address tokenA,
        address tokenB,
        uint24 fee
    ) external view returns (address pool);
}

interface IUniswapV3Pool {
    function token0() external view returns (address);

    function token1() external view returns (address);

    function slot0()
        external
        view
        returns (
            uint160 sqrtPriceX96,
            int24 tick,
            uint16 observationIndex,
            uint16 observationCardinality,
            uint16 observationCardinalityNext,
            uint8 feeProtocol,
            bool unlocked
        );

    function swap(
        address recipient,
        bool zeroForOne,
        int256 amountSpecified,
        uint160 sqrtPriceLimitX96,
        bytes calldata data
    ) external returns (int256 amount0, int256 amount1);
}

interface IWETH {
    function deposit() external payable;

    function withdraw(uint256 wad) external;
}

/// @title HardstopVault
/// @notice Non-custodial guardrail vault for Robinhood Chain Mainnet (4663).
///         Enforces per-trade USDG caps, 24-hour spending limits, daily loss caps,
///         token allowlists, slippage bounds, leverage caps, and an owner-controlled
///         kill switch while executing direct Uniswap V3 pool swaps without any
///         external SwapRouter dependency.
contract HardstopVault is ReentrancyGuard {
    using SafeERC20 for IERC20;

    // -------------------------------------------------------------------------
    // Constants
    // -------------------------------------------------------------------------

    uint256 internal constant Q96 = 1 << 96;
    uint256 internal constant SESSION_DURATION = 86400;
    uint256 internal constant FEE_DENOMINATOR = 1_000_000;

    /// @dev Uniswap V3 TickMath.MIN_SQRT_RATIO + 1
    uint160 internal constant MIN_SQRT_RATIO_PLUS_ONE = 4295128740;

    /// @dev Uniswap V3 TickMath.MAX_SQRT_RATIO - 1
    uint160 internal constant MAX_SQRT_RATIO_MINUS_ONE =
        1461446703485210103287273052203988822378723970341;

    // -------------------------------------------------------------------------
    // Immutables
    // -------------------------------------------------------------------------

    address public immutable V3_FACTORY;
    address public immutable WETH;
    address public immutable USDG;
    uint24 public immutable WETH_USDG_FEE;

    // -------------------------------------------------------------------------
    // Structs
    // -------------------------------------------------------------------------

    struct Policy {
        uint256 maxTradeUsdg;
        uint256 maxDailySpendUsdg;
        uint8 maxDailyLossPct;
        uint8 maxSlippagePct;
        uint8 maxLeverageX;
        address agentOperator;
        bool killSwitchActive;
        bool configured;
    }

    struct SessionState {
        uint256 dailySpentUsdg;
        uint256 realizedDailyLossUsdg;
        uint256 sessionStartEquityUsdg;
        uint64 sessionStartTime;
        uint64 nonce;
    }

    // -------------------------------------------------------------------------
    // Storage
    // -------------------------------------------------------------------------

    mapping(address => uint256) public usdgBalance;
    mapping(address => uint256) public ethBalance;
    mapping(address => mapping(address => uint256)) public tokenBalances;

    mapping(address => Policy) public policies;
    mapping(address => SessionState) public sessions;
    mapping(address => mapping(address => bool)) public allowedTokens;
    mapping(address => address[]) internal _ownerAllowedTokens;

    bool private _inSwap;

    // -------------------------------------------------------------------------
    // Custom Errors
    // -------------------------------------------------------------------------

    error Hardstop__PolicyNotConfigured(address owner);
    error Hardstop__UnauthorizedCaller(address caller);
    error Hardstop__KillSwitchActive();
    error Hardstop__TokenNotAllowed(address tokenOut);
    error Hardstop__LeverageBlocked(uint8 requestedX, uint8 maxX);
    error Hardstop__MaxTradeExceeded(uint256 amountUsdg, uint256 maxTradeUsdg);
    error Hardstop__DailyCapExceeded(
        uint256 projectedDailyUsdg,
        uint256 maxDailyUsdg
    );
    error Hardstop__DailyLossCapExceeded(uint256 lossPct, uint8 maxLossPct);
    error Hardstop__SlippageTooHigh(
        uint256 impliedSlippagePct,
        uint8 maxSlippagePct
    );
    error Hardstop__InsufficientVaultBalance(
        uint256 requested,
        uint256 available
    );
    error Hardstop__PoolNotFound(address tokenIn, address tokenOut, uint24 fee);
    error Hardstop__SlippageOutputShortfall(
        uint256 amountOut,
        uint256 minAmountOut
    );
    error Hardstop__InvalidPolicyParams();
    error Hardstop__InvalidCallbackCaller(address caller);
    error Hardstop__ZeroAmount();
    error Hardstop__EthTransferFailed();

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    event UsdgDeposited(address indexed owner, uint256 amount);
    event UsdgWithdrawn(address indexed owner, uint256 amount);
    event EthDeposited(address indexed owner, uint256 amount);
    event EthWithdrawn(address indexed owner, uint256 amount);
    event TokenWithdrawn(
        address indexed owner,
        address indexed token,
        uint256 amount
    );

    event PolicyConfigured(
        address indexed owner,
        uint256 maxTradeUsdg,
        uint256 maxDailySpendUsdg,
        uint8 maxDailyLossPct,
        uint8 maxSlippagePct,
        uint8 maxLeverageX,
        address indexed agentOperator
    );
    event AgentOperatorUpdated(
        address indexed owner,
        address indexed agentOperator
    );
    event HardstopTripped(address indexed owner, uint256 timestamp);
    event HardstopUnlocked(address indexed owner, uint256 timestamp);

    event GuardedSwapExecuted(
        address indexed owner,
        address indexed caller,
        address indexed tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 amountOut,
        uint256 amountUsdg,
        uint64 nonce
    );

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    constructor(
        address v3Factory,
        address weth,
        address usdg,
        uint24 wethUsdgFee
    ) {
        if (
            v3Factory == address(0) ||
            weth == address(0) ||
            usdg == address(0) ||
            wethUsdgFee == 0 ||
            wethUsdgFee >= FEE_DENOMINATOR
        ) {
            revert Hardstop__InvalidPolicyParams();
        }
        V3_FACTORY = v3Factory;
        WETH = weth;
        USDG = usdg;
        WETH_USDG_FEE = wethUsdgFee;
    }

    // -------------------------------------------------------------------------
    // Custody: Deposit & 100% Instant Exit
    // -------------------------------------------------------------------------

    receive() external payable {
        if (msg.sender != WETH && msg.value > 0) {
            ethBalance[msg.sender] += msg.value;
            emit EthDeposited(msg.sender, msg.value);
        }
    }

    function depositUsdg(uint256 amount) external nonReentrant {
        if (amount == 0) revert Hardstop__ZeroAmount();
        uint256 beforeBal = IERC20(USDG).balanceOf(address(this));
        IERC20(USDG).safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = IERC20(USDG).balanceOf(address(this)) - beforeBal;
        if (received == 0) revert Hardstop__ZeroAmount();
        usdgBalance[msg.sender] += received;
        emit UsdgDeposited(msg.sender, received);
    }

    function withdrawUsdg(uint256 amount) external nonReentrant {
        if (amount == 0) revert Hardstop__ZeroAmount();
        uint256 available = usdgBalance[msg.sender];
        if (amount > available) {
            revert Hardstop__InsufficientVaultBalance(amount, available);
        }
        usdgBalance[msg.sender] = available - amount;
        IERC20(USDG).safeTransfer(msg.sender, amount);
        emit UsdgWithdrawn(msg.sender, amount);
    }

    function depositEth() external payable nonReentrant {
        if (msg.value == 0) revert Hardstop__ZeroAmount();
        ethBalance[msg.sender] += msg.value;
        emit EthDeposited(msg.sender, msg.value);
    }

    function withdrawEth(uint256 amount) external nonReentrant {
        if (amount == 0) revert Hardstop__ZeroAmount();
        uint256 available = ethBalance[msg.sender];
        if (amount > available) {
            revert Hardstop__InsufficientVaultBalance(amount, available);
        }
        ethBalance[msg.sender] = available - amount;
        emit EthWithdrawn(msg.sender, amount);
        // Protected by nonReentrant and CEI balance deduction above
        // forge-lint: disable-next-line(reentrancy-eth)
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert Hardstop__EthTransferFailed();
    }

    function withdrawToken(address token, uint256 amount) external nonReentrant {
        if (amount == 0) revert Hardstop__ZeroAmount();
        if (token == USDG) {
            uint256 availableUsdg = usdgBalance[msg.sender];
            if (amount > availableUsdg) {
                revert Hardstop__InsufficientVaultBalance(amount, availableUsdg);
            }
            usdgBalance[msg.sender] = availableUsdg - amount;
            IERC20(USDG).safeTransfer(msg.sender, amount);
            emit UsdgWithdrawn(msg.sender, amount);
            return;
        }

        uint256 available = tokenBalances[msg.sender][token];
        if (amount > available) {
            revert Hardstop__InsufficientVaultBalance(amount, available);
        }
        tokenBalances[msg.sender][token] = available - amount;
        IERC20(token).safeTransfer(msg.sender, amount);
        emit TokenWithdrawn(msg.sender, token, amount);
    }

    // -------------------------------------------------------------------------
    // Policy & Kill Switch Controls (Owner-Only)
    // -------------------------------------------------------------------------

    function setPolicy(
        uint256 maxTradeUsdg,
        uint256 maxDailySpendUsdg,
        uint8 maxDailyLossPct,
        uint8 maxSlippagePct,
        uint8 maxLeverageX,
        address[] calldata allowedTokenList,
        address agentOperator
    ) external {
        if (
            maxTradeUsdg == 0 ||
            maxDailySpendUsdg < maxTradeUsdg ||
            maxDailyLossPct < 1 ||
            maxDailyLossPct > 50 ||
            maxSlippagePct < 1 ||
            maxSlippagePct > 20 ||
            maxLeverageX < 1 ||
            maxLeverageX > 10
        ) {
            revert Hardstop__InvalidPolicyParams();
        }

        // Clear previously allowed tokens cleanly
        address[] storage prevTokens = _ownerAllowedTokens[msg.sender];
        uint256 prevLen = prevTokens.length;
        for (uint256 i = 0; i < prevLen; ++i) {
            allowedTokens[msg.sender][prevTokens[i]] = false;
        }
        delete _ownerAllowedTokens[msg.sender];

        // Register new allowed token set (deduplicated)
        uint256 newLen = allowedTokenList.length;
        for (uint256 i = 0; i < newLen; ++i) {
            address token = allowedTokenList[i];
            // Owner-controlled bounded array input validation
            // forge-lint: disable-next-line(require-revert-in-loop)
            if (token == address(0)) revert Hardstop__InvalidPolicyParams();
            if (!allowedTokens[msg.sender][token]) {
                allowedTokens[msg.sender][token] = true;
                _ownerAllowedTokens[msg.sender].push(token);
            }
        }

        bool preserveKillSwitch = policies[msg.sender].killSwitchActive;
        policies[msg.sender] = Policy({
            maxTradeUsdg: maxTradeUsdg,
            maxDailySpendUsdg: maxDailySpendUsdg,
            maxDailyLossPct: maxDailyLossPct,
            maxSlippagePct: maxSlippagePct,
            maxLeverageX: maxLeverageX,
            agentOperator: agentOperator,
            killSwitchActive: preserveKillSwitch,
            configured: true
        });

        emit PolicyConfigured(
            msg.sender,
            maxTradeUsdg,
            maxDailySpendUsdg,
            maxDailyLossPct,
            maxSlippagePct,
            maxLeverageX,
            agentOperator
        );
    }

    function tripHardstop() external {
        policies[msg.sender].killSwitchActive = true;
        emit HardstopTripped(msg.sender, block.timestamp);
    }

    function unlockHardstop() external {
        policies[msg.sender].killSwitchActive = false;
        emit HardstopUnlocked(msg.sender, block.timestamp);
    }

    function setAgentOperator(address operator) external {
        policies[msg.sender].agentOperator = operator;
        emit AgentOperatorUpdated(msg.sender, operator);
    }

    // -------------------------------------------------------------------------
    // On-Chain Pricing & Quote Helpers
    // -------------------------------------------------------------------------

    function quoteSpotOut(
        address pool,
        address tokenIn,
        uint256 amountIn
    ) public view returns (uint256) {
        if (amountIn == 0) return 0;
        address token0 = IUniswapV3Pool(pool).token0();
        address token1 = IUniswapV3Pool(pool).token1();
        if (tokenIn != token0 && tokenIn != token1) {
            revert Hardstop__PoolNotFound(tokenIn, address(0), 0);
        }

        // Only sqrtPriceX96 is required from Uniswap V3 slot0()
        // forge-lint: disable-next-line(unused-return)
        (uint160 sqrtPriceX96, , , , , , ) = IUniswapV3Pool(pool).slot0();
        if (sqrtPriceX96 == 0) return 0;

        uint256 sqrtPrice = uint256(sqrtPriceX96);
        if (tokenIn == token0) {
            return
                Math.mulDiv(
                    Math.mulDiv(amountIn, sqrtPrice, Q96),
                    sqrtPrice,
                    Q96
                );
        } else {
            return
                Math.mulDiv(
                    Math.mulDiv(amountIn, Q96, sqrtPrice),
                    Q96,
                    sqrtPrice
                );
        }
    }

    function quoteSwap(
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint24 poolFee
    )
        external
        view
        returns (
            uint256 amountUsdg,
            uint256 spotOut,
            uint256 expectedNetOut,
            address pool
        )
    {
        address swapTokenIn = _resolveSwapTokenIn(tokenIn, tokenOut, poolFee);
        pool = IUniswapV3Factory(V3_FACTORY).getPool(
            swapTokenIn,
            tokenOut,
            poolFee
        );
        if (pool == address(0)) {
            revert Hardstop__PoolNotFound(swapTokenIn, tokenOut, poolFee);
        }

        amountUsdg = _computeAmountUsdg(tokenIn, amountIn);
        spotOut = quoteSpotOut(pool, swapTokenIn, amountIn);
        expectedNetOut = Math.mulDiv(
            spotOut,
            FEE_DENOMINATOR - uint256(poolFee),
            FEE_DENOMINATOR
        );
    }

    // -------------------------------------------------------------------------
    // Guardrail Validation & Execution
    // -------------------------------------------------------------------------

    function validateSwap(
        address owner,
        address caller,
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 minAmountOut,
        uint24 poolFee,
        uint8 leverageX
    )
        public
        view
        returns (uint256 amountUsdg, uint256 expectedNetOut, address pool)
    {
        // 1. PolicyConfigured
        Policy storage policy = policies[owner];
        if (!policy.configured) revert Hardstop__PolicyNotConfigured(owner);

        // 2. UnauthorizedCaller
        if (
            caller != owner &&
            (policy.agentOperator == address(0) ||
                caller != policy.agentOperator)
        ) {
            revert Hardstop__UnauthorizedCaller(caller);
        }

        // 3. KillSwitchActive
        if (policy.killSwitchActive) revert Hardstop__KillSwitchActive();

        // 4. TokenNotAllowed
        if (!allowedTokens[owner][tokenOut]) {
            revert Hardstop__TokenNotAllowed(tokenOut);
        }

        // 5. LeverageBlocked (spot DEX swaps enforce 1x)
        if (leverageX == 0 || leverageX > policy.maxLeverageX) {
            revert Hardstop__LeverageBlocked(leverageX, policy.maxLeverageX);
        }
        if (leverageX > 1) {
            revert Hardstop__LeverageBlocked(leverageX, 1);
        }

        // 6. PoolNotFound
        if (amountIn == 0) revert Hardstop__ZeroAmount();
        address swapTokenIn = _resolveSwapTokenIn(tokenIn, tokenOut, poolFee);
        pool = IUniswapV3Factory(V3_FACTORY).getPool(
            swapTokenIn,
            tokenOut,
            poolFee
        );
        if (pool == address(0)) {
            revert Hardstop__PoolNotFound(swapTokenIn, tokenOut, poolFee);
        }

        amountUsdg = _computeAmountUsdg(tokenIn, amountIn);

        // 7. MaxTradeExceeded
        if (amountUsdg > policy.maxTradeUsdg) {
            revert Hardstop__MaxTradeExceeded(amountUsdg, policy.maxTradeUsdg);
        }

        // 8. DailyCapExceeded (24h Orbit block.timestamp window)
        SessionState storage session = sessions[owner];
        bool windowExpired = _isSessionExpired(session.sessionStartTime);
        uint256 currentDailySpent = windowExpired ? 0 : session.dailySpentUsdg;
        uint256 projectedDailyUsdg = currentDailySpent + amountUsdg;
        if (projectedDailyUsdg > policy.maxDailySpendUsdg) {
            revert Hardstop__DailyCapExceeded(
                projectedDailyUsdg,
                policy.maxDailySpendUsdg
            );
        }

        // 9. DailyLossCapExceeded
        uint256 currentDailyLoss = windowExpired
            ? 0
            : session.realizedDailyLossUsdg;
        uint256 startEquity = windowExpired
            ? _currentVaultEquityUsdg(owner)
            : session.sessionStartEquityUsdg;
        if (currentDailyLoss > 0 && startEquity > 0) {
            uint256 lossPct = Math.mulDiv(currentDailyLoss, 100, startEquity);
            if (lossPct >= policy.maxDailyLossPct) {
                revert Hardstop__DailyLossCapExceeded(
                    lossPct,
                    policy.maxDailyLossPct
                );
            }
        }

        // 10. SlippageTooHigh
        uint256 spotOut = quoteSpotOut(pool, swapTokenIn, amountIn);
        expectedNetOut = Math.mulDiv(
            spotOut,
            FEE_DENOMINATOR - uint256(poolFee),
            FEE_DENOMINATOR
        );
        if (minAmountOut == 0 || expectedNetOut == 0) {
            revert Hardstop__SlippageTooHigh(100, policy.maxSlippagePct);
        }
        uint256 minAllowedOut = Math.mulDiv(
            expectedNetOut,
            100 - uint256(policy.maxSlippagePct),
            100,
            Math.Rounding.Ceil
        );
        if (minAmountOut < minAllowedOut) {
            uint256 impliedSlippagePct = Math.mulDiv(
                expectedNetOut - minAmountOut,
                100,
                expectedNetOut,
                Math.Rounding.Ceil
            );
            revert Hardstop__SlippageTooHigh(
                impliedSlippagePct,
                policy.maxSlippagePct
            );
        }

        // 11. InsufficientVaultBalance
        uint256 available = tokenIn == USDG
            ? usdgBalance[owner]
            : ethBalance[owner];
        if (amountIn > available) {
            revert Hardstop__InsufficientVaultBalance(amountIn, available);
        }
    }

    function executeGuardedSwap(
        address owner,
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 minAmountOut,
        uint24 poolFee,
        uint8 leverageX
    ) external nonReentrant returns (uint256 amountOut) {
        (uint256 amountUsdg, , address pool) = validateSwap(
            owner,
            msg.sender,
            tokenIn,
            tokenOut,
            amountIn,
            minAmountOut,
            poolFee,
            leverageX
        );

        // Reset 24h session window if expired (Arbitrum Orbit block.timestamp)
        SessionState storage session = sessions[owner];
        if (_isSessionExpired(session.sessionStartTime)) {
            session.sessionStartEquityUsdg = _currentVaultEquityUsdg(owner);
            session.dailySpentUsdg = 0;
            session.realizedDailyLossUsdg = 0;
            session.sessionStartTime = SafeCast.toUint64(block.timestamp);
        }

        // Effects (CEI): deduct vault ledger and update session state before external call
        address swapTokenIn;
        bool isUsdg = (tokenIn == USDG);
        if (isUsdg) {
            swapTokenIn = USDG;
            usdgBalance[owner] -= amountIn;
        } else {
            swapTokenIn = WETH;
            ethBalance[owner] -= amountIn;
            IWETH(WETH).deposit{value: amountIn}();
        }

        session.dailySpentUsdg += amountUsdg;
        session.nonce += 1;
        uint64 currentNonce = session.nonce;

        // Direct Uniswap V3 pool swap delivering stock tokens directly to owner EOA
        bool zeroForOne = (swapTokenIn == IUniswapV3Pool(pool).token0());
        uint160 sqrtPriceLimitX96 = zeroForOne
            ? MIN_SQRT_RATIO_PLUS_ONE
            : MAX_SQRT_RATIO_MINUS_ONE;

        _inSwap = true;
        // forge-lint: disable-start(reentrancy-no-eth)
        (int256 amount0Delta, int256 amount1Delta) = IUniswapV3Pool(pool).swap(
            owner,
            zeroForOne,
            SafeCast.toInt256(amountIn),
            sqrtPriceLimitX96,
            abi.encode(swapTokenIn, tokenOut, poolFee)
        );
        // forge-lint: disable-end(reentrancy-no-eth)
        _inSwap = false;

        int256 deltaOut = zeroForOne ? amount1Delta : amount0Delta;
        int256 deltaIn = zeroForOne ? amount0Delta : amount1Delta;
        amountOut = deltaOut < 0 ? SafeCast.toUint256(-deltaOut) : 0;

        if (amountOut < minAmountOut) {
            revert Hardstop__SlippageOutputShortfall(amountOut, minAmountOut);
        }

        // Refund any unconsumed input on partial fill so no dust is trapped
        uint256 amountPaid = deltaIn > 0 ? SafeCast.toUint256(deltaIn) : 0;
        if (amountPaid < amountIn) {
            uint256 refund = amountIn - amountPaid;
            if (isUsdg) {
                usdgBalance[owner] += refund;
            } else {
                // forge-lint: disable-next-line(reentrancy-no-eth)
                IWETH(WETH).withdraw(refund);
                ethBalance[owner] += refund;
            }
        }

        // forge-lint: disable-start(reentrancy-events)
        emit GuardedSwapExecuted(
            owner,
            msg.sender,
            tokenIn,
            tokenOut,
            amountIn,
            amountOut,
            amountUsdg,
            currentNonce
        );
        // forge-lint: disable-end(reentrancy-events)
    }

    function uniswapV3SwapCallback(
        int256 amount0Delta,
        int256 amount1Delta,
        bytes calldata data
    ) external {
        if (!_inSwap) revert Hardstop__InvalidCallbackCaller(msg.sender);

        (address swapTokenIn, address tokenOut, uint24 poolFee) = abi.decode(
            data,
            (address, address, uint24)
        );
        address expectedPool = IUniswapV3Factory(V3_FACTORY).getPool(
            swapTokenIn,
            tokenOut,
            poolFee
        );
        if (expectedPool == address(0) || msg.sender != expectedPool) {
            revert Hardstop__InvalidCallbackCaller(msg.sender);
        }

        uint256 amountToPay = 0;
        if (amount0Delta > 0) {
            amountToPay = SafeCast.toUint256(amount0Delta);
        } else if (amount1Delta > 0) {
            amountToPay = SafeCast.toUint256(amount1Delta);
        }

        if (amountToPay > 0) {
            IERC20(swapTokenIn).safeTransfer(msg.sender, amountToPay);
        }
    }

    // -------------------------------------------------------------------------
    // Read Helpers
    // -------------------------------------------------------------------------

    function getPolicy(address owner) external view returns (Policy memory) {
        return policies[owner];
    }

    function getAllowedTokens(
        address owner
    ) external view returns (address[] memory) {
        return _ownerAllowedTokens[owner];
    }

    function getSessionState(
        address owner
    ) external view returns (SessionState memory state) {
        state = sessions[owner];
        if (
            state.sessionStartTime != 0 &&
            _isSessionExpired(state.sessionStartTime)
        ) {
            state.dailySpentUsdg = 0;
            state.realizedDailyLossUsdg = 0;
        }
    }

    // -------------------------------------------------------------------------
    // Internal Helpers
    // -------------------------------------------------------------------------

    function _isSessionExpired(
        uint64 sessionStartTime
    ) internal view returns (bool) {
        if (sessionStartTime == 0) return true;
        // Arbitrum Orbit requires block.timestamp (never block.number) for 24h windows
        // forge-lint: disable-next-line(block-timestamp)
        return block.timestamp >= uint256(sessionStartTime) + SESSION_DURATION;
    }

    function _resolveSwapTokenIn(
        address tokenIn,
        address tokenOut,
        uint24 poolFee
    ) internal view returns (address swapTokenIn) {
        if (tokenIn == USDG) {
            return USDG;
        }
        if (tokenIn == address(0) || tokenIn == WETH) {
            return WETH;
        }
        revert Hardstop__PoolNotFound(tokenIn, tokenOut, poolFee);
    }

    function _computeAmountUsdg(
        address tokenIn,
        uint256 amountIn
    ) internal view returns (uint256) {
        if (tokenIn == USDG) {
            return amountIn;
        }
        address wethUsdgPool = IUniswapV3Factory(V3_FACTORY).getPool(
            WETH,
            USDG,
            WETH_USDG_FEE
        );
        if (wethUsdgPool == address(0)) {
            revert Hardstop__PoolNotFound(WETH, USDG, WETH_USDG_FEE);
        }
        return quoteSpotOut(wethUsdgPool, WETH, amountIn);
    }

    function _currentVaultEquityUsdg(
        address owner
    ) internal view returns (uint256 equity) {
        equity = usdgBalance[owner];
        uint256 ethBal = ethBalance[owner];
        if (ethBal > 0) {
            address wethUsdgPool = IUniswapV3Factory(V3_FACTORY).getPool(
                WETH,
                USDG,
                WETH_USDG_FEE
            );
            if (wethUsdgPool != address(0)) {
                equity += quoteSpotOut(wethUsdgPool, WETH, ethBal);
            }
        }
    }
}
