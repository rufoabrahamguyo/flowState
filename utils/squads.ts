import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { formatDateToISO } from './date';
import { logger } from './logger';

export type SquadKind = 'solo' | 'duo' | 'group';

export interface SquadSummary {
  id: string;
  name: string;
  goal: string;
  emoji: string;
  kind: SquadKind;
  inviteCode: string;
  startsOn: string;
  memberCount: number;
  checkedInTodayCount: number;
  iCheckedInToday: boolean;
  myStreak: number;
  unreadCount: number;
  /** Max members incl. owner: 4 on free, 50 if the owner has Pro. */
  memberLimit: number;
  isOwner: boolean;
  lastPostKind: 'text' | 'checkin' | null;
  lastPostBody: string | null;
  lastPostAt: string | null;
  lastPostUsername: string | null;
}

export interface SquadMember {
  userId: string;
  username: string;
  photoUrl?: string;
  role: 'owner' | 'member';
  streak: number;
  totalCheckins: number;
  checkedInToday: boolean;
}

export interface SquadPost {
  id: string;
  squadId: string;
  userId: string;
  kind: 'text' | 'checkin';
  body: string;
  imagePath: string | null;
  imageUrl?: string;
  checkDate: string | null;
  dayNumber: number | null;
  createdAt: string;
}

export interface Reaction {
  postId: string;
  userId: string;
  emoji: string;
}

export const SQUAD_KIND_LIMITS: Record<SquadKind, number> = { solo: 1, duo: 2, group: 4 };

/** Thrown when a free squad already has the owner + 3 friends. */
export class SquadFreeLimitError extends Error {
  name = 'SquadFreeLimitError';
}
export const isSquadFreeLimitError = (e: unknown) => (e as Error | undefined)?.name === 'SquadFreeLimitError';

/** A group squad that hit the free cap (owner not on Pro). */
export const isAtFreeLimit = (s: Pick<SquadSummary, 'kind' | 'memberCount' | 'memberLimit'>) =>
  s.kind === 'group' && s.memberLimit <= 4 && s.memberCount >= s.memberLimit;
export const REACTION_EMOJIS = ['🔥', '💪', '👏', '😤', '❤️'];
export const LAUNCH_DATE = '2027-01-01';

function client() {
  if (!supabase) throw new Error('Cloud is not configured. Squads need an internet connection.');
  return supabase;
}

export const todayISO = () => formatDateToISO(new Date());

/** Day 1 = the squad's start date. Negative/zero means it hasn't started yet. */
export function dayNumberFor(startsOn: string, date: string = todayISO()): number {
  const start = new Date(`${startsOn}T00:00:00`);
  const d = new Date(`${date}T00:00:00`);
  return Math.round((d.getTime() - start.getTime()) / 86_400_000) + 1;
}

export async function getMyUserId(): Promise<string | null> {
  const { data } = await client().auth.getSession();
  return data.session?.user.id ?? null;
}

function friendlyError(error: { message?: string } | null | undefined, fallback: string): Error {
  const msg = error?.message ?? '';
  if (msg.includes('Could not find the function') || msg.includes('schema cache')) {
    return new Error('Squads are not set up in the database yet. Run supabase/squads.sql in Supabase.');
  }
  if (msg.includes('SQUAD_FREE_LIMIT')) {
    return new SquadFreeLimitError(
      'This squad already has 3 friends, the most a free squad can hold. Ask the squad owner to upgrade to Pro to add more.'
    );
  }
  if (msg.includes('squad_posts_one_checkin_per_day')) {
    return new Error("You've already checked in today in this squad.");
  }
  return new Error(msg || fallback);
}

export async function fetchMySquads(): Promise<SquadSummary[]> {
  const { data, error } = await client().rpc('get_my_squads', { p_today: todayISO() });
  if (error) throw friendlyError(error, 'Could not load squads');
  return (data ?? []).map((r: any) => ({
    id: r.id,
    name: r.name,
    goal: r.goal ?? '',
    emoji: r.emoji,
    kind: r.kind,
    inviteCode: r.invite_code,
    startsOn: r.starts_on,
    memberCount: r.member_count ?? 0,
    checkedInTodayCount: r.checked_in_today_count ?? 0,
    iCheckedInToday: !!r.i_checked_in_today,
    myStreak: r.my_streak ?? 0,
    unreadCount: r.unread_count ?? 0,
    memberLimit: r.member_limit ?? SQUAD_KIND_LIMITS[r.kind as SquadKind] ?? 4,
    isOwner: !!r.is_owner,
    lastPostKind: r.last_post_kind,
    lastPostBody: r.last_post_body,
    lastPostAt: r.last_post_at,
    lastPostUsername: r.last_post_username,
  }));
}

export async function fetchSquad(squadId: string): Promise<SquadSummary | null> {
  const squads = await fetchMySquads();
  return squads.find(s => s.id === squadId) ?? null;
}

export async function createSquad(input: {
  name: string;
  goal: string;
  emoji: string;
  kind: SquadKind;
  startsOn: string;
}): Promise<string> {
  const { data, error } = await client().rpc('create_squad', {
    p_name: input.name,
    p_goal: input.goal,
    p_emoji: input.emoji,
    p_kind: input.kind,
    p_starts_on: input.startsOn,
  });
  if (error) throw friendlyError(error, 'Could not create squad');
  return data as string;
}

export async function joinSquad(code: string): Promise<string> {
  const { data, error } = await client().rpc('join_squad', { p_code: code.trim().toUpperCase() });
  if (error) throw friendlyError(error, 'Could not join squad');
  return data as string;
}

export async function leaveSquad(squadId: string): Promise<void> {
  const userId = await getMyUserId();
  const { error } = await client()
    .from('squad_members')
    .delete()
    .eq('squad_id', squadId)
    .eq('user_id', userId!);
  if (error) throw friendlyError(error, 'Could not leave squad');
}

export async function markSquadRead(squadId: string): Promise<void> {
  const userId = await getMyUserId();
  if (!userId) return;
  const { error } = await client()
    .from('squad_members')
    .update({ last_read_at: new Date().toISOString() })
    .eq('squad_id', squadId)
    .eq('user_id', userId);
  if (error) logger.warn('markSquadRead failed', error);
}

export async function fetchMembers(squadId: string): Promise<SquadMember[]> {
  const { data, error } = await client().rpc('squad_member_stats', {
    p_squad_id: squadId,
    p_today: todayISO(),
  });
  if (error) throw friendlyError(error, 'Could not load members');
  return (data ?? []).map((r: any) => ({
    userId: r.user_id,
    username: r.username ?? 'user',
    photoUrl: r.photo_url?.startsWith('http') ? r.photo_url : undefined,
    role: r.role,
    streak: r.streak ?? 0,
    totalCheckins: r.total_checkins ?? 0,
    checkedInToday: !!r.checked_in_today,
  }));
}

function mapPost(r: any): SquadPost {
  return {
    id: r.id,
    squadId: r.squad_id,
    userId: r.user_id,
    kind: r.kind,
    body: r.body ?? '',
    imagePath: r.image_path,
    checkDate: r.check_date,
    dayNumber: r.day_number,
    createdAt: r.created_at,
  };
}

// Signed URLs are cached so the feed doesn't re-sign on every render.
const signedUrlCache = new Map<string, { url: string; expires: number }>();
const SIGNED_URL_TTL = 60 * 60 * 24; // 1 day

export async function attachImageUrls(posts: SquadPost[]): Promise<SquadPost[]> {
  const now = Date.now();
  const missing = posts
    .map(p => p.imagePath)
    .filter((p): p is string => !!p)
    .filter(p => {
      const hit = signedUrlCache.get(p);
      return !hit || hit.expires < now + 60_000;
    });

  if (missing.length) {
    const { data, error } = await client()
      .storage.from('checkins')
      .createSignedUrls(Array.from(new Set(missing)), SIGNED_URL_TTL);
    if (error) logger.warn('createSignedUrls failed', error);
    data?.forEach(d => {
      if (d.path && d.signedUrl) {
        signedUrlCache.set(d.path, { url: d.signedUrl, expires: now + SIGNED_URL_TTL * 1000 });
      }
    });
  }

  return posts.map(p =>
    p.imagePath ? { ...p, imageUrl: signedUrlCache.get(p.imagePath)?.url } : p
  );
}

export async function fetchPosts(squadId: string, before?: string, limit = 40): Promise<SquadPost[]> {
  let q = client()
    .from('squad_posts')
    .select('*')
    .eq('squad_id', squadId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (before) q = q.lt('created_at', before);
  const { data, error } = await q;
  if (error) throw friendlyError(error, 'Could not load messages');
  return attachImageUrls((data ?? []).map(mapPost));
}

export async function fetchPost(postId: string): Promise<SquadPost | null> {
  const { data, error } = await client().from('squad_posts').select('*').eq('id', postId).maybeSingle();
  if (error || !data) return null;
  const [post] = await attachImageUrls([mapPost(data)]);
  return post;
}

export async function sendText(squadId: string, body: string): Promise<SquadPost> {
  const userId = await getMyUserId();
  const { data, error } = await client()
    .from('squad_posts')
    .insert({ squad_id: squadId, user_id: userId, kind: 'text', body: body.trim() })
    .select('*')
    .single();
  if (error) throw friendlyError(error, 'Could not send message');
  return mapPost(data);
}

export async function deletePost(post: SquadPost): Promise<void> {
  const { error } = await client().from('squad_posts').delete().eq('id', post.id);
  if (error) throw friendlyError(error, 'Could not delete');
  if (post.imagePath) {
    await client().storage.from('checkins').remove([post.imagePath]);
  }
}

/** Shrinks the photo once, then posts it as today's proof to every selected squad. */
export async function postCheckin(
  photoUri: string,
  caption: string,
  squads: Pick<SquadSummary, 'id' | 'startsOn'>[]
): Promise<{ posted: string[]; failed: { squadId: string; message: string }[] }> {
  const userId = await getMyUserId();
  if (!userId) throw new Error('Please sign in again.');

  const resized = await manipulateAsync(photoUri, [{ resize: { width: 1080 } }], {
    compress: 0.7,
    format: SaveFormat.JPEG,
  });
  const bytes = await new File(resized.uri).bytes();
  const today = todayISO();

  const posted: string[] = [];
  const failed: { squadId: string; message: string }[] = [];

  for (const squad of squads) {
    const path = `${squad.id}/${userId}/${Crypto.randomUUID()}.jpg`;
    try {
      const { error: upErr } = await client()
        .storage.from('checkins')
        .upload(path, bytes, { contentType: 'image/jpeg' });
      if (upErr) throw upErr;

      const { error } = await client().from('squad_posts').insert({
        squad_id: squad.id,
        user_id: userId,
        kind: 'checkin',
        body: caption.trim(),
        image_path: path,
        check_date: today,
        day_number: Math.max(1, dayNumberFor(squad.startsOn, today)),
      });
      if (error) {
        await client().storage.from('checkins').remove([path]);
        throw error;
      }
      posted.push(squad.id);
    } catch (e: any) {
      failed.push({ squadId: squad.id, message: friendlyError(e, 'Upload failed').message });
    }
  }
  return { posted, failed };
}

export async function fetchReactions(postIds: string[]): Promise<Reaction[]> {
  if (!postIds.length) return [];
  const { data, error } = await client()
    .from('squad_reactions')
    .select('post_id,user_id,emoji')
    .in('post_id', postIds);
  if (error) {
    logger.warn('fetchReactions failed', error);
    return [];
  }
  return (data ?? []).map((r: any) => ({ postId: r.post_id, userId: r.user_id, emoji: r.emoji }));
}

export async function toggleReaction(postId: string, emoji: string, mine: boolean): Promise<void> {
  const userId = await getMyUserId();
  if (mine) {
    await client()
      .from('squad_reactions')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId!)
      .eq('emoji', emoji);
  } else {
    await client().from('squad_reactions').insert({ post_id: postId, user_id: userId, emoji });
  }
}

export function subscribeToSquad(
  squadId: string,
  handlers: {
    onPostInsert: (post: SquadPost) => void;
    onPostDelete: (postId: string) => void;
    onReactionChange: () => void;
    onMembersChange: () => void;
  }
): () => void {
  const sb = client();
  const channel: RealtimeChannel = sb
    .channel(`squad:${squadId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'squad_posts', filter: `squad_id=eq.${squadId}` },
      async payload => {
        const [post] = await attachImageUrls([mapPost(payload.new)]);
        handlers.onPostInsert(post);
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'squad_posts' },
      payload => {
        const id = (payload.old as any)?.id;
        if (id) handlers.onPostDelete(id);
      }
    )
    .on('postgres_changes', { event: '*', schema: 'public', table: 'squad_reactions' }, () =>
      handlers.onReactionChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'squad_members', filter: `squad_id=eq.${squadId}` },
      () => handlers.onMembersChange()
    )
    .subscribe();

  return () => {
    sb.removeChannel(channel);
  };
}

export function inviteLink(code: string) {
  return `flowstate://join?code=${code}`;
}

export function inviteMessage(squad: Pick<SquadSummary, 'name' | 'inviteCode' | 'goal'>) {
  const goal = squad.goal ? ` Goal: ${squad.goal}.` : '';
  return `Lock in with me on FlowState 🔒 Join "${squad.name}" with code ${squad.inviteCode}.${goal}\n${inviteLink(squad.inviteCode)}`;
}
