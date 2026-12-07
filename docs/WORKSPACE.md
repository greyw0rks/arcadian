# Arcadian workspace

Run `npm install` and `npm run dev` and open http://localhost:3000. The Terminal, Markets, Research, Simulation and Memo Verifier are available in guest mode. The product page is at `/about`.

## Market and execution data

- Terminal and Markets fetch public DefiLlama observations. The chart uses observation dates and presents missing sources explicitly.
- The simulator compares exact inputs and outputs across Uniswap v3 fee tiers and Aerodrome volatile pools on Base mainnet. It pins one block, compares direct fee tiers and estimates price impact relative to each pool’s fee-adjusted spot price. Exact-input results sample the winning pool at six sizes. The largest qualifying sample is a lower-bound observation within the tested range.
- The simulator has no wallet signer. It reports pool-level quotes and quoter gas units. Transaction fees, wallet approval, multi-hop routing, token-specific transfer behavior and order execution require additional verification.

## Trade Desk and evidence

The trade chain and the intelligence payment network are independent. Base Sepolia is the default x402 payment rail. `npm run check:operator` reads the wallet lock, balance and unsigned Engine challenge. A funded wallet, server-held operator token and persistent libSQL journal are needed for a paid review. Use the read-only plan first. Review and recovery use the same stable UUID. The memo verifier uses the supported network recorded in the memo and still checks the signature against an independently supplied signer.

The locally checked x402 offer on December 7, 2026 supported Base Sepolia and quoted 0.01 test USDC. The configured Base Sepolia wallet passed the read-only preflight. Provider coverage, a compatible payment quote and a signed memo are separate pieces of evidence. Current policy requires a reproducible contract-state block and executable depth bound to the exact proposed notional, both trade directions and explicit impact and slippage limits. Archived memos retain their original signature and are re-evaluated against the current policy. The payment preflight authorizes no charge and establishes no provider outcome.

## Monitoring

Guest positions, preferences and watchlists are stored in the browser. Guest monitoring can poll while its page is visible. Operator TVL rules and alerts are persisted in the configured review database. Set up a scheduler in the deployment environment to run `npm run monitor:tvl` at the desired interval with the same database configuration as the app. Each invocation evaluates the latest source observation and journals threshold crossings. The worker returns exit code 2 when some source observations are unavailable and retries on the next scheduled run. For unattended reviews, set `ARCADIAN_AUTOMATED_PURCHASES=testnet`, set `ARCADIAN_AUTO_DAILY_USDC`, and explicitly authorize a single trade subject and per-review ceiling under Monitoring. The worker uses the existing review journal and operator wallet. It only processes new eligible crossings, retains a stable review ID and holds outstanding authorizations for the Trade Desk recovery workflow. The lower of the automated cap and the operator’s daily cap applies to the wallet. A job interrupted before the review journal exists remains held for operator inspection.

## Developers

The OpenAPI entry point is `/v1/openapi.json`. The native Desk CLI remains available. Example integration downloads are served under `/sdk/`. For the read-only MCP adapter, save `arcadian.py` and `mcp.py` in the same directory and launch `python /absolute/path/to/mcp.py` over stdio with `ARCADIAN_ORIGIN` set to the running app. Paid review clients use a stable UUID v4 and the operator token, along with the server's existing per-review and daily limits.

## Deployment and remaining prerequisites

The app supports guest access and wallet-based account sessions. Connect an EOA from Team workspaces. Owners grant wallet-bound roles, set versioned proposal limits and publish approved templates to their team marketplace. Analysts can file proposals. Approvers vote on proposals they did not author. Review templates open in Studio with example inputs. Team approvals record an internal decision and do not grant wallet spending permissions.

Use HTTPS in production and set the canonical `ARCADIAN_APP_ORIGIN` if a proxy rewrites request URLs. Existing operator credentials remain separate from team membership. Email/passkey authentication, external workflow distribution, live provider activation and real paid four-check clearance still require additional work or verification. An unattended worker is only active after scheduling and operator configuration.
