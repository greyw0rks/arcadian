# Liquidity evaluation material — submission draft

**Unsent H2 draft.** The material upload is complete; this document is not a bounty comment, competition entry or award claim.

Arcadian contributes 56 synthetic preference pairs for `LIQUIDITY_DEPTH_VERIFY_GENERAL`, measuring whether an answer distinguishes executable trade depth from reserve value, stale or unbound observations, incorrect units, shared routes and execution constraints. The intended user is a DeFi trading agent deciding whether evidence can support a proposed exposure.

Contributor: `0x2c051eD5452B3630B2151203d5003b759ECBFDF1`. Submitted October 30, 2026 on signing chain 11155111. All 56 rows are eligible; zero duplicates or rejections. JSONL: 48,124 bytes, SHA-256 `f0b0a0e97b21d92aafab718a5641b00d1b21ab7aa302f9ee4a252a94f847bad5`.

The [material directory](../../evaluation/liquidity-depth/README.md) contains 11 scenario families, 43 executable arithmetic references, 13 reasoning cases, balanced blind-review packets, versioned failed iterations, pinned official audit output and signed submission evidence. The official audit passes with an answer-only probe of 65%, exactly its boundary. This is limited development evidence, not robust generalization.

[Seven synthetic impact checks](../../evaluation/liquidity-depth/mission-impact.json) exercise Arcadian's production parser and policy: TVL substitution, wrong chain, stale data, insufficient shared depth, metadata instructions and unspecified units hold the trade; a supported-depth control proceeds. Other check/payment inputs are fixtures. These checks demonstrate application boundaries, not live routing improvement or an independently measured baseline gain.

The November 27 readback contains all 56 matching Arcadian row hashes, each still eligible. The active judgment-class pool has 576 eligible rows from 10 contributors, with 301 assigned to qualification and 275 to ranking. The active corpus is `7913135da9da4b05b83f8d33f5fdd41b4715e35f15573d4610932bd1a3409b5e` at epoch 64. The pool minimum is three contributors. Use of these specific Arcadian pairs in a ranking run remains unverified. [Contributor rows](https://devnode.telegraphprotocol.com/api/evalpool/submissions/mine?submitter=0x2c051eD5452B3630B2151203d5003b759ECBFDF1&intent_id=LIQUIDITY_DEPTH_VERIFY_GENERAL) · [Pool status](https://devnode.telegraphprotocol.com/api/evalpool/status?intent_id=LIQUIDITY_DEPTH_VERIFY_GENERAL)

## Reproduce

```bash
npm ci
npm run check:evaluation
npm run test:evaluation
npm run check:liquidity-impact
```

Follow the material README to rerun the source-pinned official Python audit. Give an independent DeFi reviewer the unlabeled packet and template before disclosing labels. No independent human review, trained adapter, private unseen benchmark or network-performance gain is claimed. Synthetic provenance remains unverified on the node.

Before filing, confirm the material-only form path and disclose the October 30 upload date. Include any completed independent reference review and the reproducible source revision. Telegraph closed the original bounty and moved coordination to Mission 14. Arcadian’s November 2 report was a technical question in the older thread. [Submission checklist](FINAL_CHECKLIST.md) · [Technical report comment](https://github.com/telegraphprotocol/bounties/issues/85#issuecomment-6587112597) · [Mission 14](https://github.com/telegraphprotocol/bounties/issues/202)
