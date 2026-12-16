# Security Policy

## Scope

- `contracts/src/HardstopVault.sol` deployed on Robinhood Chain Mainnet (`4663`) at `0x16dEEC93426C530B2ca759D90adb6566a121341b`
- On-chain guardrail enforcement, direct Uniswap V3 callback verification, and non-custodial withdrawal paths

## Architecture Guarantees

- **Non-Custodial Custody:** Vault balances (`usdgBalance`, `ethBalance`) are strictly mapped per owner with zero admin sweep, zero protocol custody lockup, and zero upgrade proxy.
- **Unconditional Exit:** `withdrawUsdg`, `withdrawEth`, and `withdrawToken` remain callable by the owner even while `killSwitchActive` is enabled.
- **Direct Pool Settlement:** Swaps execute directly against factory-verified Uniswap V3 pools (`0x1f7d7550B1b028f7571E69A784071F0205FD2EfA`) with an active `_inSwap` lock and factory caller check inside `uniswapV3SwapCallback`.
- **Direct Owner Delivery:** Purchased stock tokens settle directly to the owner's EOA (`recipient = owner`).

## Responsible Disclosure

Report suspected smart-contract or API vulnerabilities privately via [@hardstopfun](https://x.com/hardstopfun) before public disclosure.
