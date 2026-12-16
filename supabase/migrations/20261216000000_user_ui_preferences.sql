-- Per-account interface preferences (first one: interface size).
--
-- A separate table rather than a profiles column: profiles has no UPDATE policy (every
-- write goes through a SECURITY DEFINER RPC) and fetchMembers selects its columns
-- explicitly, so a new profiles column would need an RPC change and would be shipped to
-- every member. A preference only its owner reads fits better in its own row.
--
-- The client tolerates this table being absent (it keeps the device-local value), so the
-- migration and the client can ship in either order.

CREATE TABLE IF NOT EXISTS public.user_ui_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  ui_scale smallint NOT NULL DEFAULT 100 CHECK (ui_scale IN (100, 110, 125, 140)),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_ui_preferences ENABLE ROW LEVEL SECURITY;

-- Everyone, including related-only collaborators, manages only their own row.
CREATE POLICY user_ui_preferences_own ON public.user_ui_preferences
  FOR ALL TO authenticated
  USING (user_id = public.current_profile_id())
  WITH CHECK (user_id = public.current_profile_id());

REVOKE ALL ON public.user_ui_preferences FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_ui_preferences TO authenticated;
