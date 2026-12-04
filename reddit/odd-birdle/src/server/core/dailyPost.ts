import { reddit, redis } from '@devvit/web/server';
import { ensurePinned } from './pinned';
import { challengeNames, dailyFor, utcDate } from '../../shared/daily-plan';

// One post a day for the daily challenge: the place where the day's cards and talk gather. The scheduler asks every hour
// (the first run after 00:00 UTC, 09:00 in Korea, makes it), any player's request asks too in case the scheduler did not
// run, and a moderator can ask by hand. A day gets exactly one post: the first request takes the day's place before the
// post is made, and gives it back only if the post could not be made.
const postsKey = 'daily:v1:posts';
const retentionSeconds = 40 * 24 * 60 * 60;
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function dailyTitle(date: string): string {
  const plan = dailyFor(date);
  const day = `${months[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`;
  return `Daily #${plan.number} · ${challengeNames[plan.key] ?? plan.key} (${day})`;
}

export type DailyPostResult = { posted: true; date: string; postId: string } | { posted: false; date: string; reason: 'already' | 'failed' };

export async function postTodaysDaily(now = Date.now()): Promise<DailyPostResult> {
  const date = utcDate(now);
  const claimed = await redis.hSetNX(postsKey, date, 'pending');
  if (!claimed) return { posted: false, date, reason: 'already' };
  let post;
  try {
    post = await reddit.submitCustomPost({ title: dailyTitle(date) });
  } catch (error) {
    console.error('daily post failed:', String(error));
    await redis.hDel(postsKey, [date]);
    return { posted: false, date, reason: 'failed' };
  }
  // The post exists now: a failure below must not free the day, or the next request would post it again.
  try {
    await redis.hSet(postsKey, { [date]: post.id });
    await redis.expire(postsKey, retentionSeconds);
    await ensurePinned(post.id, date); // the results thread opens with the post
  } catch (error) {
    console.error('daily post follow-up failed:', String(error));
  }
  return { posted: true, date, postId: post.id };
}
