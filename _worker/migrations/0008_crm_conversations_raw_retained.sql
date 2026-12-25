-- 0008_crm_conversations_raw_retained.sql
-- I22 live-path migration (D-03): explicit raw_retained flag on crm_conversations.
--
-- Rationale: D-03/D-09 policy requires raw chat text to be retained only with
-- an explicit flag + written reason. Historically the flag was encoded only
-- as a `[raw_retained=true] <reason>` prefix inside review_reason
-- (crm-chat-intel.js), with no dedicated column in D1 (ISSUES I5).
-- This migration adds the column and backfills it deterministically from
-- that encoding. It is additive and reversible: the UPDATE recomputes purely
-- from review_reason, so re-running the backfill is idempotent.
--
-- Target (hard-scoped by the executing workflow, which refuses any other
-- database): nasr-crm-test-db-v2 (760079c6-85f9-4a30-aa19-9a66f95d421a).
-- NEVER run against nasr-market-db.
--
-- Execution guard (crm-d1-migrate-0008.yml) aborts before applying if the
-- column already exists, if review_reason is missing, or if the target
-- database confirmation does not match. The two statements below are the
-- single source of truth executed by that workflow.

ALTER TABLE crm_conversations
  ADD COLUMN raw_retained INTEGER NOT NULL DEFAULT 0;

UPDATE crm_conversations
SET raw_retained = CASE
  WHEN review_reason LIKE '[raw_retained=true]%' THEN 1
  ELSE 0
END;
