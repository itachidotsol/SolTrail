"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Save,
  Printer,
  ShieldCheck,
  Terminal,
  ExternalLink,
  CheckCircle2,
  Loader2,
  Lock,
  Unlock,
} from "lucide-react";
import { SolTrailLogo } from "@/components/SolTrailLogo";
import type {
  InvestigationRecord,
  RelationshipRecord,
  ReportRecord,
  ReportSectionConfig,
  TransactionRecord,
  TransferRecord,
  WalletRecord,
} from "@/lib/types";

interface ReportBundle {
  report: ReportRecord;
  investigation: InvestigationRecord;
  wallets: WalletRecord[];
  transactions: TransactionRecord[];
  transfers: TransferRecord[];
  relationships: RelationshipRecord[];
}

export default function ReportStudioPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [bundle, setBundle] = useState<ReportBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draftingAi, setDraftingAi] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [caseName, setCaseName] = useState("");
  const [clientName, setClientName] = useState("");
  const [analystName, setAnalystName] = useState("");
  const [matterId, setMatterId] = useState("");
  const [templateType, setTemplateType] = useState("Investigative Memorandum");
  const [sections, setSections] = useState<ReportSectionConfig[]>([]);
  const [isRevoked, setIsRevoked] = useState(false);

  const loadReport = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/reports/${id}`);
      if (res.ok) {
        const d = (await res.json()) as ReportBundle;
        setBundle(d);
        setTitle(d.report.title);
        setCaseName(d.report.caseName);
        setClientName(d.report.clientName);
        setAnalystName(d.report.analystName);
        setMatterId(d.report.matterId);
        setTemplateType(d.report.templateType);
        setSections(d.report.sections);
        setIsRevoked(d.report.isRevoked);
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleSave = async (overrideRevoked?: boolean) => {
    if (!id) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      const res = await fetch(`/api/reports/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          caseName,
          clientName,
          analystName,
          matterId,
          templateType,
          sections,
          isRevoked: overrideRevoked !== undefined ? overrideRevoked : isRevoked,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setBundle((prev) => (prev ? { ...prev, report: json.report } : prev));
        setSavedMsg("Saved to local drive.");
        setTimeout(() => setSavedMsg(null), 3000);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAiAutoDraft = async () => {
    if (!bundle) return;
    setDraftingAi(true);
    try {
      const res = await fetch(`/api/investigations/${bundle.investigation.id}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question:
            "Draft concise, strictly evidence-backed executive findings and limitations for this investigative report.",
        }),
      });
      if (res.ok) {
        const ai = await res.json();
        setSections((prev) =>
          prev.map((sec) => {
            if (sec.id === "executive_summary" && ai.observed?.length) {
              return { ...sec, summary: ai.observed.join(" ") };
            }
            if (sec.id === "findings_limitations") {
              const parts = [
                ...(ai.interpretation ?? []),
                ...(ai.limitations ?? []),
              ];
              return { ...sec, summary: parts.join(" ") };
            }
            return sec;
          })
        );
        setSavedMsg("Grounded draft applied. Review before saving.");
      }
    } finally {
      setDraftingAi(false);
    }
  };

  const updateSection = (secId: string, patch: Partial<ReportSectionConfig>) => {
    setSections((prev) =>
      prev.map((s) => (s.id === secId ? { ...s, ...patch } : s))
    );
  };

  if (loading || !bundle) {
    return (
      <div className="flex h-96 items-center justify-center text-xs text-[#6B7280]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#14C58E]" />
        Loading report studio...
      </div>
    );
  }

  const { report, investigation, wallets, transactions, transfers } = bundle;

  return (
    <div className="flex h-[calc(100vh-3rem)] flex-col">
      {/* Top Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#1E222B] bg-[#0E1014] px-4 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-mono-code text-xs font-semibold text-[#7C5CFF]">
            {report.reportCode}
          </span>
          <span className="text-[#1E222B]">/</span>
          <h1 className="truncate text-[13px] font-semibold text-[#F4F5F7]">{title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {savedMsg && (
            <span className="mr-2 inline-flex items-center gap-1 text-xs text-[#14C58E]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {savedMsg}
            </span>
          )}
          <button
            onClick={handleAiAutoDraft}
            disabled={draftingAi}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#7C5CFF]/40 bg-[#141122] px-2.5 py-1.5 text-xs font-medium text-[#C4B5FD] hover:bg-[#1C1730] disabled:opacity-40"
          >
            <Terminal className="h-3.5 w-3.5" />
            {draftingAi ? "Drafting..." : "Auto-Draft"}
          </button>
          <Link
            href={`/verify/${report.reportCode}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] px-2.5 py-1.5 text-xs text-[#D1D5DB] hover:border-[#2B303C] hover:text-white"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#14C58E]" />
            Verify
          </Link>
          <a
            href={`/api/reports/${report.id}?format=html`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] px-2.5 py-1.5 text-xs text-[#D1D5DB] hover:border-[#2B303C] hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            HTML
          </a>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] px-2.5 py-1.5 text-xs text-[#D1D5DB] hover:border-[#2B303C] hover:text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
          <button
            onClick={() => handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#14C58E] px-3 py-1.5 text-xs font-semibold text-[#061811] hover:bg-[#19D99E] disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>

      {/* 3-Pane Report Studio */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* Left: Matter Details */}
        <aside className="no-print space-y-4 overflow-y-auto border-b border-[#1E222B] bg-[#0E1014] p-4 lg:col-span-3 lg:border-b-0 lg:border-r">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
            Matter Metadata
          </h2>

          <div className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block text-[11px] text-[#9CA3AF]">Template</label>
              <select
                value={templateType}
                onChange={(e) => setTemplateType(e.target.value)}
                className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-2.5 py-1.5 text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
              >
                <option value="Investigative Memorandum">Investigative Memorandum</option>
                <option value="Compliance Evidence Dossier">Compliance Evidence Dossier</option>
                <option value="Executive Briefing">Executive Briefing</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#9CA3AF]">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-2.5 py-1.5 text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#9CA3AF]">Case Name</label>
              <input
                type="text"
                value={caseName}
                onChange={(e) => setCaseName(e.target.value)}
                className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-2.5 py-1.5 text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#9CA3AF]">Client / Org</label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-2.5 py-1.5 text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#9CA3AF]">Analyst</label>
              <input
                type="text"
                value={analystName}
                onChange={(e) => setAnalystName(e.target.value)}
                className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-2.5 py-1.5 text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#9CA3AF]">Matter ID</label>
              <input
                type="text"
                value={matterId}
                onChange={(e) => setMatterId(e.target.value)}
                className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-2.5 py-1.5 font-mono-code text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2 rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] p-3">
            <p className="text-xs font-medium text-[#F4F5F7]">Verification Link Access</p>
            <p className="text-[11px] text-[#6B7280]">
              Status:{" "}
              <span className={isRevoked ? "text-[#E5484D]" : "text-[#14C58E]"}>
                {isRevoked ? "Revoked" : "Active (Read-Only)"}
              </span>
            </p>
            <button
              type="button"
              onClick={() => {
                const next = !isRevoked;
                setIsRevoked(next);
                handleSave(next);
              }}
              className={`inline-flex w-full items-center justify-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-xs font-medium ${
                isRevoked
                  ? "border-[#14C58E]/30 bg-[#0A1813] text-[#14C58E]"
                  : "border-[#E5484D]/30 bg-[#1B0E11] text-[#F87171]"
              }`}
            >
              {isRevoked ? (
                <>
                  <Unlock className="h-3.5 w-3.5" /> Restore link
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" /> Revoke link
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Center: Live Memorandum Paper */}
        <section className="overflow-y-auto bg-[#07080A] p-6 lg:col-span-5">
          <div className="mx-auto max-w-2xl rounded-[2px] bg-white p-8 text-neutral-900 shadow-2xl">
            <div className="flex items-start justify-between border-b-2 border-neutral-900 pb-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-500">
                  SOLTRAIL · {templateType}
                </p>
                <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-neutral-900">
                  {title}
                </h2>
              </div>
              <div className="rounded-[4px] bg-[#08090B] p-2">
                <SolTrailLogo size={26} />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 border border-neutral-200 bg-neutral-50 p-3 text-[11px]">
              <div>
                <span className="block text-[9px] uppercase text-neutral-500">Report ID</span>
                <strong className="font-mono-code">{report.reportCode}</strong>
              </div>
              <div>
                <span className="block text-[9px] uppercase text-neutral-500">Matter ID</span>
                <strong className="font-mono-code">{matterId || "N/A"}</strong>
              </div>
              <div>
                <span className="block text-[9px] uppercase text-neutral-500">Case Name</span>
                <strong>{caseName}</strong>
              </div>
              <div>
                <span className="block text-[9px] uppercase text-neutral-500">Analyst</span>
                <strong>{analystName}</strong>
              </div>
              <div>
                <span className="block text-[9px] uppercase text-neutral-500">Cutoff (UTC)</span>
                <strong className="font-mono-code text-[10px]">
                  {report.dataCutoffAt ?? "N/A"}
                </strong>
              </div>
              <div>
                <span className="block text-[9px] uppercase text-neutral-500">Network</span>
                <strong>Solana {investigation.network}</strong>
              </div>
            </div>

            <div className="mt-6 space-y-6">
              {sections
                .filter((s) => s.enabled)
                .map((sec) => (
                  <div key={sec.id}>
                    <h3 className="border-b border-neutral-200 pb-1 text-sm font-bold text-neutral-900">
                      {sec.title}
                    </h3>
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-neutral-700">
                      {sec.summary}
                    </p>
                    {sec.significance && (
                      <div className="mt-2 border-l-2 border-neutral-900 bg-neutral-100 px-3 py-2 text-xs text-neutral-800">
                        <strong>Investigative Significance:</strong> {sec.significance}
                      </div>
                    )}

                    {sec.id === "wallet_profiles" && wallets.length > 0 && (
                      <table className="mt-2.5 w-full border-collapse text-[10px]">
                        <thead>
                          <tr className="bg-neutral-100 text-left">
                            <th className="border border-neutral-200 px-2 py-1">Address</th>
                            <th className="border border-neutral-200 px-2 py-1">Role</th>
                            <th className="border border-neutral-200 px-2 py-1">Txs</th>
                          </tr>
                        </thead>
                        <tbody>
                          {wallets.slice(0, 10).map((w) => (
                            <tr key={w.id}>
                              <td className="border border-neutral-200 px-2 py-1 font-mono-code">
                                {w.address.slice(0, 8)}...{w.address.slice(-6)}
                              </td>
                              <td className="border border-neutral-200 px-2 py-1">
                                {w.role ?? "counterparty"}
                              </td>
                              <td className="border border-neutral-200 px-2 py-1">{w.txCount}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}

                    {sec.id === "timeline" && transfers.length > 0 && (
                      <table className="mt-2.5 w-full border-collapse text-[10px]">
                        <thead>
                          <tr className="bg-neutral-100 text-left">
                            <th className="border border-neutral-200 px-2 py-1">Route</th>
                            <th className="border border-neutral-200 px-2 py-1">Amount</th>
                            <th className="border border-neutral-200 px-2 py-1">Signature</th>
                          </tr>
                        </thead>
                        <tbody>
                          {transfers.slice(0, 10).map((tr) => (
                            <tr key={tr.id}>
                              <td className="border border-neutral-200 px-2 py-1 font-mono-code">
                                {tr.sourceAddress.slice(0, 5)}.. →{" "}
                                {tr.destinationAddress.slice(0, 5)}..
                              </td>
                              <td className="border border-neutral-200 px-2 py-1 font-mono-code">
                                {tr.amountDisplay} {tr.assetSymbol}
                              </td>
                              <td className="border border-neutral-200 px-2 py-1 font-mono-code">
                                {tr.signature.slice(0, 10)}...
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}

                    {sec.id === "evidence_appendix" && transactions.length > 0 && (
                      <ul className="mt-2 space-y-1 font-mono-code text-[10px] text-neutral-600">
                        {transactions.slice(0, 12).map((t) => (
                          <li key={t.id} className="break-all">
                            — {t.signature} ({t.verificationStatus})
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
            </div>

            <div className="mt-8 border-t border-neutral-200 pt-3 text-[10px] text-neutral-500">
              Generated locally by SolTrail ({report.reportCode}). Summarizes retrieved public
              Solana records up to the stated cutoff; does not claim immutability or independent
              certification.
            </div>
          </div>
        </section>

        {/* Right: Section Controls */}
        <aside className="no-print space-y-3 overflow-y-auto border-t border-[#1E222B] bg-[#0E1014] p-4 lg:col-span-4 lg:border-l lg:border-t-0">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
            Sections ({sections.filter((s) => s.enabled).length}/{sections.length})
          </h2>

          {sections.map((sec) => (
            <div
              key={sec.id}
              className="space-y-2 rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] p-3"
            >
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-xs font-medium text-[#F4F5F7]">{sec.title}</span>
                <input
                  type="checkbox"
                  checked={sec.enabled}
                  onChange={(e) => updateSection(sec.id, { enabled: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#14C58E]"
                />
              </label>

              {sec.enabled && (
                <>
                  <textarea
                    rows={3}
                    value={sec.summary}
                    onChange={(e) => updateSection(sec.id, { summary: e.target.value })}
                    className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] p-2 text-xs text-[#D1D5DB] focus:border-[#7C5CFF] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={sec.significance}
                    onChange={(e) => updateSection(sec.id, { significance: e.target.value })}
                    placeholder="Investigative significance (optional)..."
                    className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-2.5 py-1.5 text-[11px] text-[#D1D5DB] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
                  />
                </>
              )}
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
