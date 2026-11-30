# Screen a DEX pool with Anjoman

Arcadian buys a ranked reserve measurement for one DEX pool and compares it with the minimum capital a trading agent requires before simulating an order. The screen returns `SKIP_POOL` below that floor, `READY_FOR_SIMULATION` at or above it, or `REVIEW` for incomplete, stale or mismatched evidence. The screen checks reserve value. The proposed trade still needs an execution quote or simulation to establish depth, price impact and fees.

Anjoman's `LIQUIDITY_DEPTH_VERIFY_GENERAL` schema takes an exact pool and chain and returns `liquidity_usd` as total reserves in USD. The trade research chain can be Ethereum, Base, Arbitrum, Optimism or Polygon. The account pays from Ethereum Sepolia test USDC escrow. The API holds up to **0.26 test USDC** for one auto-routed request and reports the billed deliveries. [Intent schema](https://devnode.telegraphprotocol.com/engine/v1/intents/LIQUIDITY_DEPTH_VERIFY_GENERAL) · [Anjoman API](https://anjoman.ai/docs/using/api-keys)

## Preview and run

Use Node.js 22. From the Arcadian checkout, preview the Uniswap V3 WETH/USDC 0.3% pool on Ethereum with an example USD 1 million reserve floor.

```bash
npm run screen:pool -- --pool 0x8ad599c3a0ff1de082011efddc58f1908eb6e6d8 \
  --chain ethereum --minimum-reserve-usd 1000000
```

The preview shows the exact request and the baseline decision, `REVIEW` until reserve evidence is available. Replace the pool address, chain and reserve floor with the buyer's actual inputs.

To buy the measurement, sign in to Anjoman, fund the testnet escrow to cover the 0.26 test USDC hold and create a key. Set `TELEGRAPH_API_KEY` in your environment or the ignored `.env.local` file. [Account and API keys](https://anjoman.ai/dashboard/api-keys)

```bash
npm run screen:pool -- --pool 0x8ad599c3a0ff1de082011efddc58f1908eb6e6d8 \
  --chain ethereum --minimum-reserve-usd 1000000 \
  --purchase --out .evidence/anjoman-pool-first.jsonl
```

Read the decision, elapsed time and reported billed amount in the terminal. The private evidence file preserves the request, HTTP status, provider field provenance and payment rows where available. The screen requires a complete typed response with the original pool and chain, an Engine timestamp within five minutes, and evidence linking the field's provider to a reported delivery. The timestamp comes from the Engine response. Billing totals come from Anjoman's response and can be compared with the account ledger.

An existing evidence path prevents sending the same recorded attempt again. If a request times out or returns an incomplete answer, check your Anjoman account before deciding whether to use a new evidence path. A `REVIEW` response exits with status 2. An invalid input exits with status 1 before the script calls Anjoman. To reproduce that failure case without spending, set the chain to `unknown` in the example.

## Replay the paid November 27 run

This walkthrough uses a real testnet receipt and needs no account or API key. It fetches public node records for the saved result. The 2:22 video demonstrates the same steps. [Narrated demo](https://github.com/greyw0rks/arcadian/raw/refs/heads/submission/season-ii/docs/season-ii/arcadian-season-ii-demo.mp4)

1. Run the preview above. The operator's reserve floor is USD 1 million, and the result stays `REVIEW` before Arcadian has a reserve measurement.
2. Replay the saved purchase. The single Engine request took **14.421 s** from Arcadian and used **0.01 test USDC**. TxLens served the request as ranked fallback #3. Its USD 46,526,557.97 reserve measurement cleared the floor, producing `READY_FOR_SIMULATION` in replay. The original command recorded `REVIEW` because it expected the documented fulfillment envelope. The updated parser verifies the actual fallback format and uses the saved result at its original timestamp.

   ```bash
   npm run screen:pool -- --replay docs/evidence/anjoman-pool-nov27.jsonl
   ```

3. Inspect the report and the node's recorded response. The source binds the exact pool and chain, original request, result, payer, provider ID and escrow receipt. The account's effective test balance moved from 2.00 to 1.99 with 0.01 unbilled into the next epoch. Direct DexScreener returned the same value for the pool. TxLens also cited DexScreener, so that comparison checks the underlying value without establishing independent provider agreement. [Recorded request and signal](https://devnode.telegraphprotocol.com/engine/v1/signal/0x84f69bfe4e20fd5a9c16b55f1c39892227687f948f48196ce3e25188cda4b3ff) · [TxLens registration 6121](https://devnode.telegraphprotocol.com/api/miners/6121) · [Same-source comparison](https://api.dexscreener.com/latest/dex/pairs/ethereum/0x8ad599c3a0ff1de082011efddc58f1908eb6e6d8)
4. Change `--chain ethereum` to `--chain unknown` in the preview command. It exits before calling Anjoman. To evaluate a different real pool, provide a funded testnet key and a new evidence path. Arcadian makes no trade or simulation transaction.
