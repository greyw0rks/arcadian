# Arcadian — submission draft

**Apps & Agents · Mission 14 · Web3 Native and DeFi.** Deadline: December 1, 2026, 23:59 UTC. This draft distinguishes implemented behavior from evidence still to collect. It is not a submitted entry or an official score.

## Project summary for Anjoman

Arcadian helps DeFi trading agents screen pools before simulating an order. Enter a pool address, chain and minimum reserve value. Arcadian requests a ranked reserve measurement from Telegraph through Anjoman, checks the typed response and its reported provider and receipt, then decides whether to skip the pool, simulate the order or hold it for review. The desk also supports inspecting signed trade memos. Try the public desk or run the pool screen from source. [Desk](https://arcadian-gamma.vercel.app/desk) · [Verifier](https://arcadian-gamma.vercel.app/verify) · [Pool screen](ANJOMAN_POOL_SCREEN.md)

## Five commercial answers

**Who is it for?** DeFi trading-agent operators choosing which pools to simulate for a candidate order. An operator can run one reserve screen per candidate pool. Actual frequency and buyer demand remain unmeasured.

**What does it improve?** It replaces a manual reserve lookup for this step with one typed request and applies the same buyer-defined minimum every time. The result records the exact pool, threshold, provider and reported cost. The baseline for the same input is `REVIEW` pending a reserve measurement. A comparison with an operator's existing tools remains pending.

**What does it do today?** On November 27 Arcadian bought an Ethereum WETH/USDC pool measurement from TxLens through Anjoman. The request returned USD 46,526,557.97 in reserves, took 14.421 s end to end and billed 0.01 test USDC. The original parser held the ranked-fallback response. The updated parser then verified the recorded signal and escrow receipt and returned `READY_FOR_SIMULATION` against the USD 1 million reserve floor in keyless replay. [Paid evidence](../evidence/anjoman-pool-nov27.jsonl) · [Reproduction steps](ANJOMAN_POOL_SCREEN.md)

**Why would someone adopt it?** A bot can reject a pool that falls below its liquidity floor before spending work on a trade simulation. Operators still need to validate execution for the proposed size and confirm relevant provider coverage, measured reliability and production economics. Independent adoption and willingness to pay remain unverified.

**How can someone try it?** Run `npm run screen:pool` with a pool address, chain and reserve floor. Preview needs no credentials. The paid command uses an Anjoman key and up to 0.26 test USDC held in Ethereum Sepolia escrow. `greyw0rks` maintains the project. [Run instructions](ANJOMAN_POOL_SCREEN.md)

## Demo link and recording sequence

The three-minute accessible walkthrough is ready for reviewers. It replays the actual paid result and includes the baseline and failure case. [Reviewer walkthrough](ANJOMAN_POOL_SCREEN.md#replay-the-paid-november-27-run)

| Segment | What the reviewer sees |
| --- | --- |
| Problem, 25 seconds | Show the pool, chain and operator's reserve floor. Preview the request and show why the screen starts at `REVIEW`. |
| Purchase, 40 seconds | Replay the November 27 canonical request and show the exact sent input, payment rail and returned provider provenance. |
| Result, 45 seconds | Show the measured reserve against the floor, the resulting screening decision, reported cost, latency and receipt. Explain what the next trade simulation must establish. |
| Failure, 30 seconds | Run the same command with an unsupported chain and show that it makes no paid request. |
| Try it, 20 seconds | Show the command and public links. Invite reviewers to use another real pool and send reproducible feedback. |

Record actual behavior. Do not stage five fictional honeypots, claim execution that did not occur, or describe illustrative test fixtures as live purchases.

## Evidence and submission fields

- Track and mission. **Apps & Agents, Mission 14 Web3 Native & DeFi.**
- Source and demo. Use the [review branch](https://github.com/greyw0rks/arcadian/tree/submission/season-ii), [accessible walkthrough](ANJOMAN_POOL_SCREEN.md) and [hosted desk](https://arcadian-gamma.vercel.app/desk).
- Paid proof. Receipt `0x539522762c3c274f48aedaff23ec3a07616ee7b370e20a6c67f6c5cda36fd448`, escrow epoch 65, registered TxLens miner 6121, one automated purchase. [Public signal](https://devnode.telegraphprotocol.com/engine/v1/signal/0x84f69bfe4e20fd5a9c16b55f1c39892227687f948f48196ce3e25188cda4b3ff)
- Reviewer setup. Keyless preview and evidence replay, or a funded testnet API key for new inputs. No production, customer adoption or independent outside review is claimed.
- Entrant fields. Add team, contact details and selected showcase and buyer-introduction permissions in Anjoman.

Current checklist, including portal sign-in and eligible evidence. [Final checklist](FINAL_CHECKLIST.md)
