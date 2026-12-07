# Arcadian Season II form copy

Open [Anjoman Submit](https://anjoman.ai/dashboard/submit). The signed-in form closes **December 8, 2026 at 08:00 UTC** (**09:00 Lagos**) per the signed-in submission dashboard.

## 1. Your entry

| Field | Value |
| --- | --- |
| Team or project name | Arcadian |
| Contact | Use the email or handle where you want judges to reach you. |
| GitHub username | `greyw0rks` |
| What may Telegraph share publicly? | Choose which assets you agree to let Telegraph share. |
| Buyer introductions | Select only if you want to opt in. |

Click **Save entry details**. The `greyw0rks` account has starred the required repository. [Telegraph bounties](https://github.com/telegraphprotocol/bounties)

## Track 3 · Apps

| Field | Value |
| --- | --- |
| Project name | Arcadian |
| GitHub repository | https://github.com/greyw0rks/arcadian |
| Working or reviewer-access link | https://github.com/greyw0rks/arcadian/blob/submission/season-ii/docs/season-ii/ANJOMAN_POOL_SCREEN.md |
| Demo video link | https://github.com/greyw0rks/arcadian/raw/refs/heads/submission/season-ii/docs/season-ii/arcadian-season-ii-demo.mp4 |
| Live app link | Optional. The pool screen runs from the reviewer-access link. |
| Missions it serves | Web3 Native and DeFi |

### Who is it for?

DeFi trading-agent operators who need to decide which candidate pools are worth simulating before an order. The screen can run once per candidate pool when an agent evaluates an order or refreshes its pool shortlist.

### What does it improve?

Arcadian combines a typed, ranked reserve lookup with a consistent operator-defined minimum. It records the exact pool, decision, provider and billed amount. Without reserve evidence, the same input stays in REVIEW. Speed and cost savings against a trader’s existing workflow remain unmeasured.

### What does it do today?

On November 27, Arcadian bought an Ethereum WETH/USDC pool reserve measurement through Anjoman. TxLens returned $46,526,557.97 in reserves in 14.421 seconds end to end for 0.01 test USDC. The first command held the unfamiliar fallback envelope. The updated parser then verified the saved signal and receipt in keyless replay and returned READY_FOR_SIMULATION against the $1 million reserve floor. The current web workspace also supports direct multi-venue Base quotes, wallet accounts, scoped team approvals, and opt-in testnet automation tested with fixtures.

### Why would someone adopt it?

A bot can skip pools that fail its reserve floor before paying the cost of trade simulation. An operator can inspect the result and its billing evidence. The web simulator now compares direct Uniswap v3 and Aerodrome volatile quotes on Base. The demonstrated Ethereum reserve screen remains a separate workflow. Production use still needs reliability measurements and validated economics.

### How can someone try it, and who maintains it?

Clone the public repository’s `submission/season-ii` branch and follow the reviewer setup. Preview and replay need no API key. Use a funded Anjoman testnet account for new paid measurements. Maintained by `greyw0rks`.

### Purchased intelligence and outcome

Arcadian sent LIQUIDITY_DEPTH_VERIFY_GENERAL for Ethereum pool `0x8ad599c3a0ff1de082011efddc58f1908eb6e6d8`. TxLens served the request as ranked fallback #3. The returned $46,526,557.97 reserve value cleared the $1 million floor in verified replay, advancing the pool to simulation. The escrow receipt covers one delivery of 0.01 test USDC in epoch 65. A trade-size execution quote or simulation is still required for slippage, fees and price impact.

### How to run it

Use Node.js 22 and npm. Clone `submission/season-ii` and run `npm ci`. Preview with `npm run screen:pool -- --pool 0x8ad599c3a0ff1de082011efddc58f1908eb6e6d8 --chain ethereum --minimum-reserve-usd 1000000`. Expect a plan and REVIEW. Then run `npm run screen:pool -- --replay docs/evidence/anjoman-pool-nov27.jsonl`. Expect READY_FOR_SIMULATION with the recorded reserve value and cost. For a failure case, use `--chain unknown` and expect exit status 1 before any request. To open the web app locally, run npm run dev and visit http://localhost:3000. Markets and Base quotes work in guest mode. Wallet sign-in and team workspaces require the durable review database described in the workspace guide. A new reserve purchase requires an Anjoman API key and an Ethereum Sepolia escrow balance that covers the documented 0.26 test USDC hold. Follow the reviewer guide for the paid command. Research can target Ethereum, Base, Arbitrum, Optimism or Polygon pools.

### Evidence

- Public signal and request: https://devnode.telegraphprotocol.com/engine/v1/signal/0x84f69bfe4e20fd5a9c16b55f1c39892227687f948f48196ce3e25188cda4b3ff
- Recorded Engine response and receipt: https://github.com/greyw0rks/arcadian/blob/submission/season-ii/docs/evidence/anjoman-pool-nov27.jsonl
- TxLens registration 6121: https://devnode.telegraphprotocol.com/api/miners/6121
- Receipt `0x539522762c3c274f48aedaff23ec3a07616ee7b370e20a6c67f6c5cda36fd448`. 104 app tests, two evaluator tests and the production build passed for the current source. The existing demo records the November 27 workflow.

### Short public summary

Arcadian is a pool reserve screen for DeFi trading agents. For Mission 14, it buys a ranked reserve measurement through Telegraph, checks that the evidence belongs to the requested pool and compares it with the buyer’s minimum before simulation. The public walkthrough replays a real testnet purchase for 0.01 test USDC and includes a failure case. Try it from the public repository.

### Optional H2 update and tutorial links

```text
https://github.com/greyw0rks/arcadian/blob/submission/season-ii/docs/season-ii/ANJOMAN_POOL_SCREEN.md
https://github.com/greyw0rks/arcadian/pull/1
https://github.com/telegraphprotocol/bounties/issues/85#issuecomment-6587112597
```

Click **Submit 1 entry** for Arcadian and save the confirmation from Anjoman. [Submission status checklist](FINAL_CHECKLIST.md)
