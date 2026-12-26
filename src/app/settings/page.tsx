"use client";

import React, { useEffect, useState } from "react";
import {
  HardDrive,
  Save,
  Download,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";
import type { ApiUsageLog, LocalSettings } from "@/lib/types";

interface SettingsPayload {
  settings: LocalSettings & { hasHeliusKey: boolean; hasLlmKey: boolean };
  storage: {
    dataDirectory: string;
    totalBytes: number;
    rawBytes: number;
    reportsBytes: number;
    dbBytes: number;
    counts: {
      investigations: number;
      wallets: number;
      transactions: number;
      evidence: number;
      reports: number;
    };
  };
  apiUsage: ApiUsageLog[];
}

function fmtBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

export default function SettingsPage() {
  const [payload, setPayload] = useState<SettingsPayload | null>(null);
  const [form, setForm] = useState<Partial<LocalSettings>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/settings");
      if (res.ok) {
        const d = (await res.json()) as SettingsPayload;
        setPayload(d);
        setForm(d.settings);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        setNotice({ ok: true, text: "Settings saved to ./data/settings.json." });
        await loadSettings();
      } else {
        setNotice({ ok: false, text: "Failed to save settings." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (action: "test-helius" | "test-rpc") => {
    setTesting(action);
    setNotice(null);
    try {
      await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (json.ok) {
        setNotice({
          ok: true,
          text:
            action === "test-rpc"
              ? `Solana RPC connected (slot ${json.slot}, core ${json.version}).`
              : "Helius API key verified.",
        });
      } else {
        setNotice({ ok: false, text: json.error || "Connection test failed." });
      }
      await loadSettings();
    } finally {
      setTesting(null);
    }
  };

  const handleExportBackup = async () => {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "export-backup" }),
    });
    if (res.ok) {
      const { backup } = await res.json();
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `soltrail-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleWipe = async () => {
    if (
      !confirm(
        "Permanently delete all local investigations, wallets, evidence, raw caches, and reports? Your API keys in settings.json will be preserved."
      )
    ) {
      return;
    }
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "wipe-data" }),
    });
    if (res.ok) {
      setNotice({ ok: true, text: "Local investigation records wiped." });
      await loadSettings();
    }
  };

  if (loading || !payload) {
    return (
      <div className="flex h-96 items-center justify-center text-xs text-[#6B7280]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#14C58E]" />
        Loading local settings...
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-3rem)] flex-col">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E222B] bg-[#0E1014] px-5 py-3">
        <div>
          <h1 className="text-[13px] font-semibold text-[#F4F5F7]">Settings</h1>
          <p className="text-[11px] text-[#6B7280]">
            Bring your own Helius, Solana RPC, and LLM keys. All records persist strictly to your
            local drive.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#1E222B] bg-[#0A0C0F] px-3 py-1.5 text-xs text-[#D1D5DB] hover:border-[#2B303C] hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={handleWipe}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5484D]/30 bg-[#1B0E11] px-3 py-1.5 text-xs text-[#F87171] hover:bg-[#271216]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Wipe data
          </button>
        </div>
      </div>

      {/* Local Storage Strip */}
      <div className="grid grid-cols-2 border-b border-[#1E222B] bg-[#0B0D10] sm:grid-cols-5">
        <div className="col-span-2 flex items-center gap-2.5 border-b border-[#1E222B] px-5 py-3 sm:col-span-1 sm:border-b-0">
          <HardDrive className="h-4 w-4 shrink-0 text-[#14C58E]" />
          <div className="min-w-0">
            <p className="text-[10px] text-[#6B7280]">Data Path</p>
            <p className="truncate font-mono-code text-[11px] text-[#F4F5F7]">./data</p>
          </div>
        </div>
        {[
          { label: "Total Local", value: fmtBytes(payload.storage.totalBytes) },
          { label: "SQLite DB", value: fmtBytes(payload.storage.dbBytes) },
          { label: "Raw Cache", value: fmtBytes(payload.storage.rawBytes) },
          { label: "Reports", value: fmtBytes(payload.storage.reportsBytes) },
        ].map((s) => (
          <div
            key={s.label}
            className="flex items-baseline justify-between border-l border-[#1E222B] px-4 py-3"
          >
            <span className="text-[11px] text-[#6B7280]">{s.label}</span>
            <span className="font-mono-code text-xs font-semibold text-[#F4F5F7]">
              {s.value}
            </span>
          </div>
        ))}
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 border-b border-[#1E222B] px-5 py-2.5 text-xs ${
            notice.ok
              ? "bg-[#0A1813] text-[#14C58E]"
              : "bg-[#1B0E11] text-[#F87171]"
          }`}
        >
          {notice.ok ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="mx-auto w-full max-w-5xl space-y-6 p-6">
        <form onSubmit={handleSave} className="space-y-6">
          {/* BYO API Keys */}
          <div className="rounded-[4px] border border-[#1E222B] bg-[#0E1014]">
            <div className="border-b border-[#1E222B] px-4 py-2.5">
              <h2 className="text-xs font-semibold text-[#F4F5F7]">
                API Credentials (Stored Locally in ./data/settings.json)
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[#9CA3AF]">
                  Helius API Key (Recommended)
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={form.heliusApiKey ?? ""}
                    onChange={(e) => setForm({ ...form, heliusApiKey: e.target.value })}
                    placeholder="Paste Helius API key..."
                    className="flex-1 rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-1.5 font-mono-code text-xs text-[#F4F5F7] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleTest("test-helius")}
                    disabled={testing !== null}
                    className="rounded-[4px] border border-[#1E222B] bg-[#15181E] px-3 py-1.5 text-xs text-[#D1D5DB] hover:text-white disabled:opacity-40"
                  >
                    {testing === "test-helius" ? "..." : "Test"}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#9CA3AF]">
                  Solana RPC URL (Verification & Balances)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={form.solanaRpcUrl ?? ""}
                    onChange={(e) => setForm({ ...form, solanaRpcUrl: e.target.value })}
                    placeholder="https://api.mainnet-beta.solana.com"
                    className="flex-1 rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-1.5 font-mono-code text-xs text-[#F4F5F7] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleTest("test-rpc")}
                    disabled={testing !== null}
                    className="rounded-[4px] border border-[#1E222B] bg-[#15181E] px-3 py-1.5 text-xs text-[#D1D5DB] hover:text-white disabled:opacity-40"
                  >
                    {testing === "test-rpc" ? "..." : "Test"}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#9CA3AF]">
                  OpenAI / Compatible LLM API Key (Optional)
                </label>
                <input
                  type="password"
                  value={form.llmApiKey ?? ""}
                  onChange={(e) => setForm({ ...form, llmApiKey: e.target.value })}
                  placeholder="sk-... (optional; deterministic local engine runs without it)"
                  className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-1.5 font-mono-code text-xs text-[#F4F5F7] placeholder-[#6B7280] focus:border-[#7C5CFF] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs text-[#9CA3AF]">LLM Base URL</label>
                  <input
                    type="text"
                    value={form.llmBaseUrl ?? ""}
                    onChange={(e) => setForm({ ...form, llmBaseUrl: e.target.value })}
                    className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-1.5 font-mono-code text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#9CA3AF]">Model</label>
                  <input
                    type="text"
                    value={form.llmModel ?? ""}
                    onChange={(e) => setForm({ ...form, llmModel: e.target.value })}
                    className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-1.5 font-mono-code text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Analyst & Privacy */}
          <div className="rounded-[4px] border border-[#1E222B] bg-[#0E1014]">
            <div className="border-b border-[#1E222B] px-4 py-2.5">
              <h2 className="text-xs font-semibold text-[#F4F5F7]">
                Analyst Defaults & Retention
              </h2>
            </div>
            <div className="space-y-4 p-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-[#9CA3AF]">Analyst name</label>
                  <input
                    type="text"
                    value={form.analystName ?? ""}
                    onChange={(e) => setForm({ ...form, analystName: e.target.value })}
                    className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-1.5 text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#9CA3AF]">Organization</label>
                  <input
                    type="text"
                    value={form.organization ?? ""}
                    onChange={(e) => setForm({ ...form, organization: e.target.value })}
                    className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-1.5 text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#9CA3AF]">Retention (days)</label>
                  <input
                    type="number"
                    min={7}
                    max={3650}
                    value={form.retentionDays ?? 365}
                    onChange={(e) => setForm({ ...form, retentionDays: Number(e.target.value) })}
                    className="w-full rounded-[4px] border border-[#1E222B] bg-[#08090B] px-3 py-1.5 font-mono-code text-xs text-[#F4F5F7] focus:border-[#7C5CFF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#1E222B] pt-4">
                <div className="flex flex-wrap gap-5 text-xs text-[#D1D5DB]">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(form.autoVerifyRpc)}
                      onChange={(e) => setForm({ ...form, autoVerifyRpc: e.target.checked })}
                      className="h-3.5 w-3.5 accent-[#14C58E]"
                    />
                    Auto-verify top transactions via Solana RPC
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(form.notifyOnPartial)}
                      onChange={(e) => setForm({ ...form, notifyOnPartial: e.target.checked })}
                      className="h-3.5 w-3.5 accent-[#14C58E]"
                    />
                    Flag partial retrievals prominently
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#14C58E] px-4 py-1.5 text-xs font-semibold text-[#061811] hover:bg-[#19D99E] disabled:opacity-40"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? "Saving..." : "Save settings"}
                </button>
              </div>
            </div>
          </div>
        </form>

        {/* API Usage Log */}
        <div className="rounded-[4px] border border-[#1E222B] bg-[#0E1014]">
          <div className="border-b border-[#1E222B] px-4 py-2.5">
            <h2 className="text-xs font-semibold text-[#F4F5F7]">API Request Log</h2>
          </div>
          {payload.apiUsage.length === 0 ? (
            <p className="p-5 text-xs text-[#6B7280]">No external API requests logged yet.</p>
          ) : (
            <div className="max-h-60 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1E222B] bg-[#0B0D10] text-[11px] text-[#6B7280]">
                  <tr>
                    <th className="px-4 py-2 font-medium">Provider</th>
                    <th className="px-4 py-2 font-medium">Endpoint</th>
                    <th className="px-4 py-2 font-medium">HTTP</th>
                    <th className="px-4 py-2 font-medium">Latency</th>
                    <th className="px-4 py-2 font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E222B] font-mono-code text-[11px]">
                  {payload.apiUsage.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-2 text-[#F4F5F7]">{u.provider}</td>
                      <td className="px-4 py-2 text-[#9CA3AF]">{u.endpoint}</td>
                      <td
                        className={`px-4 py-2 ${
                          u.statusCode >= 200 && u.statusCode < 300
                            ? "text-[#14C58E]"
                            : "text-[#E5484D]"
                        }`}
                      >
                        {u.statusCode}
                      </td>
                      <td className="px-4 py-2 text-[#9CA3AF]">{u.durationMs} ms</td>
                      <td className="px-4 py-2 text-[#6B7280]">
                        {new Date(u.createdAt).toLocaleTimeString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
