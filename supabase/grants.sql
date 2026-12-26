-- Table access for signed-in users. Newer Supabase projects don't grant this automatically
-- for tables created in SQL; without it every query fails with "permission denied for table".
-- Row Level Security policies still decide WHICH rows each user can touch. Safe to re-run.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles, public.tasks, public.friends, public.streak_data, public.accountability_pairs,
  public.squads, public.squad_members, public.squad_posts, public.squad_reactions
to authenticated;
