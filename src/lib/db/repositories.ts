import { getDb, newId, logAudit } from "./local-store";
import type {
  EvidenceItemRecord,
  EvidenceType,
  InvestigationEventRecord,
  InvestigationRecord,
  InvestigationStatus,
  RelationshipRecord,
  ReportRecord,
  ReportSectionConfig,
  SolanaNetwork,
  TokenBalance,
  TransactionRecord,
  TransferRecord,
  VerificationStatus,
  WalletRecord,
  WalletRole,
} from "../types";

// ─── Investigations ───────────────────────────────────────────────────────────

export function listInvestigations(search?: string, status?: string): InvestigationRecord[] {
  const db = getDb();
  let sql = `
    SELECT i.*,
      (SELECT COUNT(*) FROM investigation_wallets iw WHERE iw.investigation_id = i.id) as wallet_count,
      (SELECT COUNT(*) FROM investigation_transactions it WHERE it.investigation_id = i.id) as tx_count,
      (SELECT COUNT(*) FROM transfers tr
         JOIN investigation_transactions it2 ON it2.transaction_id = tr.transaction_id
         WHERE it2.investigation_id = i.id) as transfer_count,
      (SELECT COUNT(*) FROM evidence_items ev WHERE ev.investigation_id = i.id) as evidence_count,
      (SELECT COUNT(*) FROM reports rp WHERE rp.investigation_id = i.id) as report_count
    FROM investigations i
    WHERE 1=1
  `;
  const params: Array<string | number> = [];

  if (search && search.trim()) {
    sql += ` AND (i.title LIKE ? OR i.seed_input LIKE ? OR i.notes LIKE ?)`;
    const like = `%${search.trim()}%`;
    params.push(like, like, like);
  }
  if (status && status !== "all") {
    sql += ` AND i.status = ?`;
    params.push(status);
  }
  sql += ` ORDER BY i.is_pinned DESC, i.updated_at DESC`;

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map(mapInvestigationRow);
}

export function getInvestigationById(id: string): InvestigationRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT i.*,
        (SELECT COUNT(*) FROM investigation_wallets iw WHERE iw.investigation_id = i.id) as wallet_count,
        (SELECT COUNT(*) FROM investigation_transactions it WHERE it.investigation_id = i.id) as tx_count,
        (SELECT COUNT(*) FROM transfers tr
           JOIN investigation_transactions it2 ON it2.transaction_id = tr.transaction_id
           WHERE it2.investigation_id = i.id) as transfer_count,
        (SELECT COUNT(*) FROM evidence_items ev WHERE ev.investigation_id = i.id) as evidence_count,
        (SELECT COUNT(*) FROM reports rp WHERE rp.investigation_id = i.id) as report_count
      FROM investigations i
      WHERE i.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;

  return row ? mapInvestigationRow(row) : null;
}

export function createInvestigationRecord(input: {
  title: string;
  notes?: string;
  network: SolanaNetwork;
  seedInput: string;
  seedType: "wallet" | "signature";
  status?: InvestigationStatus;
  isSample?: boolean;
}): InvestigationRecord {
  const db = getDb();
  const id = newId();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO investigations
      (id, title, notes, status, network, seed_input, seed_type, is_pinned, is_sample, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
  ).run(
    id,
    input.title,
    input.notes ?? "",
    input.status ?? "running",
    input.network,
    input.seedInput,
    input.seedType,
    input.isSample ? 1 : 0,
    now,
    now
  );
  logAudit("investigation", id, "created", `Seed: ${input.seedInput} (${input.network})`);
  return getInvestigationById(id)!;
}

export function updateInvestigationRecord(
  id: string,
  patch: Partial<{
    title: string;
    notes: string;
    status: InvestigationStatus;
    isPinned: boolean;
    dataCutoffAt: string | null;
    incompleteReason: string | null;
  }>
): InvestigationRecord | null {
  const db = getDb();
  const fields: string[] = [];
  const values: Array<string | number | null> = [];

  if (patch.title !== undefined) {
    fields.push("title = ?");
    values.push(patch.title);
  }
  if (patch.notes !== undefined) {
    fields.push("notes = ?");
    values.push(patch.notes);
  }
  if (patch.status !== undefined) {
    fields.push("status = ?");
    values.push(patch.status);
  }
  if (patch.isPinned !== undefined) {
    fields.push("is_pinned = ?");
    values.push(patch.isPinned ? 1 : 0);
  }
  if (patch.dataCutoffAt !== undefined) {
    fields.push("data_cutoff_at = ?");
    values.push(patch.dataCutoffAt);
  }
  if (patch.incompleteReason !== undefined) {
    fields.push("incomplete_reason = ?");
    values.push(patch.incompleteReason);
  }

  fields.push("updated_at = ?");
  values.push(new Date().toISOString());
  values.push(id);

  db.prepare(`UPDATE investigations SET ${fields.join(", ")} WHERE id = ?`).run(...values);
  return getInvestigationById(id);
}

export function deleteInvestigationRecord(id: string): void {
  const db = getDb();
  db.prepare(`DELETE FROM investigations WHERE id = ?`).run(id);
  logAudit("investigation", id, "deleted");
}

function mapInvestigationRow(r: Record<string, unknown>): InvestigationRecord {
  return {
    id: String(r.id),
    title: String(r.title),
    notes: String(r.notes ?? ""),
    status: String(r.status) as InvestigationStatus,
    network: String(r.network) as SolanaNetwork,
    seedInput: String(r.seed_input),
    seedType: String(r.seed_type) as "wallet" | "signature",
    isPinned: Boolean(r.is_pinned),
    isSample: Boolean(r.is_sample),
    dataCutoffAt: r.data_cutoff_at ? String(r.data_cutoff_at) : null,
    incompleteReason: r.incomplete_reason ? String(r.incomplete_reason) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    walletCount: Number(r.wallet_count ?? 0),
    txCount: Number(r.tx_count ?? 0),
    transferCount: Number(r.transfer_count ?? 0),
    evidenceCount: Number(r.evidence_count ?? 0),
    reportCount: Number(r.report_count ?? 0),
  };
}

// ─── Wallets ──────────────────────────────────────────────────────────────────

export function upsertWallet(input: {
  address: string;
  network: SolanaNetwork;
  label?: string | null;
  labelSource?: string | null;
  solBalanceLamports?: string;
  tokenBalances?: TokenBalance[];
  firstObservedAt?: string | null;
  lastObservedAt?: string | null;
  txCount?: number;
}): WalletRecord {
  const db = getDb();
  const now = new Date().toISOString();

  const existing = db
    .prepare(`SELECT * FROM wallets WHERE network = ? AND address = ?`)
    .get(input.network, input.address) as Record<string, unknown> | undefined;

  if (existing) {
    const firstObs =
      input.firstObservedAt && existing.first_observed_at
        ? input.firstObservedAt < String(existing.first_observed_at)
          ? input.firstObservedAt
          : String(existing.first_observed_at)
        : input.firstObservedAt ?? (existing.first_observed_at ? String(existing.first_observed_at) : null);

    const lastObs =
      input.lastObservedAt && existing.last_observed_at
        ? input.lastObservedAt > String(existing.last_observed_at)
          ? input.lastObservedAt
          : String(existing.last_observed_at)
        : input.lastObservedAt ?? (existing.last_observed_at ? String(existing.last_observed_at) : null);

    db.prepare(
      `UPDATE wallets SET
        label = COALESCE(?, label),
        label_source = COALESCE(?, label_source),
        sol_balance_lamports = COALESCE(?, sol_balance_lamports),
        token_balances_json = COALESCE(?, token_balances_json),
        first_observed_at = ?,
        last_observed_at = ?,
        tx_count = MAX(tx_count, ?),
        retrieved_at = ?
       WHERE id = ?`
    ).run(
      input.label ?? null,
      input.labelSource ?? null,
      input.solBalanceLamports ?? null,
      input.tokenBalances ? JSON.stringify(input.tokenBalances) : null,
      firstObs,
      lastObs,
      input.txCount ?? 0,
      now,
      String(existing.id)
    );
    return getWalletByAddress(input.address, input.network)!;
  }

  const id = newId();
  db.prepare(
    `INSERT INTO wallets
      (id, address, network, label, label_source, sol_balance_lamports, token_balances_json, first_observed_at, last_observed_at, tx_count, retrieved_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.address,
    input.network,
    input.label ?? null,
    input.labelSource ?? null,
    input.solBalanceLamports ?? "0",
    JSON.stringify(input.tokenBalances ?? []),
    input.firstObservedAt ?? null,
    input.lastObservedAt ?? null,
    input.txCount ?? 0,
    now
  );

  return getWalletByAddress(input.address, input.network)!;
}

export function linkWalletToInvestigation(
  investigationId: string,
  walletId: string,
  role: WalletRole,
  notes = ""
): void {
  const db = getDb();
  const existing = db
    .prepare(
      `SELECT id, role FROM investigation_wallets WHERE investigation_id = ? AND wallet_id = ?`
    )
    .get(investigationId, walletId) as { id: string; role: string } | undefined;

  if (existing) {
    // Keep 'seed' role if already seed
    const nextRole = existing.role === "seed" ? "seed" : role;
    db.prepare(`UPDATE investigation_wallets SET role = ? WHERE id = ?`).run(
      nextRole,
      existing.id
    );
    return;
  }

  db.prepare(
    `INSERT INTO investigation_wallets (id, investigation_id, wallet_id, role, notes)
     VALUES (?, ?, ?, ?, ?)`
  ).run(newId(), investigationId, walletId, role, notes);
}

export function getWalletByAddress(
  address: string,
  network?: SolanaNetwork
): WalletRecord | null {
  const db = getDb();
  const row = network
    ? (db
        .prepare(`SELECT * FROM wallets WHERE address = ? AND network = ?`)
        .get(address, network) as Record<string, unknown> | undefined)
    : (db
        .prepare(`SELECT * FROM wallets WHERE address = ? ORDER BY retrieved_at DESC LIMIT 1`)
        .get(address) as Record<string, unknown> | undefined);

  return row ? mapWalletRow(row) : null;
}

export function listAllWallets(limit = 100): WalletRecord[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM wallets ORDER BY retrieved_at DESC LIMIT ?`)
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map(mapWalletRow);
}

export function listInvestigationWallets(investigationId: string): WalletRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT w.*, iw.role, iw.notes as inv_notes
       FROM wallets w
       JOIN investigation_wallets iw ON iw.wallet_id = w.id
       WHERE iw.investigation_id = ?
       ORDER BY CASE iw.role WHEN 'seed' THEN 0 WHEN 'intermediary' THEN 1 WHEN 'counterparty' THEN 2 ELSE 3 END, w.tx_count DESC`
    )
    .all(investigationId) as Array<Record<string, unknown>>;
  return rows.map(mapWalletRow);
}

function mapWalletRow(r: Record<string, unknown>): WalletRecord {
  let tokenBalances: TokenBalance[] = [];
  try {
    tokenBalances = JSON.parse(String(r.token_balances_json ?? "[]"));
  } catch {
    tokenBalances = [];
  }
  return {
    id: String(r.id),
    address: String(r.address),
    network: String(r.network) as SolanaNetwork,
    label: r.label ? String(r.label) : null,
    labelSource: r.label_source ? String(r.label_source) : null,
    solBalanceLamports: String(r.sol_balance_lamports ?? "0"),
    tokenBalances,
    firstObservedAt: r.first_observed_at ? String(r.first_observed_at) : null,
    lastObservedAt: r.last_observed_at ? String(r.last_observed_at) : null,
    txCount: Number(r.tx_count ?? 0),
    retrievedAt: String(r.retrieved_at),
    role: r.role ? (String(r.role) as WalletRole) : undefined,
    notes: r.inv_notes ? String(r.inv_notes) : undefined,
  };
}

// ─── Transactions & Transfers ─────────────────────────────────────────────────

export function listInvestigationTransactions(investigationId: string): TransactionRecord[] {
  const db = getDb();
  const txRows = db
    .prepare(
      `SELECT t.*
       FROM transactions t
       JOIN investigation_transactions it ON it.transaction_id = t.id
       WHERE it.investigation_id = ?
       ORDER BY t.block_time DESC, t.slot DESC`
    )
    .all(investigationId) as Array<Record<string, unknown>>;

  const transferRows = db
    .prepare(
      `SELECT tr.*
       FROM transfers tr
       JOIN investigation_transactions it ON it.transaction_id = tr.transaction_id
       WHERE it.investigation_id = ?
       ORDER BY tr.block_time DESC, tr.instruction_index ASC`
    )
    .all(investigationId) as Array<Record<string, unknown>>;

  const byTx = new Map<string, TransferRecord[]>();
  for (const r of transferRows) {
    const tr = mapTransferRow(r);
    const list = byTx.get(tr.transactionId) ?? [];
    list.push(tr);
    byTx.set(tr.transactionId, list);
  }

  return txRows.map((r) => ({
    id: String(r.id),
    network: String(r.network) as SolanaNetwork,
    signature: String(r.signature),
    slot: Number(r.slot ?? 0),
    blockTime: r.block_time ? String(r.block_time) : null,
    status: String(r.status) as "success" | "failed",
    feeLamports: String(r.fee_lamports ?? "0"),
    sourceProvider: String(r.source_provider),
    verificationStatus: String(r.verification_status) as VerificationStatus,
    retrievedAt: String(r.retrieved_at),
    rawFilePath: r.raw_file_path ? String(r.raw_file_path) : null,
    transfers: byTx.get(String(r.id)) ?? [],
  }));
}

export function listInvestigationTransfers(investigationId: string): TransferRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT tr.*, t.status as tx_status, t.verification_status
       FROM transfers tr
       JOIN transactions t ON t.id = tr.transaction_id
       JOIN investigation_transactions it ON it.transaction_id = tr.transaction_id
       WHERE it.investigation_id = ?
       ORDER BY tr.block_time DESC, tr.slot DESC, tr.instruction_index ASC`
    )
    .all(investigationId) as Array<Record<string, unknown>>;
  return rows.map(mapTransferRow);
}

export function listWalletTransfers(address: string, limit = 200): TransferRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT tr.*, t.status as tx_status, t.verification_status
       FROM transfers tr
       JOIN transactions t ON t.id = tr.transaction_id
       WHERE tr.source_address = ? OR tr.destination_address = ?
       ORDER BY tr.block_time DESC, tr.slot DESC
       LIMIT ?`
    )
    .all(address, address, limit) as Array<Record<string, unknown>>;
  return rows.map(mapTransferRow);
}

export function listAllRecentTransfers(limit = 150): TransferRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT tr.*, t.status as tx_status, t.verification_status
       FROM transfers tr
       JOIN transactions t ON t.id = tr.transaction_id
       ORDER BY tr.block_time DESC, tr.slot DESC
       LIMIT ?`
    )
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map(mapTransferRow);
}

function mapTransferRow(r: Record<string, unknown>): TransferRecord {
  return {
    id: String(r.id),
    transactionId: String(r.transaction_id),
    signature: String(r.signature),
    sourceAddress: String(r.source_address),
    destinationAddress: String(r.destination_address),
    assetMint: String(r.asset_mint),
    assetSymbol: String(r.asset_symbol),
    amountRaw: String(r.amount_raw),
    decimals: r.decimals !== null && r.decimals !== undefined ? Number(r.decimals) : null,
    decimalsVerified: Boolean(r.decimals_verified),
    amountDisplay: String(r.amount_display),
    transferType: String(r.transfer_type) as "sol" | "spl" | "program",
    instructionIndex: Number(r.instruction_index ?? 0),
    slot: Number(r.slot ?? 0),
    blockTime: r.block_time ? String(r.block_time) : null,
    txStatus: r.tx_status ? (String(r.tx_status) as "success" | "failed") : undefined,
    verificationStatus: r.verification_status
      ? (String(r.verification_status) as VerificationStatus)
      : undefined,
  };
}

// ─── Relationships & Events ───────────────────────────────────────────────────

export function listInvestigationRelationships(investigationId: string): RelationshipRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM relationships WHERE investigation_id = ? ORDER BY tx_count DESC`
    )
    .all(investigationId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    investigationId: String(r.investigation_id),
    sourceAddress: String(r.source_address),
    targetAddress: String(r.target_address),
    relationshipType: String(r.relationship_type) as RelationshipRecord["relationshipType"],
    txCount: Number(r.tx_count ?? 1),
    totalSolLamports: String(r.total_sol_lamports ?? "0"),
    assets: safeJsonParse<string[]>(String(r.assets_json ?? "[]"), []),
    evidenceSignatures: safeJsonParse<string[]>(
      String(r.evidence_signatures_json ?? "[]"),
      []
    ),
    firstSeenAt: r.first_seen_at ? String(r.first_seen_at) : null,
    lastSeenAt: r.last_seen_at ? String(r.last_seen_at) : null,
  }));
}

export function listInvestigationEvents(investigationId: string): InvestigationEventRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM investigation_events WHERE investigation_id = ? ORDER BY occurred_at DESC`
    )
    .all(investigationId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    investigationId: String(r.investigation_id),
    transactionId: r.transaction_id ? String(r.transaction_id) : null,
    signature: r.signature ? String(r.signature) : null,
    eventType: String(r.event_type),
    summary: String(r.summary),
    occurredAt: r.occurred_at ? String(r.occurred_at) : null,
    details: safeJsonParse<Record<string, unknown>>(String(r.details_json ?? "{}"), {}),
  }));
}

// ─── Evidence Library ─────────────────────────────────────────────────────────

export function listEvidenceItems(filters?: {
  investigationId?: string;
  evidenceType?: string;
  search?: string;
}): EvidenceItemRecord[] {
  const db = getDb();
  let sql = `SELECT * FROM evidence_items WHERE 1=1`;
  const params: Array<string> = [];

  if (filters?.investigationId) {
    sql += ` AND investigation_id = ?`;
    params.push(filters.investigationId);
  }
  if (filters?.evidenceType && filters.evidenceType !== "all") {
    sql += ` AND evidence_type = ?`;
    params.push(filters.evidenceType);
  }
  if (filters?.search && filters.search.trim()) {
    sql += ` AND (title LIKE ? OR content LIKE ? OR signature LIKE ? OR wallet_address LIKE ?)`;
    const like = `%${filters.search.trim()}%`;
    params.push(like, like, like, like);
  }
  sql += ` ORDER BY collected_at DESC LIMIT 300`;

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map(mapEvidenceRow);
}

export function createEvidenceItem(input: {
  investigationId: string;
  transactionId?: string | null;
  signature?: string | null;
  walletAddress?: string | null;
  evidenceType: EvidenceType;
  title: string;
  content: string;
  sourceUrl?: string | null;
  verificationStatus?: VerificationStatus;
}): EvidenceItemRecord {
  const db = getDb();
  const id = newId();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO evidence_items
      (id, investigation_id, transaction_id, signature, wallet_address, evidence_type, title, content, source_url, verification_status, collected_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.investigationId,
    input.transactionId ?? null,
    input.signature ?? null,
    input.walletAddress ?? null,
    input.evidenceType,
    input.title,
    input.content,
    input.sourceUrl ?? null,
    input.verificationStatus ?? "provider_parsed",
    now
  );
  logAudit("evidence", id, "created", input.title);
  const row = db.prepare(`SELECT * FROM evidence_items WHERE id = ?`).get(id) as Record<
    string,
    unknown
  >;
  return mapEvidenceRow(row);
}

export function deleteEvidenceItem(id: string): void {
  const db = getDb();
  db.prepare(`DELETE FROM evidence_items WHERE id = ?`).run(id);
  logAudit("evidence", id, "deleted");
}

function mapEvidenceRow(r: Record<string, unknown>): EvidenceItemRecord {
  return {
    id: String(r.id),
    investigationId: String(r.investigation_id),
    transactionId: r.transaction_id ? String(r.transaction_id) : null,
    signature: r.signature ? String(r.signature) : null,
    walletAddress: r.wallet_address ? String(r.wallet_address) : null,
    evidenceType: String(r.evidence_type) as EvidenceType,
    title: String(r.title),
    content: String(r.content ?? ""),
    sourceUrl: r.source_url ? String(r.source_url) : null,
    verificationStatus: String(r.verification_status) as VerificationStatus,
    collectedAt: String(r.collected_at),
  };
}

// ─── Reports ──────────────────────────────────────────────────────────────────

export function listReports(investigationId?: string): ReportRecord[] {
  const db = getDb();
  const rows = investigationId
    ? (db
        .prepare(`SELECT * FROM reports WHERE investigation_id = ? ORDER BY updated_at DESC`)
        .all(investigationId) as Array<Record<string, unknown>>)
    : (db
        .prepare(`SELECT * FROM reports ORDER BY updated_at DESC`)
        .all() as Array<Record<string, unknown>>);
  return rows.map(mapReportRow);
}

export function getReportById(id: string): ReportRecord | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM reports WHERE id = ? OR report_code = ? OR share_token = ?`)
    .get(id, id, id) as Record<string, unknown> | undefined;
  return row ? mapReportRow(row) : null;
}

export function createReportRecord(input: {
  investigationId: string;
  title: string;
  caseName: string;
  clientName: string;
  analystName: string;
  matterId: string;
  templateType: string;
  sections: ReportSectionConfig[];
  dataCutoffAt: string | null;
  fileLocation?: string | null;
}): ReportRecord {
  const db = getDb();
  const id = newId();
  const now = new Date().toISOString();
  const reportCode = `ST-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const shareToken = newId().replace(/-/g, "").slice(0, 16);

  db.prepare(
    `INSERT INTO reports
      (id, report_code, investigation_id, title, case_name, client_name, analyst_name, matter_id, template_type, sections_json, data_cutoff_at, share_token, is_revoked, file_location, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
  ).run(
    id,
    reportCode,
    input.investigationId,
    input.title,
    input.caseName,
    input.clientName,
    input.analystName,
    input.matterId,
    input.templateType,
    JSON.stringify(input.sections),
    input.dataCutoffAt,
    shareToken,
    input.fileLocation ?? null,
    now,
    now
  );

  logAudit("report", id, "created", `Code: ${reportCode}`);
  return getReportById(id)!;
}

export function updateReportRecord(
  id: string,
  patch: Partial<{
    title: string;
    caseName: string;
    clientName: string;
    analystName: string;
    matterId: string;
    templateType: string;
    sections: ReportSectionConfig[];
    isRevoked: boolean;
    fileLocation: string | null;
  }>
): ReportRecord | null {
  const db = getDb();
  const fields: string[] = [];
  const values: Array<string | number | null> = [];

  if (patch.title !== undefined) {
    fields.push("title = ?");
    values.push(patch.title);
  }
  if (patch.caseName !== undefined) {
    fields.push("case_name = ?");
    values.push(patch.caseName);
  }
  if (patch.clientName !== undefined) {
    fields.push("client_name = ?");
    values.push(patch.clientName);
  }
  if (patch.analystName !== undefined) {
    fields.push("analyst_name = ?");
    values.push(patch.analystName);
  }
  if (patch.matterId !== undefined) {
    fields.push("matter_id = ?");
    values.push(patch.matterId);
  }
  if (patch.templateType !== undefined) {
    fields.push("template_type = ?");
    values.push(patch.templateType);
  }
  if (patch.sections !== undefined) {
    fields.push("sections_json = ?");
    values.push(JSON.stringify(patch.sections));
  }
  if (patch.isRevoked !== undefined) {
    fields.push("is_revoked = ?");
    values.push(patch.isRevoked ? 1 : 0);
  }
  if (patch.fileLocation !== undefined) {
    fields.push("file_location = ?");
    values.push(patch.fileLocation);
  }

  fields.push("updated_at = ?");
  values.push(new Date().toISOString());
  values.push(id);

  db.prepare(`UPDATE reports SET ${fields.join(", ")} WHERE id = ?`).run(...values);
  logAudit("report", id, "updated");
  return getReportById(id);
}

export function deleteReportRecord(id: string): void {
  const db = getDb();
  db.prepare(`DELETE FROM reports WHERE id = ?`).run(id);
  logAudit("report", id, "deleted");
}

function mapReportRow(r: Record<string, unknown>): ReportRecord {
  return {
    id: String(r.id),
    reportCode: String(r.report_code),
    investigationId: String(r.investigation_id),
    title: String(r.title),
    caseName: String(r.case_name ?? ""),
    clientName: String(r.client_name ?? ""),
    analystName: String(r.analyst_name ?? ""),
    matterId: String(r.matter_id ?? ""),
    templateType: String(r.template_type ?? "Investigative Memorandum"),
    sections: safeJsonParse<ReportSectionConfig[]>(String(r.sections_json ?? "[]"), []),
    dataCutoffAt: r.data_cutoff_at ? String(r.data_cutoff_at) : null,
    shareToken: String(r.share_token),
    isRevoked: Boolean(r.is_revoked),
    fileLocation: r.file_location ? String(r.file_location) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
