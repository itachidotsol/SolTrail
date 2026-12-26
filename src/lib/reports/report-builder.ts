import {
  getInvestigationById,
  listEvidenceItems,
  listInvestigationRelationships,
  listInvestigationTransactions,
  listInvestigationTransfers,
  listInvestigationWallets,
} from "../db/repositories";
import { formatSol, getSolscanTxUrl, shortenAddress } from "../blockchain/solana-utils";
import type { ReportRecord, ReportSectionConfig } from "../types";

export function buildDefaultReportSections(investigationId: string): ReportSectionConfig[] {
  const inv = getInvestigationById(investigationId);
  const wallets = listInvestigationWallets(investigationId);
  const txs = listInvestigationTransactions(investigationId);
  const transfers = listInvestigationTransfers(investigationId);
  const relationships = listInvestigationRelationships(investigationId);
  const verifiedCount = txs.filter((t) => t.verificationStatus === "verified_rpc").length;

  return [
    {
      id: "executive_summary",
      title: "Executive Summary",
      enabled: true,
      summary: inv
        ? `This memorandum documents an evidence-backed Solana ${inv.network} investigation initiated from ${inv.seedType} ${inv.seedInput}. Across the retrieved window, ${txs.length} transaction(s), ${transfers.length} normalized transfer(s), and ${wallets.length} wallet(s) were analyzed.`
        : "Evidence-backed Solana wallet investigation summary.",
      significance: "",
    },
    {
      id: "scope",
      title: "Investigation Scope & Cutoff",
      enabled: true,
      summary: `Network: Solana ${inv?.network ?? "mainnet-beta"}. Seed input: ${inv?.seedInput ?? "N/A"}. Data retrieval cutoff: ${inv?.dataCutoffAt ?? new Date().toISOString()}. ${verifiedCount} of ${txs.length} transactions cross-checked against Solana RPC.`,
      significance: "",
    },
    {
      id: "wallet_profiles",
      title: "Wallet Profiles",
      enabled: true,
      summary: `${wallets.length} participating address(es) identified from instruction-level transfer parsing, separating historical transfer observations from current RPC balance snapshots.`,
      significance: "",
    },
    {
      id: "timeline",
      title: "Transaction Timeline",
      enabled: true,
      summary: `Chronological sequence of ${transfers.length} observed SOL and SPL token movement(s) with exact base-unit preservation and transaction signatures.`,
      significance: "",
    },
    {
      id: "transfer_analysis",
      title: "Transfer & Relationship Analysis",
      enabled: true,
      summary: `${relationships.length} typed wallet-to-wallet or program relationship(s) classified across direct transfers, token transfers, repeated interactions, and program interactions.`,
      significance: "",
    },
    {
      id: "relationship_graph",
      title: "Relationship Graph Summary",
      enabled: true,
      summary:
        "Visual wallet relationship topology connecting verified sender and recipient nodes with evidence-backed edges.",
      significance: "",
    },
    {
      id: "findings_limitations",
      title: "Findings & Limitations",
      enabled: true,
      summary: inv?.incompleteReason
        ? `Limitations disclosed: ${inv.incompleteReason} On-chain observations confirm asset movement between public keys but do not independently prove beneficial ownership or intent.`
        : "On-chain observations confirm asset movement between public keys within the retrieved cutoff window, but do not independently establish shared ownership, identity, or intent.",
      significance: "",
    },
    {
      id: "evidence_appendix",
      title: "Evidence Appendix",
      enabled: true,
      summary: `Complete list of ${txs.length} transaction signature(s) and external Solana explorer references for independent verification.`,
      significance: "",
    },
  ];
}

export function renderPrintableReportHtml(report: ReportRecord): string {
  const inv = getInvestigationById(report.investigationId);
  const wallets = listInvestigationWallets(report.investigationId);
  const txs = listInvestigationTransactions(report.investigationId);
  const transfers = listInvestigationTransfers(report.investigationId);
  const relationships = listInvestigationRelationships(report.investigationId);
  const notes = listEvidenceItems({
    investigationId: report.investigationId,
    evidenceType: "note",
  });

  const enabledSections = report.sections.filter((s) => s.enabled);
  const network = inv?.network ?? "mainnet-beta";

  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const sectionBlocks = enabledSections
    .map((sec) => {
      let extraHtml = "";
      if (sec.id === "wallet_profiles") {
        extraHtml = `
          <table>
            <thead><tr><th>Address</th><th>Role</th><th>Label</th><th>Current SOL</th><th>Observed Txs</th></tr></thead>
            <tbody>
              ${wallets
                .map(
                  (w) => `<tr>
                    <td class="mono">${esc(w.address)}</td>
                    <td>${esc(w.role ?? "counterparty")}</td>
                    <td>${esc(w.label ?? "Unlabeled")}</td>
                    <td class="mono">${esc(formatSol(w.solBalanceLamports))} SOL</td>
                    <td>${w.txCount}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>`;
      } else if (sec.id === "timeline") {
        extraHtml = `
          <table>
            <thead><tr><th>Time (UTC)</th><th>Sender</th><th>Recipient</th><th>Asset & Amount</th><th>Status</th><th>Signature</th></tr></thead>
            <tbody>
              ${transfers
                .slice(0, 100)
                .map(
                  (tr) => `<tr>
                    <td class="mono">${esc(tr.blockTime ?? "Unknown")}</td>
                    <td class="mono">${esc(shortenAddress(tr.sourceAddress, 6, 4))}</td>
                    <td class="mono">${esc(shortenAddress(tr.destinationAddress, 6, 4))}</td>
                    <td class="mono">${esc(tr.amountDisplay)} ${esc(tr.assetSymbol)}</td>
                    <td>${esc(tr.txStatus ?? "success")}</td>
                    <td class="mono"><a href="${esc(getSolscanTxUrl(tr.signature, network))}">${esc(shortenAddress(tr.signature, 8, 6))}</a></td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>`;
      } else if (sec.id === "transfer_analysis") {
        extraHtml = `
          <table>
            <thead><tr><th>Source</th><th>Target</th><th>Relationship Type</th><th>Tx Count</th><th>Assets</th></tr></thead>
            <tbody>
              ${relationships
                .map(
                  (r) => `<tr>
                    <td class="mono">${esc(shortenAddress(r.sourceAddress, 6, 4))}</td>
                    <td class="mono">${esc(shortenAddress(r.targetAddress, 6, 4))}</td>
                    <td>${esc(r.relationshipType.replace(/_/g, " "))}</td>
                    <td>${r.txCount}</td>
                    <td>${esc(r.assets.join(", "))}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>`;
      } else if (sec.id === "evidence_appendix") {
        extraHtml = `
          <table>
            <thead><tr><th>Signature</th><th>Slot</th><th>Provider</th><th>Verification</th><th>Explorer</th></tr></thead>
            <tbody>
              ${txs
                .map(
                  (t) => `<tr>
                    <td class="mono">${esc(t.signature)}</td>
                    <td class="mono">${t.slot}</td>
                    <td>${esc(t.sourceProvider)}</td>
                    <td>${esc(t.verificationStatus)}</td>
                    <td><a href="${esc(getSolscanTxUrl(t.signature, network))}">Solscan</a></td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>`;
      } else if (sec.id === "findings_limitations" && notes.length > 0) {
        extraHtml = `
          <div class="notes-box">
            <strong>Investigator Notes</strong>
            <ul>
              ${notes.map((n) => `<li><strong>${esc(n.title)}:</strong> ${esc(n.content)}</li>`).join("")}
            </ul>
          </div>`;
      }

      return `
        <section>
          <h2>${esc(sec.title)}</h2>
          <p>${esc(sec.summary)}</p>
          ${sec.significance ? `<p class="sig"><strong>Investigative Significance:</strong> ${esc(sec.significance)}</p>` : ""}
          ${extraHtml}
        </section>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(report.title)} — ${esc(report.reportCode)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 40px auto; max-width: 960px; line-height: 1.55; font-size: 13px; }
    header { border-bottom: 2px solid #0f172a; padding-bottom: 20px; margin-bottom: 28px; }
    .brand { font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #0284c7; font-weight: 700; }
    h1 { font-size: 26px; margin: 8px 0 4px; }
    .meta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 16px; background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px; border-radius: 6px; }
    .meta-item span { display: block; font-size: 10px; text-transform: uppercase; color: #64748b; }
    .meta-item strong { font-size: 12px; }
    section { margin-bottom: 26px; page-break-inside: avoid; }
    h2 { font-size: 16px; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; margin-bottom: 10px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
    th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; word-break: break-all; }
    th { background: #f1f5f9; font-weight: 600; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px; }
    .sig { background: #f0f9ff; border-left: 3px solid #0284c7; padding: 8px 12px; }
    .notes-box { background: #fffbeb; border: 1px solid #fde68a; padding: 10px 14px; border-radius: 6px; margin-top: 10px; }
    footer { margin-top: 40px; border-top: 1px solid #cbd5e1; padding-top: 12px; font-size: 11px; color: #64748b; }
    @media print { body { margin: 16px; } }
  </style>
</head>
<body>
  <header>
    <div class="brand">SOLTRAIL · ${esc(report.templateType)}</div>
    <h1>${esc(report.title)}</h1>
    <div class="meta-grid">
      <div class="meta-item"><span>Report ID</span><strong class="mono">${esc(report.reportCode)}</strong></div>
      <div class="meta-item"><span>Case / Matter</span><strong>${esc(report.caseName || report.matterId || "N/A")}</strong></div>
      <div class="meta-item"><span>Analyst</span><strong>${esc(report.analystName || "Investigator")}</strong></div>
      <div class="meta-item"><span>Created (UTC)</span><strong class="mono">${esc(report.createdAt)}</strong></div>
      <div class="meta-item"><span>Data Cutoff (UTC)</span><strong class="mono">${esc(report.dataCutoffAt ?? "N/A")}</strong></div>
      <div class="meta-item"><span>Network</span><strong>Solana ${esc(network)}</strong></div>
    </div>
  </header>
  ${sectionBlocks}
  <footer>
    Generated locally by SolTrail (${esc(report.reportCode)}). This report reflects retrieved public Solana blockchain records up to the stated data cutoff time and does not claim independent certification or immutability.
  </footer>
</body>
</html>`;
}
