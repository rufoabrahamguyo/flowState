-- Free plan: squads hold the owner + 3 friends; the owner needs Pro for more.
-- Paste into Supabase SQL Editor and Run. Safe to re-run.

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
