import { reddit, redis } from '@devvit/web/server';
import { getBoard } from './daily';

// Reddit's hackathon rule: share scores the allowed way. Every post that gets cards has ONE pinned comment made by the app,
// and the cards are replies to it, never top-level comments. The comment's id is kept in Redis, one per post: the first
// request takes the place ('pending') before the comment is made, later ones wait for it (or take over a stale place).
const pinnedKey = 'pinned:v1:comments';
const retentionSeconds = 40 * 24 * 60 * 60;
const staleMs = 20_000;
const waitMs = 6_000;
const stepMs = 250;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function pinnedText(date?: string, board: { rank: number; name: string; seconds: number }[] = []): string {
  const head = '🏆 Today\'s results: post your card as a reply to this comment.';
  if (!date) return `${head}\n\nOdd Birdle`;
  const first = board.length
    ? `First to clear:\n${board.map((b) => `${b.rank}. u/${b.name} · ${b.seconds}s`).join('\n')}`
    : 'First to clear: nobody yet. Be the first!';
  return `${head}\n\n${first}`;
}

type CommentId = `t1_${string}`;

async function existing(postId: string): Promise<CommentId | undefined> {
  const value = (await redis.hGet(pinnedKey, postId)) ?? '';
  return value && !value.startsWith('pending') ? (value as CommentId) : undefined;
}

// The id of the post's pinned comment, made (and pinned) now if it is not there yet. Undefined if it could not be made.
export async function ensurePinned(postId: `t3_${string}`, date?: string): Promise<CommentId | undefined> {
  const found = await existing(postId);
  if (found) return found;
  let claimed = await redis.hSetNX(pinnedKey, postId, `pending:${Date.now()}`);
  if (!claimed) {
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
      const value = (await redis.hGet(pinnedKey, postId)) ?? '';
      if (value && !value.startsWith('pending')) return value as CommentId;
      if (!value) { claimed = await redis.hSetNX(pinnedKey, postId, `pending:${Date.now()}`); if (claimed) break; }
      else if (Date.now() - Number(value.slice(8)) > staleMs) {
        await redis.hDel(pinnedKey, [postId]);
        claimed = await redis.hSetNX(pinnedKey, postId, `pending:${Date.now()}`);
        if (claimed) break;
      }
      await sleep(stepMs);
    }
    if (!claimed) return await existing(postId);
  }
  try {
    const board = date ? await getBoard(date).catch(() => []) : [];
    const comment = await reddit.submitComment({ id: postId, text: pinnedText(date, board), runAs: 'APP' });
    await redis.hSet(pinnedKey, { [postId]: comment.id });
    await redis.expire(pinnedKey, retentionSeconds);
    try { await comment.distinguish(true); } catch (error) { console.error('pinned comment: could not sticky it:', String(error)); }
    return comment.id as CommentId;
  } catch (error) {
    console.error('pinned comment failed:', String(error));
    await redis.hDel(pinnedKey, [postId]).catch(() => {});
    return undefined;
  }
}

// Writes the day's first five into the pinned comment (an edit), so the order stays visible when the replies are folded.
export async function refreshPinned(postId: `t3_${string}`, date: string): Promise<void> {
  try {
    const id = await existing(postId);
    if (!id) return;
    const board = await getBoard(date);
    const comment = await reddit.getCommentById(id);
    await comment.edit({ text: pinnedText(date, board) });
  } catch (error) {
    console.error('pinned comment refresh failed:', String(error));
  }
}
