import fs from "node:fs";
import path from "node:path";
import { ensureDataDirectories, getDirectorySizeBytes, getDb } from "./local-store";
import type { LocalSettings, ApiUsageLog } from "../types";

const SETTINGS_FILE = path.join(process.cwd(), "data", "settings.json");

export const DEFAULT_SETTINGS: LocalSettings = {
  analystName: "Lead Investigator",
  organization: "SolTrail Local Workspace",
  heliusApiKey: "",
  solanaRpcUrl: "https://api.mainnet-beta.solana.com",
  llmApiKey: "",
  llmBaseUrl: "https://api.openai.com/v1",
  llmModel: "gpt-4o-mini",
  defaultNetwork: "mainnet-beta",
  defaultTxLimit: 40,
  autoVerifyRpc: true,
  notificationsEnabled: true,
  notifyOnCompletion: true,
  notifyOnPartial: true,
  privacyMaskAddressesInExports: false,
  retentionDays: 365,
  dataDirectory: path.join(process.cwd(), "data"),
};

export function readSettings(): LocalSettings {
  ensureDataDirectories();
  if (!fs.existsSync(SETTINGS_FILE)) {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(DEFAULT_SETTINGS, null, 2), "utf-8");
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = fs.readFileSync(SETTINGS_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<LocalSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      dataDirectory: path.join(process.cwd(), "data"),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function writeSettings(patch: Partial<LocalSettings>): LocalSettings {
  const current = readSettings();
  const next: LocalSettings = {
    ...current,
    ...patch,
    dataDirectory: path.join(process.cwd(), "data"),
  };
  ensureDataDirectories();
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), "utf-8");
  return next;
}

export function maskSecret(value: string): string {
  if (!value) return "";
  if (value.length <= 8) return "••••••••";
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

export function getStorageStats(): {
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
} {
  const { rootDir, rawDir, reportsDir, dbPath } = ensureDataDirectories();
  const db = getDb();

  const count = (table: string) => {
    const row = db.prepare(`SELECT COUNT(*) as c FROM ${table}`).get() as { c: number };
    return Number(row?.c ?? 0);
  };

  return {
    dataDirectory: rootDir,
    totalBytes: getDirectorySizeBytes(rootDir),
    rawBytes: getDirectorySizeBytes(rawDir),
    reportsBytes: getDirectorySizeBytes(reportsDir),
    dbBytes: fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0,
    counts: {
      investigations: count("investigations"),
      wallets: count("wallets"),
      transactions: count("transactions"),
      evidence: count("evidence_items"),
      reports: count("reports"),
    },
  };
}

export function getRecentApiUsage(limit = 50): ApiUsageLog[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, provider, endpoint, status_code, duration_ms, created_at
       FROM api_usage_logs
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    id: string;
    provider: string;
    endpoint: string;
    status_code: number;
    duration_ms: number;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    provider: r.provider,
    endpoint: r.endpoint,
    statusCode: r.status_code,
    durationMs: r.duration_ms,
    createdAt: r.created_at,
  }));
}
