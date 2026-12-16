// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {
    HardstopVault,
    IUniswapV3Factory,
    IUniswapV3Pool
} from "../src/HardstopVault.sol";

/// @notice Minimal direct V3 swapper used solely to probe whether RWA compliance
///         hooks on Robinhood Chain (4663) allow smart-contract recipients vs EOA recipients.
contract DirectV3RecipientProbe {
    using SafeERC20 for IERC20;

    uint160 internal constant MIN_SQRT_RATIO_PLUS_ONE = 4295128740;
    uint160 internal constant MAX_SQRT_RATIO_MINUS_ONE =
        1461446703485210103287273052203988822378723970341;

    function swapDirect(
        address pool,
        address tokenIn,
        uint256 amountIn,
        address recipient
    ) external returns (uint256 amountOut) {
        IERC20(tokenIn).safeTransferFrom(msg.sender, address(this), amountIn);
        bool zeroForOne = (tokenIn == IUniswapV3Pool(pool).token0());
        uint160 sqrtPriceLimitX96 = zeroForOne
            ? MIN_SQRT_RATIO_PLUS_ONE
            : MAX_SQRT_RATIO_MINUS_ONE;
        (int256 amount0Delta, int256 amount1Delta) = IUniswapV3Pool(pool).swap(
            recipient,
            zeroForOne,
            int256(amountIn),
            sqrtPriceLimitX96,
            abi.encode(tokenIn)
        );
        int256 deltaOut = zeroForOne ? amount1Delta : amount0Delta;
        amountOut = deltaOut < 0 ? uint256(-deltaOut) : 0;
    }

    function uniswapV3SwapCallback(
        int256 amount0Delta,
        int256 amount1Delta,
        bytes calldata data
    ) external {
        address tokenIn = abi.decode(data, (address));
        uint256 amountToPay = amount0Delta > 0
            ? uint256(amount0Delta)
            : uint256(amount1Delta);
        IERC20(tokenIn).safeTransfer(msg.sender, amountToPay);
    }
}

contract HardstopVaultTest is Test {
    // Verified Robinhood Chain Mainnet (4663) Ground-Truth Addresses
    address internal constant V3_FACTORY =
        0x1f7d7550B1b028f7571E69A784071F0205FD2EfA;
    address internal constant WETH =
        0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73;
    address internal constant USDG =
        0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
    address internal constant WETH_USDG_POOL =
        0x52e65B17fB6E5BA00Ed806f37Afcd2DaA50271Ca;
    uint24 internal constant WETH_USDG_FEE = 100;

    // Verified Stock Tokens (18 dec) & Highest-Liquidity V3 Fee Tiers
    address internal constant NVDA =
        0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC;
    address internal constant TSLA =
        0x322F0929c4625eD5bAd873c95208D54E1c003b2d;
    address internal constant MSTR =
        0xec262a75e413fAfD0dF80480274532C79D42da09;
    address internal constant SPY =
        0x117cc2133c37B721F49dE2A7a74833232B3B4C0C;
    address internal constant AAPL =
        0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9;

    uint24 internal constant NVDA_FEE = 500;
    uint24 internal constant TSLA_FEE = 3000;
    uint24 internal constant MSTR_FEE = 10000;
    uint24 internal constant SPY_FEE = 500;
    uint24 internal constant AAPL_FEE = 500;

    HardstopVault internal vault;
    address internal user;
    address internal agent;
    address internal attacker;

    function setUp() public {
        assertEq(block.chainid, 4663, "Must run on Robinhood Chain 4663 fork");
        assertEq(
            IUniswapV3Factory(V3_FACTORY).getPool(WETH, USDG, WETH_USDG_FEE),
            WETH_USDG_POOL,
            "WETH/USDG pool mismatch"
        );

        vault = new HardstopVault(V3_FACTORY, WETH, USDG, WETH_USDG_FEE);

        user = makeAddr("trader");
        agent = makeAddr("aiAgent");
        attacker = makeAddr("attacker");

        _configureDefaultPolicy(user, address(0));
    }

    function _allFiveStocks() internal pure returns (address[] memory list) {
        list = new address[](5);
        list[0] = NVDA;
        list[1] = TSLA;
        list[2] = MSTR;
        list[3] = SPY;
        list[4] = AAPL;
    }

    function _configureDefaultPolicy(
        address owner,
        address operator
    ) internal {
        vm.prank(owner);
        vault.setPolicy(
            1000e6, // $1,000 max per trade
            3000e6, // $3,000 max daily spend
            5, // 5% max daily loss
            2, // 2% max slippage
            1, // 1x spot only
            _allFiveStocks(),
            operator
        );
    }

    function _fundAndDepositUsdg(address owner, uint256 amount) internal {
        deal(USDG, owner, amount);
        vm.startPrank(owner);
        IERC20(USDG).approve(address(vault), amount);
        vault.depositUsdg(amount);
        vm.stopPrank();
    }

    function _minOutWithinSlippage(
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint24 poolFee,
        uint256 slippagePct
    ) internal view returns (uint256 minOut, uint256 expectedNetOut) {
        (, , expectedNetOut, ) = vault.quoteSwap(
            tokenIn,
            tokenOut,
            amountIn,
            poolFee
        );
        // Add +1 rounding buffer so minOut is strictly inside the ceiling threshold
        minOut = (expectedNetOut * (100 - slippagePct)) / 100 + 1;
    }

    // -------------------------------------------------------------------------
    // 1. Real Compliant USDG Swaps Across All 5 Verified Stock Tokens
    // -------------------------------------------------------------------------

    function test_UsdgSwaps_AllFiveVerifiedStocks() public {
        _fundAndDepositUsdg(user, 5000e6);
        assertEq(vault.usdgBalance(user), 5000e6);

        address[5] memory stocks = [NVDA, TSLA, MSTR, SPY, AAPL];
        uint24[5] memory fees = [
            NVDA_FEE,
            TSLA_FEE,
            MSTR_FEE,
            SPY_FEE,
            AAPL_FEE
        ];
        string[5] memory symbols = ["NVDA", "TSLA", "MSTR", "SPY", "AAPL"];

        uint256 tradeSize = 200e6; // $200 each -> $1,000 total <= $3,000 daily cap
        uint256 expectedDailySpent = 0;

        for (uint256 i = 0; i < 5; ++i) {
            (uint256 minOut, uint256 expectedNetOut) = _minOutWithinSlippage(
                USDG,
                stocks[i],
                tradeSize,
                fees[i],
                2
            );

            uint256 stockBefore = IERC20(stocks[i]).balanceOf(user);

            vm.prank(user);
            uint256 amountOut = vault.executeGuardedSwap(
                user,
                USDG,
                stocks[i],
                tradeSize,
                minOut,
                fees[i],
                1
            );

            uint256 stockAfter = IERC20(stocks[i]).balanceOf(user);
            expectedDailySpent += tradeSize;

            assertGt(stockAfter, stockBefore, "Stock not delivered to user");
            assertEq(
                stockAfter - stockBefore,
                amountOut,
                "Returned amountOut mismatch"
            );
            assertGe(amountOut, minOut, "Output below minAmountOut");
            assertEq(
                vault.getSessionState(user).dailySpentUsdg,
                expectedDailySpent,
                "dailySpentUsdg mismatch"
            );
            assertEq(vault.getSessionState(user).nonce, uint64(i + 1));

            console2.log(
                string.concat("USDG -> ", symbols[i], " OK | out (wei):"),
                amountOut
            );
            console2.log("  expectedNetOut:", expectedNetOut);
        }

        assertEq(vault.usdgBalance(user), 5000e6 - 1000e6);
    }

    // -------------------------------------------------------------------------
    // 2. Real Compliant ETH Swap (tokenIn = address(0)) into NVDA
    // -------------------------------------------------------------------------

    function test_EthSwap_IntoNvda() public {
        vm.deal(user, 1 ether);
        vm.prank(user);
        vault.depositEth{value: 1 ether}();
        assertEq(vault.ethBalance(user), 1 ether);

        uint256 swapEth = 0.05 ether; // well within $1,000 max trade cap
        (uint256 amountUsdgQuote, , uint256 expectedNetOut, ) = vault.quoteSwap(
            address(0),
            NVDA,
            swapEth,
            NVDA_FEE
        );
        assertGt(amountUsdgQuote, 0, "ETH USDG valuation should be > 0");
        uint256 minOut = (expectedNetOut * 98) / 100 + 1;

        uint256 nvdaBefore = IERC20(NVDA).balanceOf(user);

        vm.prank(user);
        uint256 amountOut = vault.executeGuardedSwap(
            user,
            address(0),
            NVDA,
            swapEth,
            minOut,
            NVDA_FEE,
            1
        );

        uint256 nvdaAfter = IERC20(NVDA).balanceOf(user);
        assertGt(nvdaAfter, nvdaBefore, "NVDA not delivered to user");
        assertEq(nvdaAfter - nvdaBefore, amountOut);
        assertGe(amountOut, minOut);
        assertEq(vault.ethBalance(user), 1 ether - swapEth);
        assertEq(vault.getSessionState(user).dailySpentUsdg, amountUsdgQuote);

        console2.log("ETH -> NVDA OK | amountUsdg (6 dec):", amountUsdgQuote);
        console2.log("ETH -> NVDA OK | NVDA out (wei):", amountOut);
    }

    // -------------------------------------------------------------------------
    // 3. Compliance Hook Verification: recipient = vault vs recipient = user
    // -------------------------------------------------------------------------

    function test_ComplianceHook_VaultRecipientVsOwnerEOA() public {
        DirectV3RecipientProbe probe = new DirectV3RecipientProbe();
        uint256 testAmount = 50e6; // $50

        address nvdaPool = IUniswapV3Factory(V3_FACTORY).getPool(
            USDG,
            NVDA,
            NVDA_FEE
        );
        address tslaPool = IUniswapV3Factory(V3_FACTORY).getPool(
            USDG,
            TSLA,
            TSLA_FEE
        );

        deal(USDG, user, 4 * testAmount);
        vm.startPrank(user);
        IERC20(USDG).approve(address(probe), 4 * testAmount);

        // Probe NVDA with recipient = address(vault) (smart contract)
        try probe.swapDirect(nvdaPool, USDG, testAmount, address(vault)) returns (
            uint256 outVaultNvda
        ) {
            console2.log(
                "COMPLIANCE PROBE [NVDA -> address(vault)]: ACCEPTED | out:",
                outVaultNvda
            );
            assertGt(IERC20(NVDA).balanceOf(address(vault)), 0);
        } catch (bytes memory reason) {
            console2.log(
                "COMPLIANCE PROBE [NVDA -> address(vault)]: REVERTED (len):",
                reason.length
            );
            console2.logBytes(reason);
        }

        // Probe TSLA with recipient = address(vault) (smart contract)
        try probe.swapDirect(tslaPool, USDG, testAmount, address(vault)) returns (
            uint256 outVaultTsla
        ) {
            console2.log(
                "COMPLIANCE PROBE [TSLA -> address(vault)]: ACCEPTED | out:",
                outVaultTsla
            );
            assertGt(IERC20(TSLA).balanceOf(address(vault)), 0);
        } catch (bytes memory reason) {
            console2.log(
                "COMPLIANCE PROBE [TSLA -> address(vault)]: REVERTED (len):",
                reason.length
            );
            console2.logBytes(reason);
        }

        // Confirm recipient = user (owner EOA) succeeds cleanly for NVDA and TSLA
        uint256 outUserNvda = probe.swapDirect(
            nvdaPool,
            USDG,
            testAmount,
            user
        );
        uint256 outUserTsla = probe.swapDirect(
            tslaPool,
            USDG,
            testAmount,
            user
        );
        vm.stopPrank();

        assertGt(outUserNvda, 0, "NVDA -> user EOA failed");
        assertGt(outUserTsla, 0, "TSLA -> user EOA failed");
        console2.log(
            "COMPLIANCE PROBE [NVDA -> user EOA]: ACCEPTED | out:",
            outUserNvda
        );
        console2.log(
            "COMPLIANCE PROBE [TSLA -> user EOA]: ACCEPTED | out:",
            outUserTsla
        );
    }

    // -------------------------------------------------------------------------
    // 4. Every Guardrail Custom Error Revert
    // -------------------------------------------------------------------------

    function test_Revert_PolicyNotConfigured() public {
        address unconfigured = makeAddr("unconfigured");
        vm.prank(unconfigured);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__PolicyNotConfigured.selector,
                unconfigured
            )
        );
        vault.executeGuardedSwap(
            unconfigured,
            USDG,
            NVDA,
            100e6,
            1,
            NVDA_FEE,
            1
        );
    }

    function test_Revert_KillSwitchActive() public {
        _fundAndDepositUsdg(user, 1000e6);
        (uint256 minOut, ) = _minOutWithinSlippage(
            USDG,
            NVDA,
            100e6,
            NVDA_FEE,
            2
        );

        vm.prank(user);
        vault.tripHardstop();
        assertTrue(vault.getPolicy(user).killSwitchActive);

        vm.prank(user);
        vm.expectRevert(HardstopVault.Hardstop__KillSwitchActive.selector);
        vault.executeGuardedSwap(
            user,
            USDG,
            NVDA,
            100e6,
            minOut,
            NVDA_FEE,
            1
        );

        // Owner unlocks and swap passes
        vm.prank(user);
        vault.unlockHardstop();
        assertFalse(vault.getPolicy(user).killSwitchActive);

        vm.prank(user);
        uint256 out = vault.executeGuardedSwap(
            user,
            USDG,
            NVDA,
            100e6,
            minOut,
            NVDA_FEE,
            1
        );
        assertGt(out, 0);
    }

    function test_Revert_TokenNotAllowed() public {
        _fundAndDepositUsdg(user, 1000e6);

        vm.prank(user);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__TokenNotAllowed.selector,
                WETH
            )
        );
        vault.executeGuardedSwap(user, USDG, WETH, 100e6, 1, WETH_USDG_FEE, 1);

        address randomToken = makeAddr("randomToken");
        vm.prank(user);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__TokenNotAllowed.selector,
                randomToken
            )
        );
        vault.executeGuardedSwap(
            user,
            USDG,
            randomToken,
            100e6,
            1,
            NVDA_FEE,
            1
        );
    }

    function test_Revert_LeverageBlocked() public {
        _fundAndDepositUsdg(user, 1000e6);
        (uint256 minOut, ) = _minOutWithinSlippage(
            USDG,
            NVDA,
            100e6,
            NVDA_FEE,
            2
        );

        vm.prank(user);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__LeverageBlocked.selector,
                uint8(10),
                uint8(1)
            )
        );
        vault.executeGuardedSwap(
            user,
            USDG,
            NVDA,
            100e6,
            minOut,
            NVDA_FEE,
            10
        );
    }

    function test_Revert_MaxTradeExceeded() public {
        _fundAndDepositUsdg(user, 2000e6);
        uint256 oversized = 1500e6; // $1,500 vs $1,000 cap
        (uint256 minOut, ) = _minOutWithinSlippage(
            USDG,
            NVDA,
            oversized,
            NVDA_FEE,
            2
        );

        vm.prank(user);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__MaxTradeExceeded.selector,
                oversized,
                1000e6
            )
        );
        vault.executeGuardedSwap(
            user,
            USDG,
            NVDA,
            oversized,
            minOut,
            NVDA_FEE,
            1
        );
    }

    function test_Revert_DailyCapExceeded() public {
        _fundAndDepositUsdg(user, 4000e6);

        // Execute 3 swaps of $950 = $2,850
        uint256 chunk = 950e6;
        for (uint256 i = 0; i < 3; ++i) {
            (uint256 minOut, ) = _minOutWithinSlippage(
                USDG,
                NVDA,
                chunk,
                NVDA_FEE,
                2
            );
            vm.prank(user);
            vault.executeGuardedSwap(
                user,
                USDG,
                NVDA,
                chunk,
                minOut,
                NVDA_FEE,
                1
            );
        }
        assertEq(vault.getSessionState(user).dailySpentUsdg, 2850e6);

        // 4th swap of $200 projects $3,050 > $3,000 cap
        uint256 fourth = 200e6;
        (uint256 minOut4, ) = _minOutWithinSlippage(
            USDG,
            NVDA,
            fourth,
            NVDA_FEE,
            2
        );
        vm.prank(user);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__DailyCapExceeded.selector,
                3050e6,
                3000e6
            )
        );
        vault.executeGuardedSwap(
            user,
            USDG,
            NVDA,
            fourth,
            minOut4,
            NVDA_FEE,
            1
        );
    }

    function test_Revert_SlippageTooHigh() public {
        _fundAndDepositUsdg(user, 1000e6);
        uint256 amountIn = 100e6;
        (, , uint256 expectedNetOut, ) = vault.quoteSwap(
            USDG,
            NVDA,
            amountIn,
            NVDA_FEE
        );
        // Set minAmountOut implying 5% slippage vs 2% maxSlippagePct
        uint256 looseMinOut = (expectedNetOut * 95) / 100 + 1;

        vm.prank(user);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__SlippageTooHigh.selector,
                uint256(5),
                uint8(2)
            )
        );
        vault.executeGuardedSwap(
            user,
            USDG,
            NVDA,
            amountIn,
            looseMinOut,
            NVDA_FEE,
            1
        );
    }

    function test_Revert_InsufficientVaultBalance() public {
        _fundAndDepositUsdg(user, 50e6);
        uint256 requested = 200e6;
        (uint256 minOut, ) = _minOutWithinSlippage(
            USDG,
            NVDA,
            requested,
            NVDA_FEE,
            2
        );

        vm.prank(user);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__InsufficientVaultBalance.selector,
                requested,
                50e6
            )
        );
        vault.executeGuardedSwap(
            user,
            USDG,
            NVDA,
            requested,
            minOut,
            NVDA_FEE,
            1
        );
    }

    function test_Revert_UnauthorizedCaller() public {
        _fundAndDepositUsdg(user, 500e6);
        (uint256 minOut, ) = _minOutWithinSlippage(
            USDG,
            NVDA,
            100e6,
            NVDA_FEE,
            2
        );

        vm.prank(attacker);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__UnauthorizedCaller.selector,
                attacker
            )
        );
        vault.executeGuardedSwap(
            user,
            USDG,
            NVDA,
            100e6,
            minOut,
            NVDA_FEE,
            1
        );
    }

    function test_Revert_InvalidCallbackCaller() public {
        vm.prank(attacker);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__InvalidCallbackCaller.selector,
                attacker
            )
        );
        vault.uniswapV3SwapCallback(
            100,
            0,
            abi.encode(USDG, NVDA, NVDA_FEE)
        );
    }

    function test_Revert_PoolNotFound() public {
        _fundAndDepositUsdg(user, 500e6);
        vm.prank(user);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__PoolNotFound.selector,
                USDG,
                NVDA,
                uint24(12345)
            )
        );
        vault.executeGuardedSwap(user, USDG, NVDA, 100e6, 1, 12345, 1);
    }

    function test_Revert_InvalidPolicyParams() public {
        address[] memory tokens = _allFiveStocks();
        vm.startPrank(user);

        // maxTradeUsdg == 0
        vm.expectRevert(HardstopVault.Hardstop__InvalidPolicyParams.selector);
        vault.setPolicy(0, 3000e6, 5, 2, 1, tokens, address(0));

        // maxDailySpendUsdg < maxTradeUsdg
        vm.expectRevert(HardstopVault.Hardstop__InvalidPolicyParams.selector);
        vault.setPolicy(1000e6, 500e6, 5, 2, 1, tokens, address(0));

        // maxDailyLossPct out of 1..50
        vm.expectRevert(HardstopVault.Hardstop__InvalidPolicyParams.selector);
        vault.setPolicy(1000e6, 3000e6, 51, 2, 1, tokens, address(0));

        // maxSlippagePct out of 1..20
        vm.expectRevert(HardstopVault.Hardstop__InvalidPolicyParams.selector);
        vault.setPolicy(1000e6, 3000e6, 5, 21, 1, tokens, address(0));

        // maxLeverageX out of 1..10
        vm.expectRevert(HardstopVault.Hardstop__InvalidPolicyParams.selector);
        vault.setPolicy(1000e6, 3000e6, 5, 2, 11, tokens, address(0));

        vm.stopPrank();
    }

    // -------------------------------------------------------------------------
    // 5. Delegated Agent Operator Test
    // -------------------------------------------------------------------------

    function test_DelegatedAgentOperator() public {
        _configureDefaultPolicy(user, agent);
        _fundAndDepositUsdg(user, 1000e6);
        vm.deal(user, 1 ether);
        vm.prank(user);
        vault.depositEth{value: 1 ether}();

        // Agent executes compliant swap for owner -> stock lands in owner EOA!
        uint256 tradeSize = 150e6;
        (uint256 minOut, ) = _minOutWithinSlippage(
            USDG,
            AAPL,
            tradeSize,
            AAPL_FEE,
            2
        );

        uint256 ownerAaplBefore = IERC20(AAPL).balanceOf(user);
        uint256 agentAaplBefore = IERC20(AAPL).balanceOf(agent);

        vm.prank(agent);
        uint256 amountOut = vault.executeGuardedSwap(
            user,
            USDG,
            AAPL,
            tradeSize,
            minOut,
            AAPL_FEE,
            1
        );

        assertGt(amountOut, 0);
        assertEq(
            IERC20(AAPL).balanceOf(user) - ownerAaplBefore,
            amountOut,
            "Stock must land in owner EOA"
        );
        assertEq(
            IERC20(AAPL).balanceOf(agent),
            agentAaplBefore,
            "Agent must receive zero stock"
        );
        assertEq(vault.usdgBalance(user), 1000e6 - tradeSize);

        // Confirm agent CANNOT withdraw owner's USDG or ETH
        vm.prank(agent);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__InsufficientVaultBalance.selector,
                100e6,
                0
            )
        );
        vault.withdrawUsdg(100e6);

        vm.prank(agent);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__InsufficientVaultBalance.selector,
                0.1 ether,
                0
            )
        );
        vault.withdrawEth(0.1 ether);

        // Confirm agent CANNOT unlock owner's kill switch
        vm.prank(user);
        vault.tripHardstop();
        assertTrue(vault.getPolicy(user).killSwitchActive);

        vm.prank(agent);
        vault.unlockHardstop(); // only affects agent's own policy, never owner's
        assertTrue(
            vault.getPolicy(user).killSwitchActive,
            "Owner kill switch must stay active"
        );

        vm.prank(agent);
        vm.expectRevert(HardstopVault.Hardstop__KillSwitchActive.selector);
        vault.executeGuardedSwap(
            user,
            USDG,
            AAPL,
            tradeSize,
            minOut,
            AAPL_FEE,
            1
        );

        // Owner revokes agent quickly via setAgentOperator(address(0))
        vm.startPrank(user);
        vault.unlockHardstop();
        vault.setAgentOperator(address(0));
        vm.stopPrank();

        vm.prank(agent);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__UnauthorizedCaller.selector,
                agent
            )
        );
        vault.executeGuardedSwap(
            user,
            USDG,
            AAPL,
            tradeSize,
            minOut,
            AAPL_FEE,
            1
        );
    }

    // -------------------------------------------------------------------------
    // 6. 24h Orbit Timestamp Reset + 100% Instant Withdraw
    // -------------------------------------------------------------------------

    function test_DailyWindowReset_AndInstant100PctWithdraw() public {
        _fundAndDepositUsdg(user, 4000e6);
        vm.deal(user, 0.5 ether);
        vm.prank(user);
        vault.depositEth{value: 0.5 ether}();

        // Hit $3,000 daily cap via 3 x $1,000 swaps into SPY
        uint256 tradeSize = 1000e6;
        for (uint256 i = 0; i < 3; ++i) {
            (uint256 minOut, ) = _minOutWithinSlippage(
                USDG,
                SPY,
                tradeSize,
                SPY_FEE,
                2
            );
            vm.prank(user);
            vault.executeGuardedSwap(
                user,
                USDG,
                SPY,
                tradeSize,
                minOut,
                SPY_FEE,
                1
            );
        }
        assertEq(vault.getSessionState(user).dailySpentUsdg, 3000e6);

        // Next swap immediately blocked by daily cap
        uint256 nextTrade = 100e6;
        (uint256 minOutNext, ) = _minOutWithinSlippage(
            USDG,
            SPY,
            nextTrade,
            SPY_FEE,
            2
        );
        vm.prank(user);
        vm.expectRevert(
            abi.encodeWithSelector(
                HardstopVault.Hardstop__DailyCapExceeded.selector,
                3100e6,
                3000e6
            )
        );
        vault.executeGuardedSwap(
            user,
            USDG,
            SPY,
            nextTrade,
            minOutNext,
            SPY_FEE,
            1
        );

        // Warp +86401s (Arbitrum Orbit block.timestamp 24h reset)
        vm.warp(block.timestamp + 86401);
        assertEq(vault.getSessionState(user).dailySpentUsdg, 0);

        // Trade now succeeds in fresh 24h session
        vm.prank(user);
        uint256 outAfterReset = vault.executeGuardedSwap(
            user,
            USDG,
            SPY,
            nextTrade,
            minOutNext,
            SPY_FEE,
            1
        );
        assertGt(outAfterReset, 0);
        assertEq(vault.getSessionState(user).dailySpentUsdg, nextTrade);

        // Even with killSwitchActive = true, owner withdraws 100% of remaining USDG and ETH cleanly
        vm.prank(user);
        vault.tripHardstop();

        uint256 remainingUsdg = vault.usdgBalance(user);
        uint256 remainingEth = vault.ethBalance(user);
        assertEq(remainingUsdg, 900e6);
        assertEq(remainingEth, 0.5 ether);

        uint256 userUsdgBefore = IERC20(USDG).balanceOf(user);
        uint256 userEthBefore = user.balance;

        vm.startPrank(user);
        vault.withdrawUsdg(remainingUsdg);
        vault.withdrawEth(remainingEth);
        vm.stopPrank();

        assertEq(vault.usdgBalance(user), 0);
        assertEq(vault.ethBalance(user), 0);
        assertEq(IERC20(USDG).balanceOf(user) - userUsdgBefore, remainingUsdg);
        assertEq(user.balance - userEthBefore, remainingEth);
    }

    // -------------------------------------------------------------------------
    // 7. Policy Update Cleanly Clears Previous Allowed Tokens
    // -------------------------------------------------------------------------

    function test_SetPolicy_ReplacesAllowedTokensCleanly() public {
        assertTrue(vault.allowedTokens(user, NVDA));
        assertTrue(vault.allowedTokens(user, TSLA));
        assertEq(vault.getAllowedTokens(user).length, 5);

        address[] memory narrowList = new address[](1);
        narrowList[0] = NVDA;

        vm.prank(user);
        vault.setPolicy(500e6, 1500e6, 5, 2, 1, narrowList, address(0));

        assertTrue(vault.allowedTokens(user, NVDA));
        assertFalse(vault.allowedTokens(user, TSLA));
        assertFalse(vault.allowedTokens(user, MSTR));
        assertFalse(vault.allowedTokens(user, SPY));
        assertFalse(vault.allowedTokens(user, AAPL));
        assertEq(vault.getAllowedTokens(user).length, 1);
    }
}
