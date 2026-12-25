// Thin HTTP entry for the nasr-crm-api-test Worker (I22 live path, 2026-12-25).
//
// crm-chat-intel.js is a library module (pure analysers + DB functions taking
// an explicit `db` handle); historically a separate entry bound it to the
// Worker runtime. This entry restores that binding with a minimal, safe
// surface:
//   GET  /            -> service/version health (no data read, no CRM access)
//   POST /v1/ingest   -> token-guarded conversation ingest (fail-closed:
//                        refuses every request until the CRM_INTAKE_TOKEN
//                        Worker secret is set AND the header matches)
// No route reads CRM rows back; intake responses carry only ingest outcome
// fields already returned by upsertConversationAndAnalyze.

import {
  upsertConversationAndAnalyze,
  CURRENT_RULE_VERSION,
} from "./crm-chat-intel.js";

const MAX_BODY_BYTES = 5_000_000;

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function tokensMatch(provided, expected) {
  if (typeof provided !== "string" || typeof expected !== "string") return false;
  if (provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < provided.length; i++) {
    diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

const INGEST_FIELDS = [
  "conversationUid", "contactId", "opportunityId", "customerName",
  "sourceType", "sourceRef", "chatTitle", "rawText", "matchStatus",
  "matchMethod", "reviewReason", "forceAnalyze", "rawRetained",
  "rawRetainReason",
];

async function handleIngest(request, env) {
  const expectedToken = env.CRM_INTAKE_TOKEN;
  if (!expectedToken) {
    return jsonResponse({ ok: false, error: "ingest_not_configured" }, 503);
  }
  const provided = request.headers.get("x-intake-token");
  if (!tokensMatch(provided, expectedToken)) {
    return jsonResponse({ ok: false, error: "unauthorized" }, 401);
  }
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, error: "payload_too_large" }, 413);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "invalid_json" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse({ ok: false, error: "invalid_body" }, 400);
  }
  if (typeof body.rawText !== "string" || !body.rawText.trim()) {
    return jsonResponse({ ok: false, error: "rawText_required" }, 400);
  }
  if (body.rawText.length > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, error: "payload_too_large" }, 413);
  }
  const args = {};
  for (const field of INGEST_FIELDS) {
    if (body[field] !== undefined) args[field] = body[field];
  }
  const result = await upsertConversationAndAnalyze(env.DB, args);
  return jsonResponse({
    ok: true,
    conversation_uid: result.conversation_uid,
    created: result.created,
    updated: result.updated,
    messages_new: result.messages_new,
    alerts_created: result.alerts_created,
    raw_retained: result.raw_retained,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") {
      return jsonResponse({
        service: "nasr-crm-api-test",
        rule_version: CURRENT_RULE_VERSION,
        db_bound: Boolean(env.DB),
        ingest_configured: Boolean(env.CRM_INTAKE_TOKEN),
      });
    }
    if (request.method === "POST" && url.pathname === "/v1/ingest") {
      return handleIngest(request, env);
    }
    return jsonResponse({ ok: false, error: "not_found" }, 404);
  },
};
