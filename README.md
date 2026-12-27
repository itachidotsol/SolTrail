> [!IMPORTANT]
> ### **OFFICIAL CA**
>
> **`9sXEq5jNYj1Ezg2Ukbx5zcEVfzGd43qsQUwjofsRpump`**

# SolTrail

**Trailing Solana. Mapping every hop. Proving every claim.**

SolTrail is an open-source, **local-first** Solana wallet investigation and transaction evidence workstation. Trace multi-hop SOL and SPL flows, verify transactions directly against Solana RPC, inspect wallet profiles, and generate printable investigative reports — with all data stored locally on your machine and your own API keys configured in Settings.

---

## Core Principles

- **Evidence-First:** Every transfer, graph edge, and analytical claim links back to a verifiable Solana transaction signature.
- **Local-First Storage:** Investigations, normalized transfers (`BigInt` base units), raw provider responses, and generated reports persist locally to `./data/soltrail.db`, `./data/raw/`, and `./data/reports/`.
- **Bring Your Own API Keys:** Configure your Helius API key, custom Solana RPC URL, and optional OpenAI-compatible LLM key in `/settings`. Keys stay on your machine and are never exposed in browser-to-RPC calls.
- **No Wallet Connection Required:** Never asks for a private key, seed phrase, or wallet connect just to investigate public on-chain data.
- **Honest Limitations:** Partial retrievals, rate limits, failed transactions, and unverified decimals are explicitly disclosed.

---

## Features

1. **Case Explorer (`/`)** — Local investigation ledger, tracked wallets, recent reports, audit trail, and global command-bar lookup.
2. **New Investigation (`/investigations/new`)** — Solana Mainnet/Devnet intake for wallet addresses or transaction signatures with Base58 validation.
3. **Interactive Graph Workspace (`/investigations/[id]`)** — React Flow (`@xyflow/react`) wallet relationship graph with typed edges (`Direct SOL`, `SPL Token`, `Repeated`, `Shared Tx`, `Program`), time-window scrubber, next-hop node expansion, graph snapshots, and docked Connection Evidence Inspector.
4. **Transaction Timeline (`/timeline`)** — Chronological SOL & SPL transfer ledger with exact base-unit preservation and one-click Solana RPC verification.
5. **Wallet Profiles (`/wallets/[address]`)** — Live RPC SOL & SPL token balances, activity-over-time charts, day-of-week & hour-of-day (UTC) histograms, and connected counterparties.
6. **Evidence Library (`/evidence`)** — Searchable local archive of transactions, investigator annotations, wallet references, and graph snapshots.
7. **Report Studio (`/reports/[id]`) & Verification (`/verify/[code]`)** — 3-pane investigative memorandum builder with toggleable sections, printable PDF/HTML export, unique report IDs (`ST-YYYY-XXXXX`), data cutoff timestamps, and revocable read-only verification views.
8. **Evidence-Grounded Analysis** — Optional AI / local deterministic engine structured into **Observed**, **Interpretation**, and **Limitations** with automatic signature citation validation.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router) + TypeScript + Tailwind CSS v4
- **Graph:** React Flow (`@xyflow/react`)
- **Charts:** Recharts
- **Local Database:** Native Node.js SQLite (`node:sqlite` — requires Node 22.5+ / Node 24)
- **Blockchain Data:** Helius Enhanced Transactions API + Solana JSON-RPC

---

## Quick Start

```bash
git clone https://github.com/itachidotsol/SolTrail.git
cd SolTrail
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), then visit **Settings** (`/settings`) to add your **Helius API key**, **Solana RPC URL**, and optional **LLM API key**.

---

## License

Released under the [MIT License](./LICENSE).
