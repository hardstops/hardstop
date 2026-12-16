// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {HardstopVault} from "../src/HardstopVault.sol";

/// @title DeployHardstop
/// @notice Deploys HardstopVault on Robinhood Chain Mainnet (4663), configures
///         the public demo policy across all 5 verified stock tokens, and seeds
///         a small live vault balance for zero-wallet demo inspection.
contract DeployHardstop is Script {
    // Verified Robinhood Chain Mainnet (4663) Addresses
    address internal constant V3_FACTORY =
        0x1f7d7550B1b028f7571E69A784071F0205FD2EfA;
    address internal constant WETH =
        0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73;
    address internal constant USDG =
        0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
    uint24 internal constant WETH_USDG_FEE = 100;

    // Verified Stock Tokens (18 dec)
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

    uint256 internal constant DEMO_ETH_DEPOSIT = 0.002 ether;
    uint256 internal constant MIN_ETH_BALANCE_FOR_DEPOSIT = 0.004 ether;

    function run() external returns (HardstopVault vault) {
        uint256 deployerKey = vm.envOr("PRIVATE_KEY", uint256(0));
        address deployer;
        if (deployerKey != 0) {
            deployer = vm.addr(deployerKey);
            vm.startBroadcast(deployerKey);
        } else {
            deployer = msg.sender;
            vm.startBroadcast();
        }

        vault = new HardstopVault(V3_FACTORY, WETH, USDG, WETH_USDG_FEE);

        address[] memory allowedTokens = new address[](5);
        allowedTokens[0] = NVDA;
        allowedTokens[1] = TSLA;
        allowedTokens[2] = MSTR;
        allowedTokens[3] = SPY;
        allowedTokens[4] = AAPL;

        vault.setPolicy(
            1000e6, // $1,000 max trade
            3000e6, // $3,000 max daily spend
            5, // 5% max daily loss
            2, // 2% max slippage
            1, // 1x spot only
            allowedTokens,
            address(0)
        );

        if (deployer.balance > MIN_ETH_BALANCE_FOR_DEPOSIT) {
            vault.depositEth{value: DEMO_ETH_DEPOSIT}();
        }

        uint256 usdgBal = IERC20(USDG).balanceOf(deployer);
        if (usdgBal > 0) {
            IERC20(USDG).approve(address(vault), usdgBal);
            vault.depositUsdg(usdgBal);
        }

        vm.stopBroadcast();

        console2.log("========================================");
        console2.log("HardstopVault deployed on chain:", block.chainid);
        console2.log("HardstopVault address:", address(vault));
        console2.log("Demo owner address:   ", deployer);
        console2.log("Demo vault ETH (wei): ", vault.ethBalance(deployer));
        console2.log("Demo vault USDG (6d): ", vault.usdgBalance(deployer));
        console2.log("========================================");
    }
}
