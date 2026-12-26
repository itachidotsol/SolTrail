"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ShieldAlert, ExternalLink, AlertTriangle } from "lucide-react";
import { SolTrailLogo } from "@/components/SolTrailLogo";
import { CopyButton, VerificationBadge } from "@/components/Badges";
import type {
  InvestigationRecord,
  ReportRecord,
  TransactionRecord,
} from "@/lib/types";

interface VerifyBundle {
  report: ReportRecord;
  investigation: InvestigationRecord;
  transactions: TransactionRecord[];
}

export default function ReportVerificationPage() {
  const params = useParams<{ code: string }>();
  const code = params?.code;

  const [data, setData] = useState<VerifyBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!code) return;
    fetch(`/api/reports/${encodeURIComponent(code)}`)
      .then((r) => {
        if (!r.ok) {
          setNotFound(true);
          return null;
        }
        return r.json();
      })
      .then((d) => {
        if (d) setData(d);
      })
      .finally(() => setLoading(false));
  }, [code]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-xs text-[#6B7280]">
        Checking SolTrail report record...
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="mx-auto max-w-lg px-6 py-20 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-[#E5484D]" />
        <h1 className="mt-4 text-lg font-semibold text-[#F4F5F7]">Report Not Found</h1>
        <p className="mt-2 text-xs text-[#6B7280]">
          No local SolTrail report matches identifier{" "}
          <span className="font-mono-code text-[#D1D5DB]">{code}</span>.
        </p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-[4px] bg-[#14C58E] px-4 py-2 text-xs font-semibold text-[#061811]"
        >
          Return to SolTrail
        </Link>
      </div>
    );
  }

  const { report, investigation, transactions } = data;

  if (report.isRevoked) {
    return (
      <div className="mx-auto max-w-lg px-6 py-20 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-[#D99B26]" />
        <h1 className="mt-4 text-lg font-semibold text-[#F4F5F7]">Sharing Link Revoked</h1>
        <p className="mt-2 text-xs text-[#6B7280]">
          The owner of report{" "}
          <span className="font-mono-code text-[#D1D5DB]">{report.reportCode}</span> has
          revoked read-only verification access.
        </p>
      </div>
    );
  }

  const cluster = investigation?.network === "devnet" ? "?cluster=devnet" : "";

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-6 py-12">
      <div className="flex items-center justify-between border-b border-[#1E222B] pb-5">
        <div className="flex items-center gap-3">
          <SolTrailLogo size={28} />
          <div>
            <p className="font-mono-code text-[11px] text-[#14C58E]">
              READ-ONLY REPORT VERIFICATION
            </p>
            <h1 className="text-lg font-semibold text-[#F4F5F7]">{report.title}</h1>
          </div>
        </div>
        <span className="rounded-[4px] border border-[#1E222B] bg-[#0E1014] px-3 py-1 font-mono-code text-xs font-semibold text-[#7C5CFF]">
          {report.reportCode}
        </span>
      </div>

      <div className="grid grid-cols-1 divide-y divide-[#1E222B] rounded-[4px] border border-[#1E222B] bg-[#0E1014] text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <span className="text-[11px] text-[#6B7280]">Created (UTC)</span>
          <p className="mt-1 font-mono-code text-[#F4F5F7]">{report.createdAt}</p>
        </div>
        <div className="p-4">
          <span className="text-[11px] text-[#6B7280]">Data Cutoff (UTC)</span>
          <p className="mt-1 font-mono-code text-[#F4F5F7]">{report.dataCutoffAt ?? "N/A"}</p>
        </div>
        <div className="p-4">
          <span className="text-[11px] text-[#6B7280]">Network</span>
          <p className="mt-1 font-mono-code text-[#F4F5F7]">
            Solana {investigation?.network ?? "mainnet-beta"}
          </p>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-[4px] border border-[#1E222B] border-l-2 border-l-[#D99B26] bg-[#14110B] p-3.5 text-xs text-[#E5C07B]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D99B26]" />
        <p>
          This page displays report metadata and underlying Solana transaction signatures recorded
          at generation time. SolTrail does not claim immutability or independent certification;
          verify each signature directly on-chain below.
        </p>
      </div>

      <div className="rounded-[4px] border border-[#1E222B] bg-[#0E1014]">
        <div className="border-b border-[#1E222B] px-4 py-2.5">
          <h2 className="text-xs font-semibold text-[#F4F5F7]">
            Underlying Blockchain Evidence ({transactions.length} transactions)
          </h2>
        </div>
        <div className="divide-y divide-[#1E222B]">
          {transactions.map((tx) => (
            <div
              key={tx.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-mono-code text-[#F4F5F7]">{tx.signature}</p>
                <p className="mt-0.5 font-mono-code text-[10px] text-[#6B7280]">
                  Slot {tx.slot} · {tx.sourceProvider} · {tx.status}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <VerificationBadge status={tx.verificationStatus} />
                <CopyButton text={tx.signature} />
                <a
                  href={`https://solscan.io/tx/${tx.signature}${cluster}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-[#9CA3AF] hover:text-[#14C58E]"
                >
                  Solscan <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
