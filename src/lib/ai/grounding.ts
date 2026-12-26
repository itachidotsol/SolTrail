import { readSettings } from "../db/settings";
import { logApiUsage } from "../db/local-store";
import {
  getInvestigationById,
  listEvidenceItems,
  listInvestigationRelationships,
  listInvestigationTransactions,
  listInvestigationTransfers,
  listInvestigationWallets,
} from "../db/repositories";
import { shortenAddress } from "../blockchain/solana-utils";
import type { AiGroundedResponse } from "../types";

const SYSTEM_PROMPT = `You are the SolTrail Evidence-Grounded Investigation Assistant.
You MUST obey these 7 non-negotiable rules:
1. Use ONLY information explicitly provided in the Investigation Context below.
2. Every factual transaction claim MUST reference an exact transaction signature from the context in square brackets, e.g. [5sampleTx...].
3. Clearly distinguish confirmed on-chain facts ("observed") from possible interpretations ("interpretation").
4. Explicitly admit when data is unavailable, partial, or unverified ("limitations").
5. NEVER claim that two wallets belong to the same person or entity without independent evidence in the context.
6. NEVER describe an ordinary transaction as suspicious, illicit, or fraudulent without citing concrete on-chain evidence.
7. NEVER fabricate wallet labels, token amounts, timestamps, or relationships.
8. USE SIMPLE SENTENCES SO USERS UNDERSTAND

Return ONLY valid JSON matching this exact schema:
{
  "observed": ["string with exact [signature] citations"],
  "interpretation": ["string explaining what the observed sequence could indicate, without asserting ownership or intent"],
  "limitations": ["string stating what the retrieved evidence cannot establish and any missing/partial data"]
}`;

/**
 * 7-Step FlowProof AI Pipeline (Page 15):
 * 1. User Question
 * 2. Investigation Context
 * 3. Retrieve Relevant Evidence
 * 4. Check Evidence References
 * 5. AI Explanation (BYO LLM or deterministic evidence-only fallback)
 * 6. Grounding and Claim Validation (strip/flag any fabricated signatures)
 * 7. Answer With Evidence Links
 */
export async function generateGroundedExplanation(
  investigationId: string,
  question: string
): Promise<AiGroundedResponse> {
  const investigation = getInvestigationById(investigationId);
  if (!investigation) {
    throw new Error("Investigation not found.");
  }

  const wallets = listInvestigationWallets(investigationId);
  const transactions = listInvestigationTransactions(investigationId);
  const transfers = listInvestigationTransfers(investigationId);
  const relationships = listInvestigationRelationships(investigationId);
  const evidence = listEvidenceItems({ investigationId });

  const validSignatures = new Set(transactions.map((t) => t.signature));

  // Build compact evidence context
  const contextPayload = {
    investigation: {
      title: investigation.title,
      network: investigation.network,
      seedInput: investigation.seedInput,
      status: investigation.status,
      isSample: investigation.isSample,
      dataCutoffAt: investigation.dataCutoffAt,
      incompleteReason: investigation.incompleteReason,
    },
    wallets: wallets.slice(0, 30).map((w) => ({
      address: w.address,
      role: w.role,
      label: w.label,
      labelSource: w.labelSource,
      txCount: w.txCount,
    })),
    transfers: transfers.slice(0, 60).map((tr) => ({
      signature: tr.signature,
      blockTime: tr.blockTime,
      source: tr.sourceAddress,
      destination: tr.destinationAddress,
      asset: tr.assetSymbol,
      amount: tr.amountDisplay,
      decimalsVerified: tr.decimalsVerified,
      txStatus: tr.txStatus,
      verificationStatus: tr.verificationStatus,
    })),
    relationships: relationships.slice(0, 30).map((r) => ({
      source: r.sourceAddress,
      target: r.targetAddress,
      type: r.relationshipType,
      txCount: r.txCount,
      assets: r.assets,
      signatures: r.evidenceSignatures.slice(0, 5),
    })),
    notes: evidence
      .filter((e) => e.evidenceType === "note")
      .map((n) => ({ title: n.title, content: n.content })),
  };

  const settings = readSettings();
  const llmKey = settings.llmApiKey?.trim();

  if (llmKey) {
    try {
      const baseUrl = (settings.llmBaseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
      const model = settings.llmModel || "gpt-4o-mini";
      const start = Date.now();

      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${llmKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            {
              role: "user",
              content: `Question: ${question}\n\nInvestigation Context (JSON):\n${JSON.stringify(contextPayload)}`,
            },
          ],
        }),
        signal: AbortSignal.timeout(25000),
      });

      logApiUsage("llm", "/chat/completions", response.status, Date.now() - start);

      if (response.ok) {
        const json = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = json.choices?.[0]?.message?.content;
        if (content) {
          const parsed = JSON.parse(content) as {
            observed?: string[];
            interpretation?: string[];
            limitations?: string[];
          };
          return validateGrounding(
            {
              observed: Array.isArray(parsed.observed) ? parsed.observed : [],
              interpretation: Array.isArray(parsed.interpretation)
                ? parsed.interpretation
                : [],
              limitations: Array.isArray(parsed.limitations) ? parsed.limitations : [],
            },
            validSignatures,
            `BYO LLM (${model})`
          );
        }
      }
    } catch {
      // Fall through to deterministic evidence-grounded summary
    }
  }

  // Deterministic Evidence-Grounded Summary (works offline with zero API keys!)
  const observed: string[] = [];
  const interpretation: string[] = [];
  const limitations: string[] = [];

  observed.push(
    `Retrieved ${transactions.length} transaction(s), ${transfers.length} normalized transfer(s), and ${wallets.length} involved wallet(s) on Solana ${investigation.network}.`
  );

  for (const tr of transfers.slice(0, 6)) {
    const statusNote = tr.txStatus === "failed" ? " (transaction failed)" : "";
    const decNote = tr.decimalsVerified ? "" : " [decimals unverified]";
    observed.push(
      `${shortenAddress(tr.sourceAddress)} transferred ${tr.amountDisplay} ${tr.assetSymbol} to ${shortenAddress(tr.destinationAddress)}${statusNote}${decNote} [${tr.signature}].`
    );
  }

  const repeated = relationships.filter((r) => r.relationshipType === "repeated_interaction");
  if (repeated.length > 0) {
    interpretation.push(
      `Repeated interactions were observed across ${repeated.length} wallet pair(s), indicating recurring on-chain transfers between those addresses.`
    );
  }

  if (wallets.length >= 3 && transfers.length >= 2) {
    interpretation.push(
      `Multi-hop transfer sequencing is visible across intermediate accounts; each hop is documented by separate transaction signatures in the timeline.`
    );
  } else {
    interpretation.push(
      `Direct transfer activity is present within the retrieved window. Expand counterparty nodes in the graph to inspect downstream hops.`
    );
  }

  limitations.push(
    "On-chain transfer evidence alone cannot establish whether separate wallets are controlled by the same individual or organization."
  );
  if (investigation.status === "partial" || investigation.incompleteReason) {
    limitations.push(
      `Partial dataset warning: ${investigation.incompleteReason ?? "Some historical records could not be retrieved."}`
    );
  }
  const unverifiedCount = transactions.filter(
    (t) => t.verificationStatus !== "verified_rpc"
  ).length;
  if (unverifiedCount > 0) {
    limitations.push(
      `${unverifiedCount} transaction(s) are currently provider-parsed and have not yet been independently cross-checked against Solana RPC.`
    );
  }
  if (!llmKey) {
    limitations.push(
      "Generated using SolTrail's local deterministic evidence summarizer (no LLM API key configured in Settings)."
    );
  }

  return validateGrounding(
    { observed, interpretation, limitations },
    validSignatures,
    "Local Deterministic Evidence Engine"
  );
}

/**
 * Step 6: Grounding & Claim Validation.
 * Scans every bracketed signature citation and verifies it exists in the investigation's retrieved transactions.
 */
function validateGrounding(
  draft: { observed: string[]; interpretation: string[]; limitations: string[] },
  validSignatures: Set<string>,
  providerUsed: string
): AiGroundedResponse {
  const cited = new Set<string>();
  const invalid = new Set<string>();

  const checkText = (text: string): string => {
    return text.replace(/\[([1-9A-HJ-NP-Za-km-z]{32,96})\]/g, (match, sig: string) => {
      if (validSignatures.has(sig)) {
        cited.add(sig);
        return match;
      }
      invalid.add(sig);
      return "[UNVERIFIED_CITATION_REMOVED]";
    });
  };

  const observed = draft.observed.map(checkText);
  const interpretation = draft.interpretation.map(checkText);
  const limitations = draft.limitations.map(checkText);

  if (invalid.size > 0) {
    limitations.push(
      `Grounding validator removed ${invalid.size} unverified signature reference(s) not present in this investigation's retrieved records.`
    );
  }

  return {
    observed,
    interpretation,
    limitations,
    citedSignatures: Array.from(cited),
    invalidCitationsStripped: Array.from(invalid),
    providerUsed,
    generatedAt: new Date().toISOString(),
  };
}
