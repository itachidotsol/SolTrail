"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutGrid,
  Plus,
  GitFork,
  Clock,
  Wallet,
  FolderArchive,
  FileText,
  Settings,
  HardDrive,
  Pin,
  Search,
  Menu,
  X,
  CornerDownLeft,
} from "lucide-react";
import { SolTrailLogo } from "@/components/SolTrailLogo";
import type { InvestigationRecord } from "@/lib/types";

const NAV_ITEMS = [
  { href: "/", label: "Case Explorer", icon: LayoutGrid },
  { href: "/investigations/new", label: "New Investigation", icon: Plus },
  { href: "/workspace", label: "Graph Workspace", icon: GitFork },
  { href: "/timeline", label: "Timeline", icon: Clock },
  { href: "/wallets", label: "Wallets", icon: Wallet },
  { href: "/evidence", label: "Evidence Library", icon: FolderArchive },
  { href: "/reports", label: "Report Studio", icon: FileText },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [pinned, setPinned] = useState<InvestigationRecord[]>([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [cmdRunning, setCmdRunning] = useState(false);

  const isVerifyPage = pathname?.startsWith("/verify/");

  useEffect(() => {
    if (isVerifyPage) return;
    fetch("/api/investigations")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.investigations) {
          setPinned(
            (data.investigations as InvestigationRecord[])
              .filter((i) => i.isPinned)
              .slice(0, 6)
          );
        }
      })
      .catch(() => {});
  }, [pathname, isVerifyPage]);

  const handleGlobalLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = cmdQuery.trim();
    if (!q || cmdRunning) return;
    setCmdRunning(true);
    try {
      const res = await fetch("/api/investigations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seedInput: q }),
      });
      const json = await res.json();
      if (res.ok && json.investigation?.id) {
        setCmdQuery("");
        router.push(`/investigations/${json.investigation.id}`);
      } else {
        router.push(`/investigations/new?seed=${encodeURIComponent(q)}`);
      }
    } finally {
      setCmdRunning(false);
    }
  };

  if (isVerifyPage) {
    return <main className="min-h-screen bg-[#08090B]">{children}</main>;
  }

  return (
    <div className="flex min-h-screen bg-[#08090B] text-[#F4F5F7]">
      {/* Left Navigation Rail */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-[228px] shrink-0 flex-col border-r border-[#1E222B] bg-[#0E1014] transition-transform lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="flex h-12 items-center justify-between border-b border-[#1E222B] px-4">
          <Link href="/" className="flex items-center gap-2.5">
            <SolTrailLogo size={24} />
            <span className="text-[13px] font-semibold tracking-tight text-[#F4F5F7]">
              SolTrail
            </span>
          </Link>
          <span className="font-mono-code text-[10px] text-[#6B7280]">SOL</span>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href ||
                  (item.href === "/workspace" &&
                    pathname?.startsWith("/investigations/") &&
                    pathname !== "/investigations/new") ||
                  (item.href !== "/" && pathname?.startsWith(item.href + "/"));

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 rounded-[4px] px-2.5 py-1.5 text-[13px] transition-colors ${
                  active
                    ? "bg-[#15181E] font-medium text-[#F4F5F7] shadow-[inset_2px_0_0_#14C58E]"
                    : "text-[#9CA3AF] hover:bg-[#15181E]/70 hover:text-[#F4F5F7]"
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    active ? "text-[#14C58E]" : "text-[#6B7280]"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}

          {/* Pinned Cases */}
          {pinned.length > 0 && (
            <div className="mt-5 border-t border-[#1E222B] pt-3">
              <div className="mb-1.5 flex items-center gap-1.5 px-2.5 text-[11px] text-[#6B7280]">
                <Pin className="h-3 w-3" />
                <span>Pinned</span>
              </div>
              <div className="space-y-0.5">
                {pinned.map((inv) => (
                  <Link
                    key={inv.id}
                    href={`/investigations/${inv.id}`}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2 rounded-[4px] px-2.5 py-1.5 text-xs transition-colors ${
                      pathname === `/investigations/${inv.id}`
                        ? "bg-[#15181E] text-[#F4F5F7]"
                        : "text-[#9CA3AF] hover:bg-[#15181E]/60 hover:text-[#F4F5F7]"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        inv.status === "completed"
                          ? "bg-[#14C58E]"
                          : inv.status === "partial"
                          ? "bg-[#D99B26]"
                          : "bg-[#7C5CFF]"
                      }`}
                    />
                    <span className="truncate">{inv.title}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </nav>

        {/* Local Drive Footer */}
        <div className="border-t border-[#1E222B] p-3">
          <Link
            href="/settings"
            className="flex items-center gap-2.5 rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] px-2.5 py-2 transition-colors hover:border-[#2B303C]"
          >
            <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#14C58E]" />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium text-[#F4F5F7]">Local SQLite</p>
              <p className="truncate font-mono-code text-[10px] text-[#6B7280]">
                ./data/soltrail.db
              </p>
            </div>
          </Link>
        </div>
      </aside>

      {/* Right Content Column with 48px Global Command Header */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between gap-4 border-b border-[#1E222B] bg-[#0E1014]/95 px-4 backdrop-blur">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              onClick={() => setMobileOpen((v) => !v)}
              className="rounded-[4px] p-1.5 text-[#9CA3AF] hover:bg-[#15181E] hover:text-white lg:hidden"
              aria-label="Toggle navigation"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <form onSubmit={handleGlobalLookup} className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
              <input
                type="text"
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Inspect Solana wallet address or transaction signature..."
                className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] py-1.5 pl-8 pr-16 font-mono-code text-xs text-[#F4F5F7] placeholder-[#6B7280] transition-colors focus:border-[#7C5CFF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={cmdRunning || !cmdQuery.trim()}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-[3px] bg-[#15181E] px-1.5 py-0.5 text-[10px] font-medium text-[#9CA3AF] hover:text-[#F4F5F7] disabled:opacity-40"
              >
                <span>{cmdRunning ? "..." : "Run"}</span>
                <CornerDownLeft className="h-2.5 w-2.5" />
              </button>
            </form>
          </div>

          <div className="hidden items-center gap-3 text-[11px] text-[#6B7280] sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#14C58E]" />
              Mainnet Ready
            </span>
            <span className="text-[#1E222B]">|</span>
            <Link
              href="/investigations/new"
              className="rounded-[4px] bg-[#14C58E] px-2.5 py-1 text-xs font-semibold text-[#061811] transition-colors hover:bg-[#19D99E]"
            >
              New Case
            </Link>
          </div>
        </header>

        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
