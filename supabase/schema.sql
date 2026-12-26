-- FlowState Database Schema for Supabase
-- Run this in your Supabase SQL Editor: https://supabase.com/dashboard

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Profiles table (extends Supabase auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  username text not null,
  photo_url text,
  current_streak integer default 0,
  best_streak integer default 0,
  is_pro boolean default false,
  pro_expires_at timestamptz,
  calendar_sync_enabled boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Tasks table (habits and to-dos)
create table public.tasks (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text default '',
  scheduled_time text not null default '00:00',
  repeat_days integer[] default '{}',
  created_at timestamptz default now(),
  completed_dates text[] default '{}',
  type text not null default 'habit' check (type in ('habit', 'todo')),
  due_date text,
  priority text default 'medium' check (priority in ('low', 'medium', 'high')),
  energy text default 'medium' check (energy in ('low', 'medium', 'high')),
  estimate_minutes integer default 25 check (estimate_minutes > 0 and estimate_minutes <= 480)
);

-- Friends (one-way: user_id follows friend_id)
create table public.friends (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz default now(),
  unique (user_id, friend_id),
  check (user_id != friend_id)
);

create index friends_user_id_idx on public.friends (user_id);

-- Streak data per user
create table public.streak_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  current_streak integer default 0,
  best_streak integer default 0,
  last_check_date text default '',
  updated_at timestamptz default now()
);

-- Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.friends enable row level security;
alter table public.streak_data enable row level security;

-- Profiles: users can read/update their own
create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id);
create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id);
create policy "Users can insert own profile" on public.profiles
  for insert with check (auth.uid() = id);

-- Tasks: users can do everything on their own tasks
create policy "Users can manage own tasks" on public.tasks
  for all using (auth.uid() = user_id);

-- Friends: users manage their own friend list
create policy "Users can view own friends" on public.friends
  for select using (auth.uid() = user_id);
create policy "Users can add friends" on public.friends
  for insert with check (auth.uid() = user_id and friend_id != auth.uid());
create policy "Users can remove own friends" on public.friends
  for delete using (auth.uid() = user_id);

-- Streak data: users can manage their own
create policy "Users can manage own streak" on public.streak_data
  for all using (auth.uid() = user_id);

-- Auto-create profile on signup (trigger)
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, username)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1), 'user')
  );
  insert into public.streak_data (user_id)
  values (new.id);
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Updated_at trigger for profiles
create or replace function public.update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute procedure public.update_updated_at();

-- Safe profile search for friend discovery (no email exposure)
create or replace function public.search_profiles(search_query text)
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
  from public.profiles p
  where auth.uid() is not null
    and p.id != auth.uid()
    and length(trim(search_query)) >= 3
    and p.username ilike '%' || trim(search_query) || '%'
  order by p.current_streak desc
  limit 10;
$$;

grant execute on function public.search_profiles(text) to authenticated;

-- Friend list with live streak data (no email exposure)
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

-- Accountability pairs: two users share a mutual habit
create table public.accountability_pairs (
  id uuid primary key default uuid_generate_v4(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  partner_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active', 'declined')),
  created_at timestamptz default now(),
  unique (task_id, partner_id),
  check (owner_id != partner_id)
);

create index accountability_pairs_owner_idx on public.accountability_pairs (owner_id);
create index accountability_pairs_partner_idx on public.accountability_pairs (partner_id);

alter table public.accountability_pairs enable row level security;

create policy "Users can view own accountability pairs" on public.accountability_pairs
  for select using (auth.uid() = owner_id or auth.uid() = partner_id);

create policy "Owners can create accountability invites" on public.accountability_pairs
  for insert with check (auth.uid() = owner_id);

create policy "Participants can update accountability pairs" on public.accountability_pairs
  for update using (auth.uid() = owner_id or auth.uid() = partner_id);

create policy "Participants can delete accountability pairs" on public.accountability_pairs
  for delete using (auth.uid() = owner_id or auth.uid() = partner_id);

-- Partner can read shared task for accountability
create policy "Partners can view shared tasks" on public.tasks
  for select using (
    auth.uid() = user_id
    or exists (
      select 1 from public.accountability_pairs ap
      where ap.task_id = tasks.id
        and ap.status = 'active'
        and (ap.owner_id = auth.uid() or ap.partner_id = auth.uid())
    )
  );

-- Accountability pairs with partner profile + today's completion status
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
    case when ap.owner_id = auth.uid() then pp.username else op.username end as partner_username,
    case when ap.owner_id = auth.uid() then pp.photo_url else op.photo_url end as partner_photo_url,
    case
      when ap.owner_id = auth.uid() then today.d = any(t.completed_dates)
      else today.d = any(pt.completed_dates)
    end as partner_completed_today,
    case
      when ap.owner_id = auth.uid() then today.d = any(t.completed_dates)
      else today.d = any(ot.completed_dates)
    end as owner_completed_today,
    ap.owner_id = auth.uid() as is_owner
  from public.accountability_pairs ap
  join public.tasks t on t.id = ap.task_id
  join public.profiles op on op.id = ap.owner_id
  join public.profiles pp on pp.id = ap.partner_id
  left join public.tasks ot on ot.user_id = ap.owner_id and ot.name = t.name and ot.type = 'habit'
  left join public.tasks pt on pt.user_id = ap.partner_id and pt.name = t.name and pt.type = 'habit'
  cross join today
  where auth.uid() in (ap.owner_id, ap.partner_id)
  order by ap.created_at desc;
$$;

grant execute on function public.get_accountability_pairs() to authenticated;

-- Migration: run if upgrading an existing database
-- alter table public.profiles add column if not exists is_pro boolean default false;
-- alter table public.profiles add column if not exists pro_expires_at timestamptz;
-- alter table public.profiles add column if not exists calendar_sync_enabled boolean default false;
