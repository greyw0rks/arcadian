# Arcadian

See [Arcadian workspace](docs/WORKSPACE.md) for the Terminal, simulator, monitoring worker and v1 API.

[Season II submission checklist](docs/season-ii/FINAL_CHECKLIST.md) · [Anjoman pool screen](docs/season-ii/ANJOMAN_POOL_SCREEN.md) · [Evaluator review packet](docs/reviewer-packet/README.md)

Arcadian is a **DeFi pre-trade evidence gate** for Telegraph Season II, Mission 14. It takes a token contract, trading chain and USD notional, purchases four kinds of intelligence through Telegraph, and returns a signed policy decision with evidence and measured spend.

The repository also includes the original DeFi pool research UI and a miner providing deterministic TVL and supply-yield measurements. Try the hosted [desk](https://arcadian-gamma.vercel.app/desk) and [memo verifier](https://arcadian-gamma.vercel.app/verify). November 2 hosting checks confirm configured payment protection, shared storage, request preview and access to the migrated archived review; no fresh paid review is claimed.

## Run locally

Requires Node.js 22 and npm.

```bash
git clone --branch submission/season-ii https://github.com/greyw0rks/arcadian.git
cd arcadian
npm ci
npm run dev
```

Open `http://localhost:3000/desk` and select **Preview request plan**. Preview validates the input without calling providers or authorizing payment.

No wallet or payment credentials are needed to preview the request plan. If you later configure a paid local review, `npm run setup:operator` creates `.env.local` with a dedicated testnet payer, random operator access token and durable local SQLite file. It preserves any existing environment file. Keys and tokens stay on the server; the operator token is entered into the desk's access field for a paid review. Resolve the documented provider coverage gaps before another purchase.

```bash
npm run check:operator   # reads configuration, storage, USDC balance and a v2 challenge
npm test                # policy, payment, receipts, settlement, recovery and measurements
npm run build
```

The original paid desk is configured for **Telegraph's test USDC on Ethereum Sepolia**, token `0xcc194e1a843B658526D0D5C431f670028582Ae17`, chain 11155111. On November 27, the Engine's unsigned quote omitted that network for exact x402 payment, so the desk's operator check refused it. The default desk ceiling is **0.05 test USDC** across four checks, with a **0.25** per-review cap and a configurable daily limit of **1**. For the Anjoman account-based pool screen and its separate **0.26 test USDC** hold, use the [pool-screen walkthrough](docs/season-ii/ANJOMAN_POOL_SCREEN.md).

## Gate behavior

| Check | Telegraph Intent |
|---|---|
| Contract security | `SMART_CONTRACT_AUDIT` |
| Trading integrity | `WASH_TRADING_DETECTION` |
| Token contract state | `ONCHAIN_METRIC_VERIFY` |
| Executable liquidity | `LIQUIDITY_DEPTH_VERIFY` |

The Engine owns routing. On the current deployment the four policy families map to their exact `_GENERAL` child Intents; requests, receipts and signal records must agree on that child. The official x402 v2 SDK permits only the configured payment chain/token and capped amount. Domain and timeout are checked before signing, and the authorization is stored before submission. Legacy Base Sepolia reviews retain their original payment network for recovery.

`PROCEED` requires all four checks, matching token and chain, observations at most five minutes old, confidence at least 0.8, and required risk scores at most 20/100. Trade size must be at most 1% of reported executable USD depth. Missing or unsupported evidence returns `REVIEW` or `NO_DATA`; a current verified threat returns `BLOCK`. See [agent/policy.ts](agent/policy.ts) for the versioned policy.

Confirmed spend requires a matching USDC authorization nonce and Transfer event. Consumption receipts and recorded signals are bound to the request and kept separately from the agent's signature. A signature proves memo authorship and integrity. Trade execution stays with the operator.

## API

| Route | Purpose |
|---|---|
| `GET /api/desk` | Configuration state |
| `POST /api/desk` | Preview or create an idempotent capped review |
| `GET /api/desk?requestId=<uuid>` | Read a stored review with operator access |
| `POST /api/desk/reconcile` | Verify existing authorizations and recover a review |
| `POST /api/telegraph/measure` | Deterministic TVL or observed yield |
| `GET` / `POST /api/telegraph/risk` | Original pool research score |
| `GET /api/telegraph/universe` | Pool research chains and assets |
| `GET /api/health` | Health |

A paid review requires a UUID v4 `requestId` and `x-desk-token`. Retries with the same ID return the stored review; another request cannot spend from a wallet with unresolved authorizations. Recovery accepts an optional `transactions` map from check Intent to known settlement hash.

```json
{
  "preview": true,
  "subject": {
    "tokenAddress": "0x4200000000000000000000000000000000000006",
    "chain": "Base",
    "notionalUsd": 1000
  },
  "maximumSpendUsdc": "0.05"
}
```

The token being researched is on Base **mainnet** in this example; intelligence is purchased with Telegraph's Ethereum Sepolia **test** USDC. These networks are configured separately.

## Evaluation material

[56 synthetic liquidity preference pairs](evaluation/liquidity-depth/README.md) were submitted under `LIQUIDITY_DEPTH_VERIFY_GENERAL` and all remained **eligible** on November 27. The active pool had 576 eligible rows from 10 contributors. The pinned official data gate passed, 43 cases have arithmetic references, and seven synthetic Mission 14 integration checks passed. Run `npm run check:evaluation` to reproduce the artifact checks. [Contributor rows](https://devnode.telegraphprotocol.com/api/evalpool/submissions/mine?submitter=0x2c051eD5452B3630B2151203d5003b759ECBFDF1&intent_id=LIQUIDITY_DEPTH_VERIFY_GENERAL) · [Pool status](https://devnode.telegraphprotocol.com/api/evalpool/status?intent_id=LIQUIDITY_DEPTH_VERIFY_GENERAL)

## Miner registration

The manifest advertises **`TVL_LOOKUP_GENERAL` and `CRYPTO_YIELD_RATE_GENERAL`**. TVL uses complete DefiLlama protocol or protocol-chain totals, or exact pool TVL. Supply yield excludes reward incentives and uses an exact single-asset pool or a disclosed TVL-weighted sample of at most five matching pools. Canonical `supply_apy` is in basis points. Pool TVL is not executable trade depth.

The new `arcadian-defi-measurements` identity (YAML ID 20261102) belongs to the chosen signed-in account. [Anjoman accepted the exact hosted YAML](docs/evidence/anjoman-validation-nov02.json); its empty sandbox probe returns the expected HTTP 400, and real TVL/supply-yield requests return 200. Sponsored registration currently returns HTTP 500; there is no confirmed new registration ID. The address-only simulation reports insufficient MACHINA allowance. Historical registrations 173 and 401 belong to a different wallet and are not being changed. See [the current handoff](HANDOFF.md).

```bash
npm run check:yaml -- --anjoman-report docs/evidence/anjoman-validation-nov02.json
# Address-only simulation; use the selected owner and fee address from .env.local.example:
npm run register -- --validation-report docs/evidence/anjoman-validation-nov02.json
# Only after registration has a confirmed ID:
REGISTER_ID=<confirmed-id> npm run check:telegraph
```

The script requires hash-bound Anjoman validation, hosted bytes matching the local manifest, successful real TVL and supply-yield requests, and canonical Intents. Its default is simulation; CLI broadcast requires the owner's key and `--broadcast`. Signed-in email accounts use Anjoman's sponsored UI instead. `check:telegraph` requires a confirmed registration ID, active node status, matching hash, URL and exact Intents.

## Deploy and reproduce

The app uses Next.js 15, React 18, TypeScript, viem, official x402 v2 packages and libSQL. A Vercel paid deployment requires a shared remote libSQL/Turso database; ephemeral local storage is refused. See [the operator guide](docs/season-ii/OPERATIONS.md), [build plan](docs/season-ii/BUILD.md) and [current handoff](HANDOFF.md).

The official H2 deadline is **December 1, 2026, 23:59 UTC** (December 2, 00:59 Lagos). October preparation and testnet activity are separate from H2-period evidence. See [the score plan](docs/season-ii/SCORE_PLAN.md).
