BEGIN;

CREATE TABLE public.ai_chat_turns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  prompt text NOT NULL CHECK (length(trim(prompt)) BETWEEN 1 AND 2500),
  reply text NOT NULL CHECK (length(trim(reply)) BETWEEN 1 AND 12000),
  source text NOT NULL CHECK (source IN ('gemini', 'workspace')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, request_id)
);

CREATE INDEX ai_chat_turns_history_idx ON public.ai_chat_turns(owner_id, created_at DESC, id DESC);
CREATE INDEX ai_chat_turns_gemini_history_idx ON public.ai_chat_turns(owner_id, created_at DESC, id DESC)
WHERE source = 'gemini';

ALTER TABLE public.ai_chat_turns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_chat_turns FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.ai_chat_turns TO service_role;

COMMIT;
