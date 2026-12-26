-- FlowState full database setup: base app + Squads.
-- Paste this whole file into Supabase SQL Editor and click Run. Safe to run more than once.

-- ═════════════════════ Part 1: base app ═════════════════════
-- FlowState Database Schema for Supabase
-- Run this in your Supabase SQL Editor: https://supabase.com/dashboard

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Profiles table (extends Supabase auth.users)
create table if not exists public.profiles (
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
create table if not exists public.tasks (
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
create table if not exists public.friends (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz default now(),
  unique (user_id, friend_id),
  check (user_id != friend_id)
);

create index if not exists friends_user_id_idx on public.friends (user_id);

-- Streak data per user
create table if not exists public.streak_data (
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
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id);
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id);
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile" on public.profiles
  for insert with check (auth.uid() = id);

-- Tasks: users can do everything on their own tasks
drop policy if exists "Users can manage own tasks" on public.tasks;
create policy "Users can manage own tasks" on public.tasks
  for all using (auth.uid() = user_id);

-- Friends: users manage their own friend list
drop policy if exists "Users can view own friends" on public.friends;
create policy "Users can view own friends" on public.friends
  for select using (auth.uid() = user_id);
drop policy if exists "Users can add friends" on public.friends;
create policy "Users can add friends" on public.friends
  for insert with check (auth.uid() = user_id and friend_id != auth.uid());
drop policy if exists "Users can remove own friends" on public.friends;
create policy "Users can remove own friends" on public.friends
  for delete using (auth.uid() = user_id);

-- Streak data: users can manage their own
drop policy if exists "Users can manage own streak" on public.streak_data;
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

drop trigger if exists on_auth_user_created on auth.users;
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

drop trigger if exists profiles_updated_at on public.profiles;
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

create index if not exists accountability_pairs_owner_idx on public.accountability_pairs (owner_id);
create index if not exists accountability_pairs_partner_idx on public.accountability_pairs (partner_id);

alter table public.accountability_pairs enable row level security;

drop policy if exists "Users can view own accountability pairs" on public.accountability_pairs;
create policy "Users can view own accountability pairs" on public.accountability_pairs
  for select using (auth.uid() = owner_id or auth.uid() = partner_id);

drop policy if exists "Owners can create accountability invites" on public.accountability_pairs;
create policy "Owners can create accountability invites" on public.accountability_pairs
  for insert with check (auth.uid() = owner_id);

drop policy if exists "Participants can update accountability pairs" on public.accountability_pairs;
create policy "Participants can update accountability pairs" on public.accountability_pairs
  for update using (auth.uid() = owner_id or auth.uid() = partner_id);

drop policy if exists "Participants can delete accountability pairs" on public.accountability_pairs;
create policy "Participants can delete accountability pairs" on public.accountability_pairs
  for delete using (auth.uid() = owner_id or auth.uid() = partner_id);

-- Partner can read shared task for accountability
drop policy if exists "Partners can view shared tasks" on public.tasks;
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


-- ═════════════════════ Part 2: Squads ═════════════════════
-- FlowState Squads: lock in together (solo, duo or group) with photo check-ins + chat.
-- Run this in the Supabase SQL Editor AFTER schema.sql. Safe to re-run.

do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception 'Run supabase/schema.sql first (public.profiles is missing), then run this file again.';
  end if;
end $$;

-- Backfill profiles for accounts created before the signup trigger existed,
-- otherwise those users would be invisible in squads.
insert into public.profiles (id, email, username)
select u.id, coalesce(u.email, ''),
       coalesce(u.raw_user_meta_data->>'username', split_part(u.email, '@', 1), 'user')
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

-- ───────────────────────── Tables ─────────────────────────

create table if not exists public.squads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 40),
  goal text not null default '' check (char_length(goal) <= 140),
  emoji text not null default '🔥',
  kind text not null default 'group' check (kind in ('solo', 'duo', 'group')),
  invite_code text not null unique,
  starts_on date not null default current_date,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.squad_members (
  squad_id uuid not null references public.squads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  primary key (squad_id, user_id)
);
create index if not exists squad_members_user_idx on public.squad_members (user_id);

create table if not exists public.squad_posts (
  id uuid primary key default gen_random_uuid(),
  squad_id uuid not null references public.squads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('text', 'checkin')),
  body text not null default '' check (char_length(body) <= 1000),
  image_path text,
  check_date date,
  day_number integer,
  created_at timestamptz not null default now(),
  check (kind = 'text' or (image_path is not null and check_date is not null)),
  check (kind = 'checkin' or char_length(trim(body)) > 0)
);
create index if not exists squad_posts_squad_created_idx on public.squad_posts (squad_id, created_at desc);
-- One proof per person per squad per day.
create unique index if not exists squad_posts_one_checkin_per_day
  on public.squad_posts (squad_id, user_id, check_date) where kind = 'checkin';

create table if not exists public.squad_reactions (
  post_id uuid not null references public.squad_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (char_length(emoji) <= 8),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, emoji)
);

-- ───────────────────────── Helpers ─────────────────────────

-- security definer so RLS policies can call it without recursing into squad_members' own policy.
create or replace function public.is_squad_member(p_squad_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.squad_members
    where squad_id = p_squad_id and user_id = auth.uid()
  );
$$;

-- Members of a squad can see each other's username/photo.
create or replace function public.shares_squad_with(p_user_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.squad_members a
    join public.squad_members b on a.squad_id = b.squad_id
    where a.user_id = auth.uid() and b.user_id = p_user_id
  );
$$;

-- ───────────────────────── RLS ─────────────────────────

alter table public.squads enable row level security;
alter table public.squad_members enable row level security;
alter table public.squad_posts enable row level security;
alter table public.squad_reactions enable row level security;

drop policy if exists "Members can view squad" on public.squads;
create policy "Members can view squad" on public.squads
  for select using (public.is_squad_member(id));
drop policy if exists "Owner can update squad" on public.squads;
create policy "Owner can update squad" on public.squads
  for update using (created_by = auth.uid());
drop policy if exists "Owner can delete squad" on public.squads;
create policy "Owner can delete squad" on public.squads
  for delete using (created_by = auth.uid());

drop policy if exists "Members can view members" on public.squad_members;
create policy "Members can view members" on public.squad_members
  for select using (public.is_squad_member(squad_id));
drop policy if exists "Users can leave squads" on public.squad_members;
create policy "Users can leave squads" on public.squad_members
  for delete using (user_id = auth.uid());
drop policy if exists "Users can update own membership" on public.squad_members;
create policy "Users can update own membership" on public.squad_members
  for update using (user_id = auth.uid());

drop policy if exists "Members can view posts" on public.squad_posts;
create policy "Members can view posts" on public.squad_posts
  for select using (public.is_squad_member(squad_id));
drop policy if exists "Members can post" on public.squad_posts;
create policy "Members can post" on public.squad_posts
  for insert with check (user_id = auth.uid() and public.is_squad_member(squad_id));
drop policy if exists "Authors can delete posts" on public.squad_posts;
create policy "Authors can delete posts" on public.squad_posts
  for delete using (user_id = auth.uid());

drop policy if exists "Members can view reactions" on public.squad_reactions;
create policy "Members can view reactions" on public.squad_reactions
  for select using (exists (
    select 1 from public.squad_posts p where p.id = post_id and public.is_squad_member(p.squad_id)
  ));
drop policy if exists "Members can react" on public.squad_reactions;
create policy "Members can react" on public.squad_reactions
  for insert with check (user_id = auth.uid() and exists (
    select 1 from public.squad_posts p where p.id = post_id and public.is_squad_member(p.squad_id)
  ));
drop policy if exists "Users can remove own reactions" on public.squad_reactions;
create policy "Users can remove own reactions" on public.squad_reactions
  for delete using (user_id = auth.uid());

-- Squadmates can read each other's profile (username / photo).
drop policy if exists "Squadmates can view profiles" on public.profiles;
create policy "Squadmates can view profiles" on public.profiles
  for select using (public.shares_squad_with(id));

-- ───────────────────────── RPCs ─────────────────────────

create or replace function public.create_squad(
  p_name text, p_goal text, p_emoji text, p_kind text, p_starts_on date
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid;
  v_code text;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  loop
    v_code := upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from public.squads where invite_code = v_code);
  end loop;

  insert into public.squads (name, goal, emoji, kind, invite_code, starts_on, created_by)
  values (trim(p_name), coalesce(trim(p_goal), ''), coalesce(nullif(p_emoji, ''), '🔥'),
          p_kind, v_code, coalesce(p_starts_on, current_date), auth.uid())
  returning id into v_id;

  insert into public.squad_members (squad_id, user_id, role) values (v_id, auth.uid(), 'owner');
  return v_id;
end;
$$;
grant execute on function public.create_squad(text, text, text, text, date) to authenticated;

-- Free: owner + 3 friends. Owner on Pro: up to 50. Duo = 2, solo = 1.
create or replace function public.squad_member_limit(p_squad_id uuid)
returns integer
language sql stable security definer set search_path = public
as $$
  select case s.kind
    when 'solo' then 1
    when 'duo' then 2
    else case when coalesce(p.is_pro, false) and (p.pro_expires_at is null or p.pro_expires_at > now())
              then 50 else 4 end
  end
  from public.squads s
  left join public.profiles p on p.id = s.created_by
  where s.id = p_squad_id;
$$;
grant execute on function public.squad_member_limit(uuid) to authenticated;

create or replace function public.join_squad(p_code text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_squad public.squads;
  v_count integer;
  v_limit integer;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into v_squad from public.squads where invite_code = upper(trim(p_code));
  if not found then raise exception 'No squad found with that code'; end if;

  if exists (select 1 from public.squad_members where squad_id = v_squad.id and user_id = auth.uid()) then
    return v_squad.id;
  end if;

  v_limit := public.squad_member_limit(v_squad.id);
  select count(*) into v_count from public.squad_members where squad_id = v_squad.id;
  if v_count >= v_limit then
    if v_squad.kind = 'group' and v_limit = 4 then
      raise exception 'SQUAD_FREE_LIMIT: This squad has reached the free limit of 3 friends';
    end if;
    raise exception 'This squad is full';
  end if;

  insert into public.squad_members (squad_id, user_id) values (v_squad.id, auth.uid());
  return v_squad.id;
end;
$$;
grant execute on function public.join_squad(text) to authenticated;

-- Streak = consecutive check-in days ending today or yesterday (p_today is the client's local date).
create or replace function public.squad_member_stats(p_squad_id uuid, p_today date)
returns table (
  user_id uuid, username text, photo_url text, role text,
  streak integer, total_checkins integer, checked_in_today boolean
)
language sql stable security definer set search_path = public
as $$
  with days as (
    select distinct sp.user_id, sp.check_date
    from public.squad_posts sp
    where sp.squad_id = p_squad_id and sp.kind = 'checkin'
  ),
  islands as (
    select d.user_id, max(d.check_date) as last_day, count(*)::int as len
    from (
      select user_id, check_date,
             check_date - (row_number() over (partition by user_id order by check_date))::int as grp
      from days
    ) d
    group by d.user_id, d.grp
  )
  select m.user_id, p.username, p.photo_url, m.role,
    coalesce((select i.len from islands i
              where i.user_id = m.user_id and i.last_day >= p_today - 1
              order by i.last_day desc limit 1), 0) as streak,
    (select count(*)::int from days d where d.user_id = m.user_id) as total_checkins,
    exists (select 1 from days d where d.user_id = m.user_id and d.check_date = p_today) as checked_in_today
  from public.squad_members m
  join public.profiles p on p.id = m.user_id
  where m.squad_id = p_squad_id and public.is_squad_member(p_squad_id)
  order by m.joined_at;
$$;
grant execute on function public.squad_member_stats(uuid, date) to authenticated;

drop function if exists public.get_my_squads(date);
create or replace function public.get_my_squads(p_today date)
returns table (
  id uuid, name text, goal text, emoji text, kind text, invite_code text, starts_on date,
  member_count integer, checked_in_today_count integer, i_checked_in_today boolean,
  my_streak integer, unread_count integer, member_limit integer, is_owner boolean,
  last_post_kind text, last_post_body text, last_post_at timestamptz, last_post_username text
)
language sql stable security definer set search_path = public
as $$
  select s.id, s.name, s.goal, s.emoji, s.kind, s.invite_code, s.starts_on,
    (select count(*)::int from public.squad_members m2 where m2.squad_id = s.id),
    (select count(distinct sp.user_id)::int from public.squad_posts sp
       where sp.squad_id = s.id and sp.kind = 'checkin' and sp.check_date = p_today),
    exists (select 1 from public.squad_posts sp
       where sp.squad_id = s.id and sp.kind = 'checkin' and sp.check_date = p_today and sp.user_id = auth.uid()),
    coalesce((select st.streak from public.squad_member_stats(s.id, p_today) st where st.user_id = auth.uid()), 0),
    (select count(*)::int from public.squad_posts sp
       where sp.squad_id = s.id and sp.created_at > me.last_read_at and sp.user_id <> auth.uid()),
    public.squad_member_limit(s.id),
    s.created_by = auth.uid(),
    lp.kind, lp.body, lp.created_at, lp.username
  from public.squad_members me
  join public.squads s on s.id = me.squad_id
  left join lateral (
    select sp.kind, sp.body, sp.created_at, p.username
    from public.squad_posts sp join public.profiles p on p.id = sp.user_id
    where sp.squad_id = s.id order by sp.created_at desc limit 1
  ) lp on true
  where me.user_id = auth.uid()
  order by coalesce(lp.created_at, s.created_at) desc;
$$;
grant execute on function public.get_my_squads(date) to authenticated;

-- ───────────────────────── Storage (check-in photos) ─────────────────────────
-- Private bucket; path = <squad_id>/<user_id>/<file>.jpg

insert into storage.buckets (id, name, public)
values ('checkins', 'checkins', false)
on conflict (id) do nothing;

drop policy if exists "Squad members can view checkin photos" on storage.objects;
create policy "Squad members can view checkin photos" on storage.objects
  for select to authenticated using (
    bucket_id = 'checkins' and public.is_squad_member(((storage.foldername(name))[1])::uuid)
  );
drop policy if exists "Members can upload own checkin photos" on storage.objects;
create policy "Members can upload own checkin photos" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'checkins'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.is_squad_member(((storage.foldername(name))[1])::uuid)
  );
drop policy if exists "Users can delete own checkin photos" on storage.objects;
create policy "Users can delete own checkin photos" on storage.objects
  for delete to authenticated using (
    bucket_id = 'checkins' and (storage.foldername(name))[2] = auth.uid()::text
  );

-- ───────────────────────── Realtime ─────────────────────────
do $$
begin
  begin alter publication supabase_realtime add table public.squad_posts; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.squad_reactions; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.squad_members; exception when duplicate_object then null; end;
end $$;

-- ───────────────────────── Table access ─────────────────────────
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles, public.tasks, public.friends, public.streak_data, public.accountability_pairs,
  public.squads, public.squad_members, public.squad_posts, public.squad_reactions
to authenticated;
