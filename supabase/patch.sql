-- Run this in Supabase SQL Editor if you already have the base schema
-- and are seeing RPC / column errors in the app logs.

-- Pro subscription columns
alter table public.profiles add column if not exists is_pro boolean default false;
alter table public.profiles add column if not exists pro_expires_at timestamptz;
alter table public.profiles add column if not exists calendar_sync_enabled boolean default false;

-- Friends RPC (if missing)
create or replace function public.get_friends()
returns table (
  id uuid,
  username text,
  photo_url text,
  current_streak integer,
  best_streak integer
)
language sql
security definer
set search_path = public
as $$
  select p.id, p.username, p.photo_url, p.current_streak, p.best_streak
  from public.friends f
  join public.profiles p on p.id = f.friend_id
  where f.user_id = auth.uid()
  order by p.current_streak desc;
$$;

grant execute on function public.get_friends() to authenticated;

-- Accountability (full block — skip if table already exists)
create table if not exists public.accountability_pairs (
  id uuid primary key default uuid_generate_v4(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  partner_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active', 'declined')),
  created_at timestamptz default now(),
  unique (task_id, partner_id),
  check (owner_id != partner_id)
);

alter table public.accountability_pairs enable row level security;

-- Policies (safe to re-run with drop if exists pattern omitted for brevity;
-- run full schema.sql if policies conflict)

create or replace function public.get_accountability_pairs()
returns table (
  id uuid,
  task_id uuid,
  task_name text,
  owner_id uuid,
  partner_id uuid,
  status text,
  partner_username text,
  partner_photo_url text,
  partner_completed_today boolean,
  owner_completed_today boolean,
  is_owner boolean
)
language sql
security definer
set search_path = public
as $$
  with today as (select to_char(now() at time zone 'utc', 'YYYY-MM-DD') as d)
  select
    ap.id,
    ap.task_id,
    t.name as task_name,
    ap.owner_id,
    ap.partner_id,
    ap.status,
    case when ap.owner_id = auth.uid() then pp.username else op.username end,
    case when ap.owner_id = auth.uid() then pp.photo_url else op.photo_url end,
    false,
    today.d = any(t.completed_dates),
    ap.owner_id = auth.uid()
  from public.accountability_pairs ap
  join public.tasks t on t.id = ap.task_id
  join public.profiles op on op.id = ap.owner_id
  join public.profiles pp on pp.id = ap.partner_id
  cross join today
  where auth.uid() in (ap.owner_id, ap.partner_id)
  order by ap.created_at desc;
$$;

grant execute on function public.get_accountability_pairs() to authenticated;
