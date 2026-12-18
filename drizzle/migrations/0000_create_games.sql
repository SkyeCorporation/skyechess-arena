CREATE TABLE public.games (
  code text PRIMARY KEY,
  data jsonb NOT NULL,
  status text NOT NULL DEFAULT 'waiting',
  version integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.games TO service_role;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;