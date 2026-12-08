# Odd Birdle

**A one-finger badminton game where the court keeps changing on you — and a new challenge drops on Reddit every day.**

Odd Birdle is a fast 1v1 badminton game played right inside a Reddit post. Rallies are short and silly: wind kicks in, the net jumps, decoy shuttles appear, a bomb gets served. Each day, everyone in the subreddit gets the same Daily Challenge, races to clear it, and posts their result card as a reply to the post's pinned comment.

---

## How to play

1. Open the post. On phones the menu (with today’s challenge) shows right in the feed; pressing **CHALLENGE**, **FREE PLAY** or **STAGES** opens full screen and goes straight there.
2. **Move your racket** with your mouse, or slide your thumb on the touch pad (phones).
3. **Touch the shuttle to hit it.** The faster your racket is moving, the harder you hit, so swipe through it to smash.
4. Land the shuttle on the CPU's side to score. First to the target score wins (it is shown before the match).

**Rules worth knowing**
- **Three touches max (Stages and Free Play).** Your side may touch the shuttle up to three times in a row. A fourth touch is a fault (`THAT’S FOUR!`). The Daily Challenge has no touch limit.
- **Net cord.** If the shuttle only clips the top tape of the net, play goes on. If it hits the post, it's a fault.
- **Random effects** pop up mid-rally with a short countdown, e.g. GUST, BALLOON, HIGH NET, LOW NET, SHOCK, DECOY, BUMPER and TRAMPOLINE.

---

## Modes

### Daily Challenge (new every day at 00:00 UTC)
- A new post is created automatically each day: `Daily #N · <challenge name> (<date>)`.
- Everyone gets the **same twist** that day, picked from 8 rule sets:
  Windy Day · Sudden Death · Smash Fest · Five in a Row · The Post · Moving Net · Shrinking Bird · No Warning.
- The CPU level (2–4) and the target score change with the day.
- You have **5 attempts** per day (**Sudden Death: 1 attempt**).
- **Rank = the order you cleared in.** If you're the 3rd person to clear today, you're #3 for good. The top 3 get gold, silver and bronze cards.
- Clear it and you can **post your result card as a reply to the app's pinned comment** (one per post, listing the day's first five clears). The app account replies with a **✓ Verified** line built from the server record, so real clears can't be faked with an edited image.
- A **streak** counter tracks how many days in a row you've cleared, and the menu shows the first five players to clear today.

### Stages (20 + 1 secret)
A short campaign that teaches every trick in the game: 20 stages, plus a Secret Stage that unlocks after you clear all 20.

| # | Stage | | # | Stage |
|---|---|---|---|---|
| 1 | Warm-up | | 11 | Smash Fest |
| 2 | First Surprise | | 12 | Five in a Row (start 0:4 down) |
| 3 | Steady | | 13 | Doubles II |
| 4 | Hot Air | | 14 | The Post |
| 5 | Windy Day | | 15 | Twin Shuttles |
| 6 | Sudden Death | | 16 | **Boss: Storm** |
| 7 | Bomb Rally | | 17 | Shrinking Bird |
| 8 | Doubles I (2v2 with a CPU partner) | | 18 | Doubles III |
| 9 | Moving Net | | 19 | No Warning |
| 10 | **Boss: Chaos** | | 20 | **Final Boss** |
| | | | 21 | Secret Stage (unlocks after 1–20) |

Clears are saved to your Reddit account (kept for 30 days after your latest clear). Beating a boss or the Secret Stage lets you post a result card.

### Free Play
A quick match against the CPU (levels 1–5 or random) with random effects turned on. You can post a result card after the match.

---

## What makes it Reddit-native
- **Daily post, shared puzzle.** One challenge per day, the same for everyone, so the comments become the scoreboard.
- **Result cards as replies to a pinned comment.** A Daily card shows your Reddit name, the challenge, your clear time and your rank, and the app adds a verified reply.
- **Reddit identity.** Your `u/name` appears in the match and on your cards.
- **A crowd that reacts.** Spectators follow the shuttle with their eyes, cheer for their side, freeze at match point and sometimes start a wave in long rallies.
- **Stays inside Reddit.** No outside links, no ads, no tracking.

---

## Built with
- [Devvit Web](https://developers.reddit.com/) (Interactive Posts, Redis, scheduler)
- Vanilla JavaScript + Canvas game engine (the same code runs in the game and in the tests)
- Hono server routes for daily attempts, ranks, stage saves and result cards
- Space Grotesk font (SIL Open Font License)

## Development
Node 24 or newer. Run these in `reddit/odd-birdle/`:
```bash
npm ci
node ../../scripts/prep-reddit.mjs   # copy the game into the app first (again after game changes)
npm run dev        # playtest on your test subreddit
npm test           # type check, lint, server tests and build
npx devvit upload  # upload a new version
```
Game engine tests run from the repository root with `node --test tests/`.

## Credits
Made by studiyo. Game code and art are original, and sounds are synthesized in code.
AI coding assistants (Claude Code, ChatGPT/Codex) were used during development.
