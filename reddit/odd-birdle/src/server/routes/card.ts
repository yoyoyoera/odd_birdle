import { Hono } from 'hono';
import { context, media, reddit } from '@devvit/web/server';
import { RichTextBuilder } from '@devvit/shared-types/richtext/RichTextBuilder.js';
import { claimCard, getToday, releaseCard } from '../core/daily';
import { challengeNames } from '../../shared/daily-plan';
import { ensurePinned, refreshPinned } from '../core/pinned';

// POST /api/card: the player's full-time card, posted as a comment on this post under their own name.
// Tries a picture first; if Reddit will not take the picture (or the comment with it), the same card goes up as text.
// Cards are replies to the post's ONE pinned comment (made by the app), never top-level comments: that is how Reddit's
// hackathon wants scores shared. If Reddit refuses to post as the player (a limit on accounts other than the app owner's
// before public review), the app posts the card itself as that reply, naming the player, from the server's record.
// A DAILY card ({ daily: true }) is only posted for a clear the server has on record, and its words (day, challenge, time,
// place in the order) are written here from that record, never taken from the browser; the app then answers the comment
// with a "Verified" line, so a made-up card without it is easy to tell.
export const card = new Hono();

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, '0')}`;

type CardBody = { image?: string; text?: string; daily?: boolean };
const maxImageLength = 4_000_000;

card.post('/', async (c) => {
  const body = await c.req.json<CardBody>();
  const postId = context.postId;
  const userId = context.userId;
  if (!postId) return c.json({ ok: false, error: 'missing post' }, 400);
  if (body.image && (typeof body.image !== 'string' || body.image.length > maxImageLength)) return c.json({ ok: false, error: 'bad image' }, 400);

  let text = typeof body.text === 'string' ? body.text.slice(0, 500) : '';
  let verified = '';
  let claimed: { userId: string; date: string } | undefined;
  let date: string | undefined;
  let stats = '';
  if (body.daily) {
    if (!userId) return c.json({ ok: false, error: 'sign in' }, 401);
    const { cleared, plan } = await getToday(userId);
    if (!cleared) return c.json({ ok: false, error: 'No daily clear on record.' }, 403);
    // A clear has one card: asking twice (a second tap, another tab, a later visit) does not post it again.
    if (!(await claimCard(userId, plan.date))) return c.json({ ok: false, posted: true, error: 'This clear already has its card.' }, 409);
    claimed = { userId, date: plan.date };
    date = plan.date;
    stats = `Daily #${plan.number} · #${cleared.rank} · ${formatTime(cleared.seconds)}`;
    const name = challengeNames[plan.key] ?? plan.key;
    text = `Odd Birdle · Daily #${plan.number} (${plan.date}) · ${name} · cleared #${cleared.rank} of the day in ${cleared.seconds}s`;
    verified = `✓ Verified by Odd Birdle: Daily #${plan.number}, ${plan.date}. Clear #${cleared.rank} of the day, ${cleared.seconds}s.`;
  }
  if (!text) return c.json({ ok: false, error: 'missing text' }, 400);

  const parentId = await ensurePinned(postId, date);
  if (!parentId) {
    console.error('card: no pinned comment for', postId);
    if (claimed) await releaseCard(claimed.userId, claimed.date).catch(() => {});
    return c.json({ ok: false, error: 'Could not open the results thread. Try again.' }, 502);
  }

  let imageError = '';
  let comment;
  let mode = 'text';
  if (body.image) {
    try {
      const asset = await media.upload({ url: body.image, type: 'image' });
      const richtext = new RichTextBuilder()
        .image({ mediaUrl: asset.mediaUrl })
        .paragraph((p) => { p.text({ text }); });
      comment = await reddit.submitComment({ id: parentId, richtext, runAs: 'USER' });
      mode = 'image';
    } catch (error) {
      imageError = String(error);
      console.error('card image comment failed:', imageError);
    }
  }
  if (!comment) {
    try {
      comment = await reddit.submitComment({ id: parentId, text, runAs: 'USER' });
    } catch (error) {
      console.error('card text comment as the player failed, the app posts it instead:', String(error), imageError);
      try {
        const name = (await reddit.getCurrentUsername()) ?? 'player';
        const line = stats ? `u/${name} · ${stats}` : `u/${name} · ${text}`;
        comment = await reddit.submitComment({ id: parentId, text: line, runAs: 'APP' });
        mode = 'app';
      } catch (second) {
        console.error('card fallback by the app failed:', String(second));
        if (claimed) await releaseCard(claimed.userId, claimed.date).catch(() => {});
        return c.json({ ok: false, error: String(second), imageError }, 500);
      }
    }
  }
  if (verified) {
    try {
      await reddit.submitComment({ id: comment.id, text: verified, runAs: 'APP' });
    } catch (error) {
      console.error('verification reply failed:', String(error));
    }
  }
  if (date) await refreshPinned(postId, date);
  return c.json({ ok: true, mode, url: comment.permalink, ...(imageError ? { imageError } : {}) });
});
