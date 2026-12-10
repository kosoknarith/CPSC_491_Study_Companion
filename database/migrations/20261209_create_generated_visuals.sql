-- SCRUM-249: AI Visual Generation Persistence

BEGIN;

CREATE TABLE IF NOT EXISTS public.generated_visuals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES auth.users(id)
        ON DELETE CASCADE,

    prompt TEXT NOT NULL,
    visual_data JSONB NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT generated_visuals_prompt_length
        CHECK (
            length(trim(prompt)) BETWEEN 1 AND 2000
        ),

    CONSTRAINT generated_visuals_valid_object
        CHECK (
            jsonb_typeof(visual_data) = 'object'
        )
);

CREATE INDEX IF NOT EXISTS
    generated_visuals_user_created_idx
ON public.generated_visuals (
    user_id,
    created_at DESC
);

ALTER TABLE public.generated_visuals
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.generated_visuals
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT
ON TABLE public.generated_visuals
TO authenticated;

DROP POLICY IF EXISTS
    "Users can read own visuals"
ON public.generated_visuals;

CREATE POLICY "Users can read own visuals"
ON public.generated_visuals
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS
    "Users can insert own visuals"
ON public.generated_visuals;

CREATE POLICY "Users can insert own visuals"
ON public.generated_visuals
FOR INSERT
TO authenticated
WITH CHECK ((SELECT auth.uid()) = user_id);

COMMIT;