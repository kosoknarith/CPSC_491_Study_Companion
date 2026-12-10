-- SCRUM-256: Generated summary security hardening
-- GAP-256-05: Remove excessive database privileges.

BEGIN;

ALTER TABLE public.generated_summaries
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.generated_summaries
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT
ON TABLE public.generated_summaries
TO authenticated;

COMMIT;