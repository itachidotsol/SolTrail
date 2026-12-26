import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const ROOT_DATA_DIR = path.join(process.cwd(), "data");
const RAW_DIR = path.join(ROOT_DATA_DIR, "raw");
const REPORTS_DIR = path.join(ROOT_DATA_DIR, "reports");
const DB_PATH = path.join(ROOT_DATA_DIR, "soltrail.db");

let dbInstance: DatabaseSync | null = null;

export function ensureDataDirectories(): {
  rootDir: string;
  rawDir: string;
  reportsDir: string;
  dbPath: string;
} {
  for (const dir of [ROOT_DATA_DIR, RAW_DIR, REPORTS_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  return {
    rootDir: ROOT_DATA_DIR,
    rawDir: RAW_DIR,
    reportsDir: REPORTS_DIR,
    dbPath: DB_PATH,
  };
}

export function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }

  ensureDataDirectories();
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");

  initSchema(db);
  dbInstance = db;
  return db;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS investigations (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'draft',
      network TEXT NOT NULL DEFAULT 'mainnet-beta',
      seed_input TEXT NOT NULL,
      seed_type TEXT NOT NULL DEFAULT 'wallet',
      is_pinned INTEGER NOT NULL DEFAULT 0,
      is_sample INTEGER NOT NULL DEFAULT 0,
      data_cutoff_at TEXT,
      incomplete_reason TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wallets (
      id TEXT PRIMARY KEY,
      address TEXT NOT NULL,
      network TEXT NOT NULL DEFAULT 'mainnet-beta',
      label TEXT,
      label_source TEXT,
      sol_balance_lamports TEXT NOT NULL DEFAULT '0',
      token_balances_json TEXT NOT NULL DEFAULT '[]',
      first_observed_at TEXT,
      last_observed_at TEXT,
      tx_count INTEGER NOT NULL DEFAULT 0,
      retrieved_at TEXT NOT NULL,
      UNIQUE(network, address)
    );

    CREATE TABLE IF NOT EXISTS investigation_wallets (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      wallet_id TEXT NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'counterparty',
      notes TEXT NOT NULL DEFAULT '',
      UNIQUE(investigation_id, wallet_id)
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      network TEXT NOT NULL DEFAULT 'mainnet-beta',
      signature TEXT NOT NULL,
      slot INTEGER NOT NULL DEFAULT 0,
      block_time TEXT,
      status TEXT NOT NULL DEFAULT 'success',
      fee_lamports TEXT NOT NULL DEFAULT '0',
      source_provider TEXT NOT NULL DEFAULT 'solana-rpc',
      verification_status TEXT NOT NULL DEFAULT 'unverified',
      retrieved_at TEXT NOT NULL,
      raw_file_path TEXT,
      UNIQUE(network, signature)
    );

    CREATE TABLE IF NOT EXISTS investigation_transactions (
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
      PRIMARY KEY (investigation_id, transaction_id)
    );

    CREATE TABLE IF NOT EXISTS transfers (
      id TEXT PRIMARY KEY,
      transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
      signature TEXT NOT NULL,
      source_address TEXT NOT NULL,
      destination_address TEXT NOT NULL,
      asset_mint TEXT NOT NULL,
      asset_symbol TEXT NOT NULL,
      amount_raw TEXT NOT NULL,
      decimals INTEGER,
      decimals_verified INTEGER NOT NULL DEFAULT 0,
      amount_display TEXT NOT NULL,
      transfer_type TEXT NOT NULL DEFAULT 'sol',
      instruction_index INTEGER NOT NULL DEFAULT 0,
      slot INTEGER NOT NULL DEFAULT 0,
      block_time TEXT
    );

    CREATE TABLE IF NOT EXISTS relationships (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      source_address TEXT NOT NULL,
      target_address TEXT NOT NULL,
      relationship_type TEXT NOT NULL,
      tx_count INTEGER NOT NULL DEFAULT 1,
      total_sol_lamports TEXT NOT NULL DEFAULT '0',
      assets_json TEXT NOT NULL DEFAULT '[]',
      evidence_signatures_json TEXT NOT NULL DEFAULT '[]',
      first_seen_at TEXT,
      last_seen_at TEXT,
      UNIQUE(investigation_id, source_address, target_address, relationship_type)
    );

    CREATE TABLE IF NOT EXISTS investigation_events (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      transaction_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,
      signature TEXT,
      event_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      occurred_at TEXT,
      details_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS evidence_items (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      transaction_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,
      signature TEXT,
      wallet_address TEXT,
      evidence_type TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      source_url TEXT,
      verification_status TEXT NOT NULL DEFAULT 'provider_parsed',
      collected_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      report_code TEXT NOT NULL UNIQUE,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      case_name TEXT NOT NULL DEFAULT '',
      client_name TEXT NOT NULL DEFAULT '',
      analyst_name TEXT NOT NULL DEFAULT '',
      matter_id TEXT NOT NULL DEFAULT '',
      template_type TEXT NOT NULL DEFAULT 'Investigative Memorandum',
      sections_json TEXT NOT NULL DEFAULT '[]',
      data_cutoff_at TEXT,
      share_token TEXT NOT NULL UNIQUE,
      is_revoked INTEGER NOT NULL DEFAULT 0,
      file_location TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_usage_logs (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      duration_ms INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_transfers_tx ON transfers(transaction_id);
    CREATE INDEX IF NOT EXISTS idx_transfers_src ON transfers(source_address);
    CREATE INDEX IF NOT EXISTS idx_transfers_dst ON transfers(destination_address);
    CREATE INDEX IF NOT EXISTS idx_relationships_inv ON relationships(investigation_id);
    CREATE INDEX IF NOT EXISTS idx_events_inv ON investigation_events(investigation_id);
    CREATE INDEX IF NOT EXISTS idx_evidence_inv ON evidence_items(investigation_id);
    CREATE INDEX IF NOT EXISTS idx_reports_inv ON reports(investigation_id);
  `);
}

export function newId(): string {
  return crypto.randomUUID();
}

export function saveRawProviderResponse(
  provider: string,
  key: string,
  payload: unknown
): string {
  const { rawDir } = ensureDataDirectories();
  const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  const fileName = `${provider}_${safeKey}_${Date.now()}.json`;
  const fullPath = path.join(rawDir, fileName);
  fs.writeFileSync(fullPath, JSON.stringify(payload, null, 2), "utf-8");
  return path.relative(process.cwd(), fullPath);
}

export function saveReportFile(reportCode: string, content: string, ext = "html"): string {
  const { reportsDir } = ensureDataDirectories();
  const safeCode = reportCode.replace(/[^a-zA-Z0-9_-]/g, "_");
  const fullPath = path.join(reportsDir, `${safeCode}.${ext}`);
  fs.writeFileSync(fullPath, content, "utf-8");
  return path.relative(process.cwd(), fullPath);
}

export function logApiUsage(
  provider: string,
  endpoint: string,
  statusCode: number,
  durationMs: number
): void {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO api_usage_logs (id, provider, endpoint, status_code, duration_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(newId(), provider, endpoint, statusCode, Math.round(durationMs), new Date().toISOString());
  } catch {
    // Non-fatal logging
  }
}

export function logAudit(
  entityType: string,
  entityId: string,
  action: string,
  details = ""
): void {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO audit_logs (id, entity_type, entity_id, action, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(newId(), entityType, entityId, action, details, new Date().toISOString());
  } catch {
    // Non-fatal logging
  }
}

export function getDirectorySizeBytes(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  let total = 0;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      total += getDirectorySizeBytes(full);
    } else {
      total += fs.statSync(full).size;
    }
  }
  return total;
}

export function wipeAllLocalData(): void {
  const db = getDb();
  db.exec(`
    DELETE FROM reports;
    DELETE FROM evidence_items;
    DELETE FROM investigation_events;
    DELETE FROM relationships;
    DELETE FROM transfers;
    DELETE FROM investigation_transactions;
    DELETE FROM transactions;
    DELETE FROM investigation_wallets;
    DELETE FROM wallets;
    DELETE FROM investigations;
    DELETE FROM api_usage_logs;
    DELETE FROM audit_logs;
  `);

  const { rawDir, reportsDir } = ensureDataDirectories();
  for (const dir of [rawDir, reportsDir]) {
    if (fs.existsSync(dir)) {
      for (const file of fs.readdirSync(dir)) {
        fs.rmSync(path.join(dir, file), { force: true, recursive: true });
      }
    }
  }
}
