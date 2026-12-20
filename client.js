import {
  center, clamp, createGame, createTwinShuttleGame, floor, height, leftLine, morphOutline, netTop, racketRadius, rightLine, setMirroredShapes, shuttleOutline,
  step, width, contactMotion, isSwing, projectStrike, forceAt, effectIds, shapeCount, shuttleSizeOptions, racketTouches,
  posesBetween, sweptTouch, supportedShuttleY, swingMotion, trialEffectIds, trialEffectLabels, trampolineLift, smashDownLimit, cpuSmashDownLimit,
  trampolineDent, threeTouchLimit, touchLimitReason, touchLimitFault, hittableBy } from './game.js';
import { makeStands, drawStands, createBombCrowdMotion, standsBottom, standsWall, mix, cheerAmount } from './stands.js';
import { createCrowd } from './crowd.js';
import { drawBackdrop, backdropIds, backdropOverlayTick, backdropHasFrontRow, backdropArm, backdropDress, gamePaletteForBackdrop } from './backgrounds.js';
import { auctionBidders, auctionSeatHidden, auctionStandsPalette, auctionStandsStructure } from './auction-backdrop.js';
import { pavilionStyle, pavilionUmbrellas } from './pavilion-backdrop.js';
import { drawPlatformTicket, platformDetectives, platformPalette, platformStandsPalette, platformTrainAge } from './platform-backdrop.js';
import { christmasCrowdPalette, christmasId, christmasSeats, christmasStandsPalette, drawChristmasGifts, launchChristmasGifts } from './christmas-backdrop.js';
import { drawCard, cardWidth, cardHeight } from './card.js';
import { bombRallyRules, bonusUnlocked, hotPotatoRules, visibleStages } from './stages.js';
import { drawHotShuttle } from './hot-flame.js';
import { createStageProgress } from './stage-progress.js';
import { verdictFor } from './card-lines.js';
import { createMatchRecord, createMatchStats } from './match-stats.js';
import { createDailyClient, streakOf } from './daily-client.js';
import { playableDaily } from './daily.js';
import { dayLabel } from './card-rank.js';
import { createLinkQuality } from './link-quality.js';
import { createFrameMeter } from './frame-meter.js';
import { fullscreenElement, fullscreenSupported, toggleFullscreen } from './fullscreen.js';
import { launchConfetti, confettiAt } from './confetti.js';
import { createPlayback, followStrikeClock, legacyTuning, createExitGlide } from './playback.js';
import { createRacketSender } from './net-send.js';
import { createNetMeter } from './net-quality.js';
import { inviteUrl, normalizeRoomCode, roomFromLink, roomLink, roomFromInvite } from './room-link.js';
import { createDemo } from './demo.js';
import { setStatsOff, startHeartbeat, statsOff, track, trackAppDay, trackVisit } from './analytics.js';
import { features } from './features.js';
import { createAppStorage } from './app-storage.js';
import { shareCardImage, shareInvite } from './app-share.js';
import { createDuoTouch } from './duo-touch.js';
import { createAccount } from './app-account.js';
import { createErrorReporter, placeOf } from './app-errors.js';
import { createCloset } from './app-closet.js';
import { giftOpen } from './christmas-gift.js';
import { createCoinStore } from './app-coins.js';
import { catalog, racketById, shelfFor, hexToHsl, hslToHex, hexColour } from './rackets.js';
import { drawSkin } from './racket-skins.js';
import { rewards } from './rewards.js';
// The phone app tells the server when something breaks (set up with the app shell below; empty elsewhere).
var reportAppError = () => false;
// The phone app's rackets (the shop): which one is in hand (created with the app's storage; empty in builds without the shop).
var closet;
var coinStore;
// The stage list and its saved clears: in the Reddit app always, in the phone app when it is built with `stages`.
const stagesOn = portal === 'reddit' || (portal === 'app' && features.stages);
import { landscapeOnly, touchLayout, touchTune as touchTuneLayout } from './touch-layout.js';
import { createOrientationKeeper } from './app-orientation.js';
import { createSound } from './sound.js';
import { createCueTracker } from './sound-cues.js';
import { matchSoundSample, soundSkinPreview, soundSkinSamples } from './sound-skins.js';
import {
  createJuiceTracker, dustAt, hintSeen, juiceKeys, juiceTiming, makeDust, markHintSeen, noteCpuWin,
  resetJuiceRecords, shockFlicker, shockJolt, squashAmount
} from './juice.js';
import {
  initPortal, isInstantMultiplayer, loadingStart, loadingStop, matchBreak, matchEnded, onJoinRoom, onPortalMute, onPortalPause,
  canPostCard, canShareCard, closedPortal, expandRedditView, exitRedditExpanded, onRedditViewMode, redditName, redditViewMode, redditIdentity, coordinatedBreak, portal, portalInviteLink, portalInviteRoom, portalMuted, roomFull, roomLeft, roomOpen, serverBase, setAppPaused,
  setPlaying, siteUrl
} from './portal.js';

const court = document.querySelector('#court');
let ctx = court.getContext('2d');
const courtCtx = ctx;
// A separate diagnostics ZIP enables this; release builds show no diagnostic UI.
const frameDiagnostics = document.documentElement.dataset.gdDiagnostics === 'true';
const frameMeter = frameDiagnostics ? createFrameMeter() : undefined;
let frameReport;
let lastFrameReport = 0;
if (frameDiagnostics) {
  frameReport = document.createElement('output');
  frameReport.style.cssText = 'position:fixed;top:4px;left:4px;z-index:9999;padding:5px 8px;white-space:pre;background:#182223e8;color:#e8ebd6;font:650 12px "Space Grotesk",sans-serif;pointer-events:none';
  frameReport.textContent = 'Measuring FPS…';
  document.body.append(frameReport);
  document.addEventListener('visibilitychange', () => frameMeter.reset());
}
const stage = document.querySelector('#stage');
const scoreboard = document.querySelector('#score');
// The app held upright: the score sits in the top row between the back and restart buttons, one number over each name
// (YOU, CPU Lv. 3), the colon in the middle of the screen (app-menu.css). The same numbers as #score, one element per side.
const sideScores = (() => {
  if (portal !== 'app' || !stage?.append) return undefined;
  const board = document.createElement('div');
  board.id = 'side-score';
  board.setAttribute('aria-hidden', 'true');
  board.hidden = true;
  const left = document.createElement('span');
  const right = document.createElement('span');
  const colon = document.createElement('span');
  left.dataset.side = 'left';
  right.dataset.side = 'right';
  colon.className = 'side-score-colon';
  colon.textContent = ':';
  board.append(left, colon, right);
  stage.append(board);
  return { board, left, right };
})();
const touchRule = document.querySelector('#touch-rule');
const sideLabel = document.querySelector('#side-label');
const cpuLabel = document.querySelector('#cpu-label');
const healthBars = ['you', 'cpu'].map(who => {
  const element = document.querySelector('#hp-' + who);
  return { who, element, fill: element?.querySelector('i') };
}).filter(bar => bar.element);
const shuttleLights = [
  { element: document.querySelector('#you-shuttle-lights'), side: 'left', label: 'You' },
  { element: document.querySelector('#cpu-shuttle-lights'), side: 'right', label: 'CPU' }
];
const doublesTurnLabel = document.querySelector('#doubles-turn');
const youFlag = document.querySelector('#you-flag');
const winnerLabel = document.querySelector('#winner');
const recordLabel = document.querySelector('#record');
const rematchLabel = document.querySelector('#rematch-status');
const pauseOverlay = document.querySelector('#pause-overlay');
const pauseTitle = document.querySelector('#pause-title');
const pauseDetail = document.querySelector('#pause-detail');
const status = document.querySelector('#status');
const eventBanner = document.querySelector('#event-banner');
const shuttleCallsLabel = document.querySelector('#shuttle-calls');
const gameControl = document.querySelector('#game-control');
const resultActions = document.querySelector('#result-actions');
const playAgainButton = document.querySelector('#play-again');
const playAgainLabel = playAgainButton.querySelector('.label');
const nextStageButton = document.querySelector('#next-stage');
const toMenuButton = document.querySelector('#to-menu');
const cardButton = document.querySelector('#card-button');
const cardLabel = document.querySelector('#card-label');
const menu = document.querySelector('#menu');
const cpuLevelButton = document.querySelector('#cpu-level');
const stagesButton = document.querySelector('#stages-button');
const stagePanel = document.querySelector('#stage-panel');
const dailyButton = document.querySelector('#daily-button');
const stageList = document.querySelector('#stage-list');
const stageProgressLabel = document.querySelector('#stage-progress');
// The phone app's DAILY and account screens.
const accountPanel = document.querySelector('#account-panel');
const shopPanel = document.querySelector('#shop-panel');
const byId = id => document.querySelector('#' + id);
// A tablet (iPad, or an Android tablet at least 700 points on its short side) gets a shorter menu panel (CSS data-device).
if (portal === 'app' && (/iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  || (/Android/.test(navigator.userAgent) && Math.min(screen.width, screen.height) >= 700))) document.documentElement.dataset.device = 'tablet';
const appMenuAvailable = portal === 'app' && document.documentElement.dataset.appMenu !== undefined;
let appGrid = false;
let appCpuMode = 'normal';
let appRoomMode = 'normal';
let appShopCategory = 'racket';
const appIcon = name => `<svg class="app-menu-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#app-icon-${name}"/></svg>`;
const stageCount = document.querySelector('#stage-count');
const stageScore = document.querySelector('#stage-score');
const stageBar = document.querySelector('#stage-bar i');
const stageIntro = document.querySelector('#stage-intro');
const stageIntroNumber = document.querySelector('#stage-intro-number');
const stageIntroName = document.querySelector('#stage-intro-name');
const stageIntroDescription = document.querySelector('#stage-intro-description');
const stageIntroGoal = document.querySelector('#stage-intro-goal');
const goalLabel = document.querySelector('#goal');
const resultStagesButton = document.querySelector('#result-stages');
const back = document.querySelector('#back');
const roomDisplay = document.querySelector('#room-display');
const roomCode = document.querySelector('#room-code');
const joinForm = document.querySelector('#join-form');
const codeInput = document.querySelector('#code-input');
const lobbyMessage = document.querySelector('#lobby-message');
const queueStatus = document.querySelector('#queue-status');
const notice = document.querySelector('#notice');
let noticeTimer;
document.querySelector('#notice-close').addEventListener('click', () => { notice.hidden = true; clearTimeout(noticeTimer); });
// A short notice over the court: the opponent left, the connection dropped.
function showNotice(text, ms = 5000) {
  setText(document.querySelector('#notice-text'), text);
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, ms);
}
const copyLink = document.querySelector('#copy-link');
const copyLinkLabel = copyLink.querySelector('span');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const beigePalette = { page: '#2b2722', court: '#efe6d6', ink: '#554839', pageHover: '#40372d', courtHover: '#e4d7c3',
  floor: '#d4c3aa', line: '#9b8262', net: '#76634e' };
const palettes = [
  { page: '#182223', court: '#e8ebd6', ink: '#274d3b', pageHover: '#293737', courtHover: '#d7dec6',
    floor: '#c0cbb4', line: '#6d8e72', net: '#476755' },
  { page: '#202831', court: '#e1e8ea', ink: '#304a5c', pageHover: '#313e4a', courtHover: '#d0dce1',
    floor: '#b9c9d1', line: '#718c9e', net: '#506b7d' },
  { page: '#2c2630', court: '#ece4ec', ink: '#5a3f5b', pageHover: '#403543', courtHover: '#e0d3e0',
    floor: '#cfbecd', line: '#967a94', net: '#765874' },
  beigePalette
];
const sessionPalette = palettes[Math.floor(Math.random() * palettes.length)];
let palette = sessionPalette;
// The local theme drives shared UI. A plain half online uses the stadium colours.
const courtBasePalette = () => mode === 'online' ? sessionPalette : palette;
function paintPalette() {
  for (const [property, value] of Object.entries({
    page: palette.page, court: palette.court, ink: palette.ink,
    'page-hover': palette.pageHover, 'court-hover': palette.courtHover
  })) {
    document.documentElement.style.setProperty('--' + property, value);
  }
}
paintPalette();

// ?test=effects opens a CPU match with buttons for trying each random effect (&fast=1: they come sooner).
// Portals with strict reviews get no test or debug pages, whatever the address says.
const testParams = new URLSearchParams(closedPortal ? '' : location.search);
const testEffects = testParams.get('test') === 'effects';
const testShapes = testParams.get('test') === 'shapes';
// ?test=freeze / balloon / shock: a CPU Lv.4 match where the random effect is always that one (for recording).
// The trial effects (bumper, decoy, trampoline) can only be seen this way or from the ?test=effects buttons.
const onlyEffectTest = ['freeze', 'balloon', 'shock', 'bomb', ...trialEffectIds].includes(testParams.get('test')) ? testParams.get('test') : undefined;
const debugNet = testParams.get('debug') === 'net';
// ?net=old: the earlier playback and unbundled touch input, to compare on the same phones.
const oldNet = testParams.get('net') === 'old';
// ?net=before: the playback of the version before burst cushioning, for comparing side by side.
const beforeNet = testParams.get('net') === 'before';
const netDebug = { states: 0, rtts: [], frames: [] };
// While an online match runs: round trips, how late packets run and the frame rate, boiled down at
// the end to coarse buckets (see net-quality.js). Nothing here leaves the page except those buckets.
const netMeter = createNetMeter();
// Once a match is over, or the player leaves one that has run a while, send its summary (once).
function reportNet() {
  const { starved, frames } = playback.stats;
  const summary = netMeter.summary({
    guessedPct: starved / Math.max(1, frames) * 100, touch: racketIsTouch, link: navigator.connection?.effectiveType
  });
  netMeter.end();
  if (summary) track('net_quality', summary);
}
// Phones report a touch many times a frame: their racket moves are bundled (see net-send.js).
let racketIsTouch = false;
const racketSender = createRacketSender(message => send(message), { interval: () => (racketIsTouch && !oldNet ? 33 : 0) });
// ?test=juice opens a CPU Lv.4 match with switches for each screen touch below.
const testJuice = testParams.get('test') === 'juice';
const testThreeTouches = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && testParams.get('test') === 'touches';
// The Android app plays the website's FREE PLAY as it is, bomb included; the other portal builds keep theirs without it.
const singles = createGame({
  withCpu: true, bombEffects: !portal || portal === 'app', touchLimit: threeTouchLimit,
  quickEvents: (testEffects || onlyEffectTest) && testParams.get('fast') === '1'
});
let solo = singles;
// 2 PLAYERS (the app): two people on one device. The same game without a CPU, each racket moved by its own half of the screen.
const duoGame = createGame({ twoPlayers: true });
let duo = false;
// 2 PLAYERS: who serves the first point of a match. The first match is drawn at random, then the two take turns.
let duoOpening;
const demo = createDemo();
const sound = createSound();
const soundCues = createCueTracker();
const soundToggle = document.querySelector('#sound-toggle');
const fullscreenToggle = document.querySelector('#fullscreen-toggle');
// Two CPUs rally quietly behind the menus; the court stays still for reduced motion.
// A first-time visitor sees the plain main screen: a silent match running behind the menu would
// look like a game without sound. The demo starts once they have made their first hit.
const demoShowing = () => mode !== 'solo' && mode !== 'online' && !reduceMotion.matches && !hint.shown;
const demoAlpha = { racket: 0.4, bird: 0.75 };
const ready = { phase: 'ready' };
let socket;
let onlineView;
let latestOnlineTime;
const playback = createPlayback(oldNet ? legacyTuning : beforeNet ? { peakWindowMs: 0 } : {});
let mode = 'menu';
let orientationKeeper;
let onlineRound;
let rematchReady = false;
let rematchStatus = '';
let breakPending = false;

// One menu action at a time: repeated taps must not start two games after the same ad.
async function afterMatchBreak(action, options) {
  if (breakPending) return;
  breakPending = true;
  if (coordinatedBreak) stage.inert = true;
  try {
    // Stop waiting for an opponent before an ad can take over a quick-match CPU game.
    if (coordinatedBreak && quick.on && mode === 'solo' && socket) leave('', true);
    await matchBreak(options);
    action();
    if (coordinatedBreak && quick.on && mode === 'solo' && !socket) connect({ type: 'queue' }, 'quick');
  } finally {
    stage.inert = false;
    breakPending = false;
  }
}
let joinVia = 'create';
let finishedNoted = false;
let appMatchRecord;
let selectedCpuLevel;
let freePlayCpu = false;
let cpuMatchRules;
let selectedStage;
let stageIntroRemaining = 0;
let localSide = 'left';
// CPU games: the game itself always has the player on the left (the CPU plays the right), and half the matches are
// shown mirrored so that the player appears on the right.
let cpuMirrored = false;
const mirrored = () => mode === 'solo' && cpuMirrored;
// The half of the screen the player is on.
const shownSide = () => mode === 'solo' ? (cpuMirrored ? 'right' : 'left') : localSide;
let localRacket;
let lastFrame;
let lastHold = -Infinity;
let displayedShuttle;
let displayedFrozen = false;
let displayedSupport;
let prediction;
let predictedFlight;
let localOverlap = false;
let accumulator = 0;

// Screen-only touches (juice.js). Each can be switched off; the moving ones stay off for reduced motion.
const juice = Object.fromEntries(juiceKeys.map(key => [key, true]));
const juiceTracker = createJuiceTracker();
// The title-screen demo has its own tracker: its hits and points move the crowd, but never play a sound.
const demoJuice = createJuiceTracker();
const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
})();
const moving = key => juice[key] && !reduceMotion.matches;
const squashes = {};
let dust = [];
const hint = { shown: !hintSeen(storage), fading: undefined };
const beatenThisVisit = new Set();
let recordText = '';
let recordNoted = false;

function resize() {
  const bounds = court.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio || 1, 2);
  court.width = Math.round(bounds.width * ratio);
  court.height = Math.round(bounds.height * ratio);
  ctx.setTransform(court.width / width, 0, 0, court.height / height, 0, 0);
  if (portal === 'app') sizeFront(bounds, ratio);
  // How much bigger than the old 940 wide court this one is: the words over the court grow with it (index.html).
  const grow = Math.min(Math.max(bounds.width / 940, 1), 1.4).toFixed(3);
  if (grow !== shownGrow) document.documentElement.style.setProperty('--grow', shownGrow = grow);
  if (portal === 'app') {
    courtBounds = bounds; sizeBleed(); paintAppBackground(bounds);
    // Where the stage starts on the screen: the labels and banners of a squarer screen are lined up with the back button (CSS).
    const top = court.offsetParent?.getBoundingClientRect().top ?? 0;
    document.documentElement.style.setProperty('--stage-top', `${Math.round(top)}px`);
  }
}
let shownGrow;

// The app: the racket, the shuttle and what flies around them are drawn on a canvas that sits just above the score and below the
// banners, so the score never hides a racket; the court, the stands and a background's weather are underneath (on the court canvas).
let frontCanvas, frontCtx;
function sizeFront(bounds, ratio) {
  if (!frontCanvas) {
    frontCanvas = document.createElement('canvas');
    frontCanvas.setAttribute('aria-hidden', 'true');
    const score = document.querySelector('#score');
    if (score?.after) score.after(frontCanvas); else court.parentNode?.append?.(frontCanvas);
    frontCtx = frontCanvas.getContext('2d');
  }
  // The canvas reaches up to the top of the screen (the strip above the court), so a shuttle hit very high is still seen.
  const extra = Math.max(0, Math.floor(bounds.top));
  const extraPx = Math.round(extra * ratio);
  frontCanvas.style.cssText = `position:absolute;left:${court.offsetLeft}px;top:${court.offsetTop - extra}px;width:${bounds.width}px;height:${bounds.height + extra}px;aspect-ratio:auto;background:transparent;pointer-events:none`;
  frontCanvas.width = court.width;
  frontCanvas.height = court.height + extraPx;
  frontCtx.setTransform(court.width / width, 0, 0, court.height / height, 0, extraPx);
}
// the court's mirror and shake, for whichever canvas is being drawn on
function viewTransform(c, view, flipCourt) {
  if (flipCourt) {
    c.translate(width, 0);
    c.scale(-1, 1);
  }
  if (view.shake && !reduceMotion.matches) {
    const t = view.shake;
    c.translate(Math.sin(t * 91) * 17 * t, Math.cos(t * 117) * 12 * t);
  }
}

// The app: no dark margins. The page behind the court is painted in the court's own bands (wall behind the crowd, court,
// floor), lined up with the canvas, so the court seems to run out to every edge of the screen, the notch sides and the
// home-indicator strip included. The play area itself is unchanged.
let shownBands = '';
let shownProps = '';
let courtBounds;

// The app: where the player's racket cannot go (the strip past the court's outer edge, which its centre may not enter) turns
// a soft translucent red as the racket comes near the edge, deeper the closer it is, and clears as it moves away. Only the
// edge on the player's own side: the net side is plain to see. This canvas covers the whole screen and carries just that tint.
const bleed = [];
let bleedCanvas, bleedCtx, bleedDirty = false;
const bleedReach = 80; // court units from the edge where the tint starts
const topReach = 22; // the top edge: the tint only fades in when the racket is right up against it
const bleedAlpha = 0.3;
function ensureBleed() {
  if (bleedCanvas) return;
  bleedCanvas = document.createElement('canvas');
  bleedCanvas.setAttribute('aria-hidden', 'true');
  bleedCanvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;aspect-ratio:auto;background:transparent;pointer-events:none;z-index:2';
  document.body.append(bleedCanvas);
  bleedCtx = bleedCanvas.getContext('2d');
}
function sizeBleed() {
  ensureBleed();
  const ratio = Math.min(devicePixelRatio || 1, 2);
  bleedCanvas.width = Math.round(innerWidth * ratio);
  bleedCanvas.height = Math.round(innerHeight * ratio);
  bleedCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
// A background's light and weather lie over the court and the strips beside it, but UNDER the menu and the buttons (this canvas sits
// below them). In the menu and CPU games one skin covers the court; online each half keeps its own backdrop.
let backdropCanvas, backdropCtx, backdropDirty = false;
function sizeBackdropLayer() {
  if (!backdropCanvas) {
    backdropCanvas = document.createElement('canvas');
    backdropCanvas.setAttribute('aria-hidden', 'true');
    backdropCanvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;aspect-ratio:auto;background:transparent;pointer-events:none;z-index:1';
    // First in the page, so what shares its level (the menu demo's canvas, see draw) lies over it.
    document.body.prepend(backdropCanvas);
    backdropCtx = backdropCanvas.getContext('2d');
  }
  const ratio = Math.min(devicePixelRatio || 1, 2);
  backdropCanvas.width = Math.round(innerWidth * ratio);
  backdropCanvas.height = Math.round(innerHeight * ratio);
  backdropCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
// Copies the part of the background layer that lies over the court into the court canvas (under the rackets) and clears it here.
let backdropCourtPart;
function intoCourt() {
  if (!backdropCanvas || !courtBounds || !overlayFx.backdrops) return;
  const r = backdropCanvas.width / innerWidth, b = courtBounds;
  // A freshly drawn layer: its part over the court is kept in a court-sized canvas and cleared from the layer; a kept layer
  // (nothing changed) reuses that part.
  if (backdropFresh) {
    backdropCourtPart ??= document.createElement('canvas');
    const w = Math.round(b.width * r), h = Math.round(b.height * r);
    if (backdropCourtPart.width !== w || backdropCourtPart.height !== h) { backdropCourtPart.width = w; backdropCourtPart.height = h; }
    const part = backdropCourtPart.getContext('2d');
    part.clearRect(0, 0, w, h);
    part.drawImage(backdropCanvas, b.left * r, b.top * r, w, h, 0, 0, w, h);
    backdropCtx.clearRect(b.left, b.top, b.width, b.height);
  }
  if (!backdropCourtPart) return;
  ctx.save();
  if (mirrored()) { ctx.translate(width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(backdropCourtPart, 0, 0, width, height);
  ctx.restore();
}
let hideAppProps = false;
let backdropKey, backdropFresh = false;
function backdropLayerKey(sides, b) {
  const tablet = document.documentElement.dataset.device === 'tablet';
  const parts = [];
  for (const facts of sides.split ? [sides.left, sides.right] : [sides.left]) {
    if (!facts) { parts.push('-'); continue; }
    const tick = backdropOverlayTick(facts.id, { ...facts, edge: true, noTreasure: tablet });
    if (tick === undefined) return undefined;
    parts.push(facts.id, facts.reduced, facts.display, tick);
  }
  return [sides.split, mirrored(), innerWidth, innerHeight, b.left, b.top, b.width, b.height, tablet, ...parts].join('|');
}
function drawBackdropLayer() {
  if (!courtBounds) return;
  const sides = overlayFx.backdrops;
  // The skins draw their own props; the plain stadium's chair sits on the screen's left.
  const screenLeft = mirrored() ? 'right' : 'left';
  const hide = Boolean((sides?.split ? sides[screenLeft] : sides?.left) && (sides.split || !mirrored()));
  if (hide !== hideAppProps) {
    hideAppProps = hide;
    paintAppProps(courtBounds, courtBounds.height / height);
  }
  backdropFresh = false;
  if (!sides && !backdropDirty) return;
  if (!backdropCanvas || backdropCanvas.width !== Math.round(innerWidth * Math.min(devicePixelRatio || 1, 2))) sizeBackdropLayer();
  // A background whose strips have not changed since the last frame (the vault between its sparkles) keeps the layer as it is.
  const b = courtBounds;
  const key = sides && backdropLayerKey(sides, b);
  if (key && key === backdropKey) return;
  backdropKey = key;
  backdropFresh = true;
  backdropCtx.clearRect(0, 0, innerWidth, innerHeight);
  backdropDirty = !!sides;
  if (!sides) return;
  const sx = b.width / width, sy = b.height / height;
  const mid = b.left + center * sx;
  // `edge` is the screen edge that is the player's own back edge (where a background may pile things up)
  const paint = (facts, from, to, edge) => {
    const target = backdropCtx;
    target.save();
    target.beginPath();
    target.rect(from, 0, to - from, innerHeight);
    target.clip();
    target.translate(b.left, b.top);
    target.scale(sx, sy);
    drawBackdrop(target, facts.id, { ...facts, edge, noTreasure: document.documentElement.dataset.device === 'tablet', area: { x0: (from - b.left) / sx, x1: (to - b.left) / sx, y0: -b.top / sy, y1: (innerHeight - b.top) / sy } }, 'overlay');
    target.restore();
  };
  if (!sides.split) {
    paint(sides.left, 0, innerWidth, mirrored() ? 'right' : 'left');
    return;
  }
  for (const side of ['left', 'right']) {
    const facts = sides[side];
    if (!facts) continue;
    const onLeft = (side === 'left') !== mirrored();
    paint(facts, onLeft ? 0 : mid, onLeft ? mid : innerWidth, onLeft ? 'left' : 'right');
  }
}
// What the app lays over the whole screen, the strips beside the court included: the bomb's red wash on its half, the soft red
// where the player's racket cannot go, the racket's own part past the edge, and last the shock veil.
let overlayFx = {};
// The app: shuttles outside the 900-wide court are drawn on over the strips beside it, not cut off at its edge.
let beyondCourt = [];
let exitGlides = [];
// A shuttle that flew off the screen keeps flying as its own copy (view.flying) while the game already shows the next one.
function appShuttles(view) {
  const now = performance.now(), live = view.phase === 'live';
  const glide = (shuttle, i) => (exitGlides[i] ??= createExitGlide({ width, floor }))(shuttle, live, now,
    { bomb: view.bomb && { ...view.bomb, lit: false }, hot: view.hot });
  const flying = (view.shuttles ? view.shuttles.map((shuttle, i) => glide(shuttle, i + 1)) : [glide(view.shuttle, 0)]).filter(Boolean);
  return flying.length ? { ...view, flying } : view;
}
function drawFlying({ shuttle, extra }) {
  if (extra?.bomb) drawBomb(shuttle, extra.bomb);
  else if (extra?.hot) drawBurningShuttle({ shuttle, hot: extra.hot, flash: 0, phase: 'live' });
  else drawShuttle({ shuttle, phase: 'live', flash: 0 });
}
// (near enough to an edge that some of it, or a burning shuttle's flame, may reach past it)
const outsideCourt = (shuttle, margin = 40) => shuttle && (shuttle.x < margin || shuttle.x > width - margin || shuttle.y < margin);
function drawBeyondCourt(b) {
  const sx = b.width / width, sy = b.height / height;
  const kept = ctx;
  bleedCtx.save();
  bleedCtx.beginPath();
  bleedCtx.rect(0, 0, innerWidth, innerHeight);
  bleedCtx.rect(b.left, b.top, b.width, b.height);
  bleedCtx.clip('evenodd');
  bleedCtx.translate(b.left, b.top);
  bleedCtx.scale(sx, sy);
  ctx = bleedCtx;
  for (const { draw: paint, flip } of beyondCourt) {
    ctx.save();
    if (flip) { ctx.translate(width, 0); ctx.scale(-1, 1); }
    paint();
    ctx.restore();
  }
  ctx = kept;
  bleedCtx.restore();
}
function drawOverlay() {
  if (!bleedCtx || !courtBounds) return;
  if (!bleed.length && !beyondCourt.length && !overlayFx.bomb && !overlayFx.veil && !bleedDirty) return;
  bleedCtx.clearRect(0, 0, innerWidth, innerHeight);
  bleedDirty = false;
  const b = courtBounds;
  if (overlayFx.bomb) {
    const mid = b.left + center * (b.width / width), floorY = b.top + floor * (b.height / height);
    const red = bleedCtx.createLinearGradient(0, 0, 0, floorY);
    red.addColorStop(0, '#d334337f');
    red.addColorStop(0.43, '#d33433');
    bleedCtx.save();
    bleedCtx.fillStyle = red;
    bleedCtx.globalAlpha = overlayFx.bomb.alpha;
    if (overlayFx.bomb.x < center) bleedCtx.fillRect(0, 0, mid, floorY);
    else bleedCtx.fillRect(mid, 0, innerWidth - mid, floorY);
    bleedCtx.restore();
    bleedDirty = true;
  }
  if (beyondCourt.length) { drawBeyondCourt(b); bleedDirty = true; }
  for (const racket of bleed) {
    const fromLeft = racket.x < width / 2;
    const distance = fromLeft ? racket.x : width - racket.x;
    // Where the court fills nearly the whole width (a tablet, a folded duo) the strips beside it are only a sliver: no red there, and the
    // red strip above the court runs the full width so it covers that sliver too. The racket's reach does not change.
    const topStrip = b.top > 2;
    const slim = topStrip && b.left < innerWidth * 0.06;
    const nearSide = slim ? 0 : Math.min(1, Math.max(0, 1 - distance / bleedReach));
    // On a tall screen (a tablet, an unfolded duo) the strip above the court is out of reach too: it tints red as the racket nears the top.
    const nearTop = topStrip ? Math.min(1, Math.max(0, 1 - racket.y / topReach)) : 0;
    if (nearSide <= 0 && nearTop <= 0) continue;
    if (nearSide > 0) {
      bleedCtx.fillStyle = `rgba(214, 72, 72, ${(bleedAlpha * nearSide * nearSide).toFixed(3)})`;
      if (fromLeft) bleedCtx.fillRect(0, 0, b.left, innerHeight);
      else bleedCtx.fillRect(b.right, 0, innerWidth - b.right, innerHeight);
    }
    if (nearTop > 0) {
      bleedCtx.fillStyle = `rgba(214, 72, 72, ${(bleedAlpha * nearTop * nearTop).toFixed(3)})`;
      bleedCtx.fillRect(slim ? 0 : b.left, 0, slim ? innerWidth : b.width, b.top);
    }
    bleedDirty = true;
    // The racket is still a whole circle: the part that goes past the court edge is drawn here, over the tint.
    const sx = b.width / width, sy = b.height / height;
    const cx = b.left + racket.x * sx, cy = b.top + racket.y * sy, r = racket.r * sx;
    if (cx - r < b.left || cx + r > b.right || (topStrip && cy - r < b.top)) {
      bleedCtx.save();
      bleedCtx.beginPath();
      bleedCtx.rect(0, 0, b.left, innerHeight);
      bleedCtx.rect(b.right, 0, innerWidth - b.right, innerHeight);
      if (topStrip) bleedCtx.rect(slim ? 0 : b.left, 0, slim ? innerWidth : b.width, b.top);
      bleedCtx.clip();
      bleedCtx.beginPath();
      if (racket.skin) {
        // Screen directions are already the player's own here, so nothing is flipped back.
        drawSkin(bleedCtx, racket.skin.id, { ...racket.facts, x: cx, y: cy, r: racket.r * sx, mirror: false, vx: racket.facts.vx * sx, vy: racket.facts.vy * sx });
        bleedCtx.beginPath();
        bleedCtx.arc(cx, cy, r, 0, Math.PI * 2);
      } else {
        bleedCtx.arc(cx, cy, r, 0, Math.PI * 2);
        bleedCtx.fillStyle = racket.fill;
        bleedCtx.fill();
      }
      bleedCtx.lineWidth = 2;
      bleedCtx.strokeStyle = racket.stroke;
      bleedCtx.stroke();
      bleedCtx.restore();
    }
  }
  if (overlayFx.veil) {
    for (const [color, alpha] of [['#0b1410', overlayFx.veil.dark], ['#ffffff', overlayFx.veil.light]]) {
      if (alpha <= 0) continue;
      bleedCtx.fillStyle = color;
      bleedCtx.globalAlpha = alpha;
      bleedCtx.fillRect(0, 0, innerWidth, innerHeight);
    }
    bleedCtx.globalAlpha = 1;
    bleedDirty = true;
  }
}
// Props on the floor beside the court, drawn in court units (scale) so they keep the court's proportions.
function paintAppProps(bounds, scale) {
  // (An HTML container, so the parser puts the <svg> in its own namespace: the app build lists no web addresses.)
  let box = document.querySelector('#app-props');
  if (!box) {
    box = document.createElement('div');
    box.id = 'app-props';
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:-1';
    document.body.prepend(box);
  }
  const strip = bounds.left;
  const floorTop = bounds.top + floor * scale;
  const { court: frame, ink } = courtBasePalette();
  const wood = mix(frame, ink, 0.42), soft = mix(frame, ink, 0.28), bag = mix(frame, ink, 0.62);
  // Sized to fit the strip with a margin (never cut by the screen edge or the court), the chair behind and the bag in front.
  const fit = Math.min(scale * 0.8, (strip - 14) / 74);
  const chairX = 8 + 27 * fit, chairBase = Math.round(floorTop + 24 * scale);
  const bagX = Math.min(strip - 8 - 28 * fit, chairX + 27 * fit + 4 + 26 * fit), bagBase = Math.round(floorTop + 44 * scale);
  const markup = strip < 46 || hideAppProps ? '' : `
    <g transform="translate(${chairX} ${chairBase}) scale(${fit})" fill="${wood}">
      <rect x="-23" y="-110" width="5" height="110"/><rect x="18" y="-110" width="5" height="110"/>
      <rect x="-27" y="-118" width="54" height="8"/><rect x="-23" y="-152" width="5" height="34"/><rect x="-23" y="-152" width="30" height="5"/>
      <rect x="-18" y="-60" width="36" height="4" fill="${soft}"/><rect x="-18" y="-84" width="36" height="4" fill="${soft}"/><rect x="-18" y="-36" width="36" height="4" fill="${soft}"/>
      <rect x="-19" y="-127" width="38" height="9" rx="4" fill="${bag}"/>
    </g>
    <g transform="translate(${bagX} ${bagBase}) scale(${fit})">
      <rect x="-26" y="-27" width="40" height="27" rx="9" fill="${bag}"/>
      <rect x="-17" y="-35" width="22" height="10" rx="5" fill="none" stroke="${bag}" stroke-width="3"/>
      <rect x="19" y="-25" width="9" height="25" rx="3" fill="#7fae94"/><rect x="20.5" y="-29" width="6" height="5" rx="2" fill="${wood}"/>
    </g>`;
  if (markup === shownProps) return;
  shownProps = markup;
  box.innerHTML = `<svg width="${innerWidth}" height="${innerHeight}">${markup}</svg>`;
}
function paintAppBackground(bounds) {
  const scale = bounds.height / height;
  const wallEnd = Math.round(bounds.top + standsBottom * scale);
  const floorTop = Math.round(bounds.top + floor * scale);
  const base = courtBasePalette();
  const bands = `linear-gradient(to bottom, ${standsWall(base)} 0 ${wallEnd}px, ${base.court} ${wallEnd}px ${floorTop}px, ${base.floor} ${floorTop}px)`;
  // The strips beside the court are out of play: a few things stand on the floor out there (an umpire chair, a racket bag),
  // so it reads as the side of the hall. (A racket that goes to the edge shows what it cannot reach in red: see drawRacketBleed.)
  paintAppProps(bounds, scale);
  document.documentElement.style.setProperty('--app-court-ink', palette.ink);
  // The grandstand's end rails carry on up to the top of the screen, so the stands do not end in mid-air above the court.
  const rail = mix(base.court, base.ink, 0.28);
  const railLayer = x => `linear-gradient(${rail}, ${rail}) ${Math.round(bounds.left + x * scale)}px 0 / ${Math.max(2, Math.round(8 * scale))}px ${Math.round(bounds.top)}px no-repeat`;
  const painted = bounds.top > 1 ? `${railLayer(24)}, ${railLayer(868)}, ${bands}` : bands;
  if (painted === shownBands) return;
  shownBands = painted;
  document.documentElement.style.background = painted;
}

function applyAppBackgroundPalette(background) {
  const nextPalette = gamePaletteForBackdrop(background) ?? sessionPalette;
  if (palette === nextPalette) return;
  palette = nextPalette;
  paintPalette();
  if (courtBounds) paintAppBackground(courtBounds);
}

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

const appPanels = {
  'app-cpu': 'app-cpu-panel', multiplay: 'app-multiplay-panel',
  'app-daily': 'app-daily-panel', shop: 'app-customize-panel'
};

const hostingAppRoom = (screen = mode) => appGrid && (screen === 'connecting' || screen === 'waiting');

function setAppRoomStatus(action, message) {
  const status = byId(`app-${action}-message`);
  status.hidden = !message;
  setText(status, message);
}

function syncAppMenu(next, message, roomAction) {
  const hosting = hostingAppRoom(next);
  const panel = appGrid && appPanels[next === 'join' || hosting ? 'multiplay' : next];
  for (const id of Object.values(appPanels)) byId(id).hidden = id !== panel;
  byId('app-main-menu').hidden = !appGrid || next !== 'menu';
  byId('app-profile').hidden = !appGrid || !features.daily || next !== 'menu';
  byId('create').hidden = !features.online || (hosting && next === 'waiting');
  byId('create').disabled = hosting && next === 'connecting';
  byId('app-room-refresh').hidden = !hosting || next !== 'waiting';
  for (const choice of byId('app-room-modes').querySelectorAll('[data-app-room-mode]')) choice.disabled = hosting;
  stage.toggleAttribute('data-app-panel', Boolean(panel));
  const multiplayer = panel === 'app-multiplay-panel';
  for (const action of ['join', 'create']) {
    setAppRoomStatus(action, multiplayer && action === roomAction ? message : '');
  }
  return multiplayer;
}

function setMode(next, message = '', roomAction = next === 'join' ? 'join' : 'create') {
  const previousBase = courtBasePalette();
  if (next !== mode) soundCues.reset();
  if (mode === 'shop' && next !== 'shop') { sound.stopPreview(); closet?.markSeen(); }
  mode = next;
  // The app: a match keeps the way the device was held when it started; everywhere else the screen turns freely.
  if (portal === 'app') (orientationKeeper ??= createOrientationKeeper()).update(next, { sideways: duo && next === 'solo' });
  if (portal === 'app' && courtBounds && previousBase !== courtBasePalette()) paintAppBackground(courtBounds);
  menu.hidden = next !== 'menu' || appGrid;
  stagePanel.hidden = next !== 'stages';
  accountPanel.hidden = next !== 'account';
  // Behind the account screen the title steps aside and the demo match keeps playing.
  shopPanel.hidden = next !== 'shop' || appGrid;
  stage.toggleAttribute('data-account', next === 'account' || next === 'shop');
  if (next !== 'account' && !(appGrid && next === 'shop')) stopPreview();
  if (next !== 'shop') stopShopClock();
  if (next === 'menu' && (portal === 'reddit' || portal === 'app') && typeof refreshDaily === 'function' && dailyReady) refreshDaily();
  if (next === 'menu' && portal === 'app') renderProfileLine();
  roomDisplay.hidden = next !== 'waiting';
  const multiplayer = appMenuAvailable && syncAppMenu(next, message, roomAction);
  joinForm.hidden = next !== 'join' && !multiplayer;
  back.hidden = next === 'menu';
  if (appMenuAvailable) {
    const label = appGrid ? 'Back' : 'Main menu';
    back.setAttribute('aria-label', label);
    back.title = label;
  }
  if (typeof layoutPad === 'function') layoutPad();
  if (typeof updateViewToggle === 'function') updateViewToggle();
  lobbyMessage.hidden = !message || multiplayer;
  setText(lobbyMessage, message);
  showPauseState();
  if (touchReady) layoutTouch();
}

function send(message) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function resetPrediction() {
  displayedShuttle = undefined;
  displayedFrozen = false;
  displayedSupport = undefined;
  prediction = undefined;
  predictedFlight = undefined;
  localOverlap = false;
  lastHold = -Infinity;
  lastShown = undefined;
}

// stay: keep the current screen (quick match going back to its CPU game).
function leave(message = '', stay = false) {
  rematchReady = false;
  rematchStatus = '';
  onlineRound = undefined;
  latestOnlineTime = undefined;
  if (mode === 'online') reportNet();
  roomLeft();
  const previous = socket;
  socket = undefined;
  previous?.close();
  onlineView = undefined;
  playback.reset();
  resetPrediction();
  localRacket = undefined;
  localSide = 'left';
  if (stay) return;
  if (guideOpen) closeGuide();
  selectedStage = undefined;
  stageIntroRemaining = 0;
  stageIntro.hidden = true;
  youFlag.hidden = true;
  quick.on = false;
  duo = false;
  showQueueStatus();
  setMode('menu', message);
}

function connect(request, via = request.type === 'join' ? 'code' : 'create') {
  // The Reddit build never opens a connection to a match server (Devvit apps make no outside connections).
  if (portal === 'reddit') return;
  const join = request.type === 'join';
  const queueing = request.type === 'queue';
  // Builds without ONLINE (the first Android app) never open a connection.
  if (socket || gamePaused || !features.online) return;
  joinVia = via;
  opponentLook = undefined;
  // Quick match connects quietly while the CPU game keeps going.
  if (!queueing) setMode(join ? 'join' : 'connecting');
  quick.queued = false;
  const url = new URL('play', serverBase);
  if (!portal) url.searchParams.set('bomb', '1');
  // Secure whenever the server is (the app's own page is served under its own scheme, never from the server's address).
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  const connection = new WebSocket(url);
  socket = connection;
  connection.addEventListener('open', () => {
    if (socket !== connection) return;
    sendAppLook();
    if (queueing) updateQueue();
    else send({ ...request, restartBarrier: coordinatedBreak, touchLimit: threeTouchLimit });
  });
  connection.addEventListener('message', ({ data }) => {
    if (socket !== connection) return;
    const message = JSON.parse(data);
    switch (message.type) {
      case 'room':
        if (['bomb', 'hot'].includes(request.roomMode) && message.roomMode !== request.roomMode) {
          leave('', true);
          setMode('multiplay', 'This room mode requires a server update.');
          return;
        }
        roomCode.value = message.code;
        setMode('waiting');
        roomOpen(message.code);
        track('room_create');
        break;
      case 'look': {
        const { background, sound: soundId } = message;
        opponentLook = {
          background: backdropIds.includes(background) ? background : undefined,
          sound: racketById(soundId)?.kind === 'sound' ? soundId : undefined,
          racket: racketById(message.racket)?.kind === 'racket' ? message.racket : undefined,
          colour: hexColour.test(message.colour) ? message.colour : undefined
        };
        if (closet) sound.prepareSamples(soundSkinSamples(opponentLook.sound));
        break;
      }
      case 'queued':
        quick.queued = true;
        showQueueStatus();
        break;
      case 'start':
        onlineRound = message.round;
        rematchReady = false;
        rematchStatus = '';
        if (queueing && mode === 'solo') {
          quick.found = performance.now();
          quick.finished = false;
          track('quick_match_found');
        }
        quick.queued = false;
        localSide = message.side;
        localRacket = undefined;
        onlineView = message.state;
        latestOnlineTime = message.time;
        playback.reset();
        netMeter.begin();
        linkQuality.reset();
        linkFrames = { frames: 0, starved: 0 };
        resetPrediction();
        playback.push(message.time, message.state, performance.now());
        setMode('online');
        flagYou();
        finishedNoted = false;
        roomFull(message.code ?? request.code ?? roomCode.value);
        track('game_start', { mode: 'online', via: queueing ? 'quick' : joinVia });
        showQueueStatus();
        break;
      case 'rematch_wait':
        if (message.round !== onlineRound) break;
        rematchReady = message.ready;
        rematchStatus = message.ready ? 'Waiting for opponent…' : 'Opponent ready. Play again?';
        break;
      case 'state':
        netDebug.states++;
        onlineView = message.state;
        latestOnlineTime = message.time;
        playback.push(message.time, message.state, performance.now());
        break;
      case 'pong':
        if (Number.isFinite(message.t)) {
          const now = performance.now();
          netMeter.rtt(now - message.t);
          // ?signal=1|2|3 pretends the connection has that many bars (1 = bad), to look at what the bars do.
          const pretend = forcedSignal ? [[320, 200, 12], [120, 60, 2], [30, 10, 0]][forcedSignal - 1] : undefined;
          const stats = playback.stats;
          const frames = stats.frames - linkFrames.frames;
          const guessed = frames > 20 ? (stats.starved - linkFrames.starved) / frames * 100 : 0;
          if (frames > 20 || frames < 0) linkFrames = { frames: stats.frames, starved: stats.starved };
          linkQuality.observe(pretend?.[0] ?? now - message.t, pretend?.[1] ?? stats.jitterP95, pretend?.[2] ?? guessed);
          if (debugNet) netDebug.rtts.push({ at: now, rtt: now - message.t });
        }
        break;
      case 'error':
        if (/away too long/i.test(message.message ?? '')) showNotice('YOU WERE AWAY TOO LONG');
        leave();
        setMode(join ? 'join' : appGrid && !queueing ? 'multiplay' : 'menu', message.message);
        if (join) codeInput.focus();
        break;
      case 'left':
        showNotice('OPPONENT LEFT');
        // A quick-match opponent leaving just sends you back to the CPU game and the queue.
        if (queueing) backToQuick(quick.finished ? undefined : 'opponent left');
        else leave();
        break;
    }
  });
  connection.addEventListener('close', () => {
    if (socket !== connection) return;
    const wasPlaying = mode === 'online';
    if (wasPlaying) showNotice('CONNECTION LOST');
    if (queueing) {
      if (wasPlaying) backToQuick(quick.finished ? undefined : 'connection lost');
      else {
        // Waiting connection dropped: keep playing the CPU and try again shortly.
        leave('', true);
        quick.queued = false;
        showQueueStatus();
        setTimeout(() => { if (quick.on && !gamePaused && !socket) connect({ type: 'queue' }, 'quick'); }, 5000);
      }
      return;
    }
    const appLobby = hostingAppRoom() || (appGrid && mode === 'join');
    leave(wasPlaying ? 'Connection lost.' : 'Could not connect.');
    if (appLobby) setMode('multiplay', 'Could not connect.', join ? 'join' : 'create');
  });
}

const matchStats = createMatchStats();
function updateHud(view) {
  if (mode === 'solo') matchStats.update(view);
  const { phase, score, eventText = '', eventWind = false, winner, message = '' } = view;
  if (stage.dataset.phase !== phase) stage.dataset.phase = phase;
  // HOT POTATO: a thin health line under each name.
  scoreboard.hidden = !score;
  if (sideScores) sideScores.board.hidden = !score;
  const hotShown = !!view.hot && (mode === 'solo' || mode === 'online');
  for (const bar of healthBars) {
    bar.element.hidden = !hotShown;
    if (!hotShown) continue;
    const mine = mode === 'online' ? localSide : 'left';
    const health = view.hot[bar.who === 'you' ? mine : mine === 'left' ? 'right' : 'left'];
    bar.element.dataset.side = bar.who === 'you' ? shownSide() : shownSide() === 'left' ? 'right' : 'left';
    bar.element.toggleAttribute('data-low', health <= 30);
    bar.element.setAttribute('aria-valuenow', String(Math.ceil(health)));
    bar.fill.style.width = health + '%';
  }
  touchRule.hidden = phase !== 'starting' || !score;
  // SPEED LIMIT only when the game itself says the tamer smash is on (an online server without the rule sends nothing).
  if (!touchRule.hidden) setText(touchRule, (view.touchLimit === threeTouchLimit ? '3 TOUCH LIMIT' : 'UNLIMITED TOUCHES')
    + (view.speedLimit && (mode === 'online' || quick.on) ? ' · SPEED LIMIT' : ''));
  // Show the challenge target under the score throughout the match.
  const goalShown = (portal === 'reddit' || (stagesOn && !!selectedStage)) &&
    !!score && Number.isInteger(view.pointsToWin);
  // The 3 TOUCH LIMIT line and the goal share the spot under the score: the goal waits until the rule has gone.
  goalLabel.hidden = !goalShown || !touchRule.hidden;
  if (goalShown) setText(goalLabel, 'FIRST TO ' + view.pointsToWin);
  sideLabel.hidden = mode !== 'online' && mode !== 'solo';
  sideLabel.dataset.side = shownSide();
  cpuLabel.dataset.side = shownSide() === 'left' ? 'right' : 'left';
  // Inside Reddit the player's own name stands where YOU does.
  const redditUser = portal === 'reddit' ? redditName() : '';
  sideLabel.textContent = duo ? 'P1' : redditUser ? 'u/' + (redditUser.length > 14 ? redditUser.slice(0, 13) + '…' : redditUser) : 'YOU';
  // The app's upright score row has a name under each score, so online the other side reads OPPONENT.
  const rivalNamed = portal === 'app' && mode === 'online';
  cpuLabel.hidden = rivalNamed ? false : mode !== 'solo' || (!view.cpuLevel && !duo);
  setText(cpuLabel, rivalNamed ? 'OPPONENT' : duo ? 'P2' : view.doubles ? 'CPU TEAM' : view.cpuLevel ? 'CPU Lv. ' + view.cpuLevel : '');
  for (const { element, side, label } of shuttleLights) {
    element.hidden = !view.shuttleWins || stageIntroRemaining > 0;
    if (element.hidden) continue;
    element.dataset.side = mirrored() ? (side === 'left' ? 'right' : 'left') : side;
    const wins = String(view.shuttleWins[side]);
    if (element.dataset.wins === wins) continue;
    element.dataset.wins = wins;
    element.setAttribute('aria-label', label + ': ' + wins + ' of 2 shuttles won');
  }
  doublesTurnLabel.dataset.side = shownSide();
  const turnMessage = view.fault ? (view.fault === 'left' ? 'WRONG PARTNER' : view.fault === 'leftB' ? 'PARTNER FAULT' : 'CPU TEAM FAULT')
    : '';
  doublesTurnLabel.hidden = !view.turn || !view.fault || stageIntroRemaining > 0;
  if (!doublesTurnLabel.hidden) setText(doublesTurnLabel, turnMessage);
  if (score) {
    const value = mirrored() ? score.right + ':' + score.left : score.left + ':' + score.right;
    if (scoreboard.value !== value) scoreboard.value = value;
    if (sideScores) {
      setText(sideScores.left, String(mirrored() ? score.right : score.left));
      setText(sideScores.right, String(mirrored() ? score.left : score.right));
    }
  }
  winnerLabel.hidden = !winner;
  setText(winnerLabel, winner ? (duo ? (winner === 'left' ? 'P1 WINS' : 'P2 WINS') : winner === localSide ? 'You Win!' : 'You Lose..') : '');
  if (phase !== 'finished') recordNoted = false;
  const record = phase === 'finished' && (juice.record || selectedStage) ? recordText : '';
  recordLabel.hidden = !record;
  setText(recordLabel, record);
  setText(status, message);
  rematchLabel.hidden = mode !== 'online' || phase !== 'finished' || !rematchStatus;
  setText(rematchLabel, rematchStatus);
  const banner = view.bomb?.lit ? 'BOMB'
    : view.bomb && eventText === 'out' ? 'OUT' : eventText;
  eventBanner.hidden = !banner || stageIntroRemaining > 0;
  eventBanner.toggleAttribute('data-wind', eventWind);
  eventBanner.toggleAttribute('data-bomb-urgent', !!view.bomb?.lit && view.bomb.secondsLeft <= 2);
  eventBanner.toggleAttribute('data-touch-fault', banner === touchLimitFault);
  eventBanner.toggleAttribute('data-call', banner === touchLimitFault || banner === 'OUT');
  setText(eventBanner, mirrored() ? banner.replace(/[←→]/g, arrow => arrow === '←' ? '→' : '←') : banner);
  const calls = view.shuttleCalls?.flatMap(({ reason }, index) =>
    reason && (index > 0 || view.firstCallVisible) ? [`${index + 1} · ${(reason === touchLimitReason ? touchLimitFault : reason.toUpperCase())}`] : []).join('   /   ');
  shuttleCallsLabel.hidden = !calls || stageIntroRemaining > 0;
  setText(shuttleCallsLabel, calls ?? '');
  // During a CPU match the small restart icon; once any match is over, worded buttons to play again or leave.
  const finished = (mode === 'solo' || mode === 'online') && phase === 'finished';
  gameControl.hidden = mode !== 'solo' || finished || stageIntroRemaining > 0;
  resultStagesButton.hidden = !stagesOn || !finished;
  resultActions.hidden = !finished;
  playAgainButton.hidden = (mode === 'online' && rematchReady) || (mode === 'solo' && finished && !!selectedStage?.daily && !dailyCanRetry());
  setText(playAgainLabel, mode === 'online' ? 'REMATCH' : 'PLAY AGAIN');
  const againName = mode === 'online' ? 'Rematch' : 'Play again';
  playAgainButton.setAttribute('aria-label', againName);
  playAgainButton.title = againName;
  // After winning a stage, a button goes straight to the next one that is open.
  const following = stagesOn && mode === 'solo' && finished && selectedStage && !selectedStage.daily && view.winner === 'left' ? nextStageAfter(selectedStage) : undefined;
  nextStageButton.hidden = !following;
  // A card is for random matches, and for beating a boss; every ordinary stage would only flood the comments.
  const cardVisible = (canPostCard || canShareCard) && !duo && mode === 'solo' && finished && !!view.winner &&
    (selectedStage?.daily ? !!dailyResult : !selectedStage || cardStageIds.has(selectedStage.id));
  if (cardButton.hidden === cardVisible) { cardButton.hidden = !cardVisible; if (cardVisible) setCardState('ready'); }
}

// Counts each match that reaches its final point once.
function noteFinish(view) {
  if ((mode !== 'solo' && mode !== 'online') || view.phase !== 'finished' || finishedNoted || !view.winner) return;
  finishedNoted = true;
  if (duo) return;
  if (mode === 'online') reportNet();
  const result = view.winner === (mode === 'solo' ? 'left' : localSide) ? 'win' : 'lose';
  if (portal === 'app' && (mode === 'online' || freePlayCpu)) {
    const recordMode = mode === 'online' ? 'online' : 'cpu';
    appAccountReady.then(() => appMatchRecord.finish(recordMode, result === 'win'));
  }
  noteRecord(view, result);
  if (mode === 'solo' && selectedStage?.daily) reportDailyTry(view, result === 'win');
  else if (mode === 'solo' && selectedStage && result === 'win') {
    const cleared = stageProgress?.cleared ?? [];
    const unlocked = !bonusUnlocked(cleared) && bonusUnlocked([...cleared, selectedStage.id]);
    recordText = unlocked ? 'SECRET STAGE UNLOCKED' : stageLabel(selectedStage) + ' CLEARED ✓';
    stageProgress?.record(selectedStage.id);
    // First-clear coins (the server counts each stage once).
    if (Number.isInteger(selectedStage.id)) closet?.claimStage(selectedStage.id).then(earned => { if (earned > 0) noteCoins(earned); });
  }
  matchEnded(result === 'win');
  track('game_finish', mode === 'solo'
    ? { mode: 'cpu', level: String(view.cpuLevel), result }
    : { mode: 'online', result });
}

// FIRST WIN vs Lv.N: the first time each CPU level is beaten (remembered on this device).
function noteRecord(view, result) {
  if (recordNoted) return;
  recordNoted = true;
  recordText = '';
  if (mode !== 'solo' || result !== 'win' || !view.cpuLevel) return;
  const first = noteCpuWin(storage, view.cpuLevel) && !beatenThisVisit.has(view.cpuLevel);
  beatenThisVisit.add(view.cpuLevel);
  if (first) recordText = 'FIRST WIN vs Lv.' + view.cpuLevel;
}

function currentView() {
  return mode === 'solo' ? solo.view() : onlineView ?? ready;
}

// The shuttle as shown on the previous frame and when (playback time), so a fast smash is checked along its whole path
// between frames, not only where it is drawn now.
let lastShown;
let hitSeenTime;
function predictContact(from, to, motion, time, moving = false) {
  const shuttle = displayedShuttle;
  if (!shuttle || (shuttle.x < center ? 'left' : 'right') !== localSide) {
    localOverlap = false;
    return false;
  }
  const overlaps = racketTouches(shuttle, to);
  if (localOverlap && !(moving && displayedSupport === localSide && isSwing(motion))) {
    if (!overlaps) localOverlap = false;
    return false;
  }
  // (the server also holds a racket back from a second touch until the shuttle has left it: see game.js mayTouch)
  if (!hittableBy(shuttle, localSide) || shuttle.locked?.[localSide] || prediction || predictedFlight === shuttle.flight) return false;
  const earlier = lastShown?.shuttle.flight === shuttle.flight && Number.isFinite(lastShown.time) ? lastShown : undefined;
  const path = earlier ? posesBetween(earlier.shuttle, shuttle) : [shuttle];
  const meet = sweptTouch(path, from, to);
  if (meet < 0) return false;
  // Tell the server the moment on the path where they met, so it checks the same pose.
  const now = playback.displayedTime;
  hitSeenTime = earlier && Number.isFinite(now) ? earlier.time + (now - earlier.time) * path[meet].fraction : now;
  localOverlap = overlaps;
  predictedFlight = shuttle.flight;
  // Still report the contact promptly for the server to score the fault, without predicting a return.
  if (shuttle.touchLimitReachedFor === localSide) return true;
  // A wind or balloon in progress shapes the flight the same way on the server.
  // The limit the server will play this hit by: the people's one when it says so, the old 1100 from a server before 1.1.7.
  prediction = { shuttle: path[meet], motion, started: time, force: onlineView?.force,
    limit: onlineView?.speedLimit ? smashDownLimit : cpuSmashDownLimit };
  return true;
}

function drawStrike(pose, motion, elapsed, force, limit) {
  const projected = projectStrike(pose, motion, elapsed / 1000, force, limit);
  const bottom = Math.max(...shuttleOutline(projected).flat().map(point => point.y));
  projected.y = Math.min(projected.y, floor - bottom);
  return projected;
}

function predictedView(view, time) {
  if (!prediction) return view;
  if (view.phase !== 'live' || !view.shuttle) {
    prediction = undefined;
    return view;
  }
  const elapsed = Math.max(0, time - prediction.started);
  const strike = onlineView?.strike;
  const confirmed = strike?.side === localSide && strike.fromFlight === prediction.shuttle.flight &&
    view.shuttle.flight === strike.flight && !view.support;
  if (confirmed && !prediction.correction) {
    const targetAge = Math.max(0, playback.displayedTime - strike.time);
    if (!prediction.confirmed) {
      const local = drawStrike(prediction.shuttle, prediction.motion, elapsed, prediction.force, prediction.limit);
      const server = drawStrike(strike.pose, strike.motion, elapsed, strike.force, strike.limit);
      prediction.confirmed = {
        age: elapsed, time, started: time, x: local.x - server.x, y: local.y - server.y,
        angle: local.angle - server.angle
      };
    }
    const sync = prediction.confirmed;
    sync.age = followStrikeClock(sync.age, targetAge, time - sync.time);
    sync.time = time;
    const weight = Math.max(0, 1 - (time - sync.started) / 90);
    const shuttle = drawStrike(strike.pose, strike.motion, sync.age, strike.force, strike.limit);
    if (!weight && Math.abs(sync.age - targetAge) <= 1) {
      prediction = undefined;
      return view;
    }
    prediction.lastPose = {
      ...shuttle, x: shuttle.x + sync.x * weight, y: shuttle.y + sync.y * weight,
      angle: shuttle.angle + sync.angle * weight
    };
    return { ...view, shuttle: prediction.lastPose };
  }

  if (!prediction.correction) {
    const projected = drawStrike(prediction.shuttle, prediction.motion, Math.min(elapsed, 280), prediction.force, prediction.limit);
    if (!prediction.confirmed && view.shuttle.flight === prediction.shuttle.flight && elapsed < 280) {
      prediction.lastPose = projected;
      return { ...view, shuttle: { ...projected, touchesBy: localSide }, flash: Math.max(0, 0.22 - elapsed / 1000) };
    }
    const pose = prediction.lastPose ?? projected;
    prediction.correction = { started: time, x: pose.x - view.shuttle.x, y: pose.y - view.shuttle.y };
  }
  const { started, x, y } = prediction.correction;
  const weight = Math.max(0, 1 - (time - started) / 90);
  if (!weight) {
    prediction = undefined;
    return view;
  }
  return { ...view, shuttle: { ...view.shuttle, x: view.shuttle.x + x * weight, y: view.shuttle.y + y * weight } };
}

function setRacket(input) {
  if (mode === 'solo' && !stageIntroRemaining) solo.moveRacket('left', input);
  if (mode === 'online') {
    const previous = localRacket;
    const motion = input && !displayedFrozen ? swingMotion(previous ?? input, input) : { vx: 0, vy: 0 };
    localRacket = input ? { ...input, ...motion } : undefined;
    if (!input) localOverlap = false;
    if (previous && localRacket && displayedShuttle && localRacket.vy < 0 && !isSwing(localRacket) &&
        (displayedShuttle.x < center ? 'left' : 'right') === localSide &&
        supportedShuttleY(displayedShuttle, previous, localRacket) !== undefined) {
      localOverlap = true;
    } else if (input) {
      predictContact(previous ?? input, input, localRacket, performance.now(), true);
    }
    racketSender.push({ type: 'racket', input: input && { x: input.x, y: input.y, time: input.time }, seenTime: playback.displayedTime });
  }
}

// Set while the portal (GamePix) has the game paused.
let gamePaused = false;

function showPauseState() {
  // Nothing moves on a results screen, so it is never covered by the pause notice (Y8 pauses whenever the frame
  // loses focus, and a notice there looked like a game that would not go on).
  const showing = gamePaused && (mode === 'solo' || mode === 'online') && currentView().phase !== 'finished';
  pauseOverlay.hidden = !showing;
  stage.toggleAttribute('data-paused', showing);
  const online = mode === 'online';
  // Y8 pauses when the game loses focus, and a click on the game brings it back.
  // The iPhone has no back button: there the ← on the court is the way to the menu, and the notice only says tap.
  const appResume = portal === 'app' && window.Capacitor?.getPlatform?.() === 'ios' ? 'Tap to continue.' : 'Tap to continue. Back for the menu.';
  const resume = portal === 'y8' ? 'Click the game to continue.' : portal === 'app' ? appResume : 'Resume to continue.';
  setText(pauseTitle, online ? 'ONLINE MATCHES CANNOT BE PAUSED' : 'PAUSED');
  setText(pauseDetail, online ? 'The match continues while you are away. ' +
    (portal === 'y8' ? 'Click the game to return.' : portal === 'app' ? 'Tap to return.' : 'Resume to return.')
    : quick.on ? 'CPU game and matchmaking are paused. ' + resume : resume);
}

function moveRacket(event) {
  if (gamePaused) return;
  // A finger moves the racket by how far it slides (touchDrag): on the thumb pad when the phone is upright, anywhere on
  // the screen when it is on its side. Only the mouse puts the racket where the pointer is.
  if (event.pointerType !== 'mouse') return;
  const phase = currentView().phase;
  if ((phase !== 'live' && phase !== 'between' && phase !== 'starting') || !event.isPrimary) return;
  const bounds = court.getBoundingClientRect();
  const shownX = (event.clientX - bounds.left) * width / bounds.width;
  const x = mirrored() ? width - shownX : shownX;
  racketIsTouch = false;
  setRacket({
    x: localSide === 'left' ? clamp(x, 0, center - racketRadius) : clamp(x, center + racketRadius, width),
    y: clamp((event.clientY - bounds.top) * height / bounds.height, 0, floor),
    time: event.timeStamp
  });
}

// ---- Touch: a finger never sits on the racket. Wherever it lands, the racket moves by how far the finger slides (times
// the sensitivity), so it never jumps under the finger and the finger never hides it; how fast it slides is how hard the
// swing is. On a phone held upright the space under the court is a thumb pad for this (the court stays clear); on its
// side the whole court is. The mouse keeps the racket under the pointer as before. ----
// var: setMode() can run before this part of the file has (the test pages), and only lays out touch once it has.
var touchReady = false;
const touchGainKey = 'oddbirdle-pad-gain';
var deviceStorage; // the phone app's saved settings once they are read (app-storage.js)
// A tablet's big screen needs a longer slide of the finger: it starts at 2.0 (a phone at 1.5) until the player sets their own.
let touchGain = document.documentElement.dataset.device === 'tablet' ? 2 : 1.5;
try {
  const saved = Number(localStorage.getItem(touchGainKey));
  if (saved >= 0.8 && saved <= 3) touchGain = Math.min(saved, 2.2); // the bar used to reach 3
} catch {
  // The default.
}
const coarsePointer = window.matchMedia?.('(pointer: coarse)') ?? { matches: false };
const pad = document.querySelector('#pad');
const touchTuneToggle = document.querySelector('#touch-tune-toggle');
const touchTune = document.querySelector('#touch-tune');
const touchGainInput = document.querySelector('#touch-gain');
const touchGainValue = document.querySelector('#touch-gain-value');
// The app: touch speed is set with two square buttons (+ and −) around the value, instead of a slider.
if (portal === 'app') {
  const step = (name, label, change) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tune-step';
    button.id = name;
    if (appMenuAvailable) {
      const icon = appIcon(change > 0 ? 'plus' : 'minus').replace('app-menu-icon', 'app-menu-icon app-grid-icon');
      button.innerHTML = `<span class="app-classic-icon">${label}</span>${icon}`;
    } else button.textContent = label;
    button.setAttribute('aria-label', change > 0 ? 'Faster touch' : 'Slower touch');
    button.addEventListener('click', () => {
      const next = Math.round(Math.min(Number(touchGainInput.max), Math.max(Number(touchGainInput.min), Number(touchGainInput.value) + change)) * 20) / 20;
      touchGainInput.value = String(next);
      touchGainInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    return button;
  };
  touchTune.prepend(step('touch-gain-up', '+', 0.1));
  touchTune.append(step('touch-gain-down', '−', -0.1));
}
const padHintKey = 'oddbirdle-pad-hint-done';
let padActive = false;
let touchTuneOpen = false;
let thumb;          // the finger being followed: { id, x, y }
let touchRacket;    // where the racket is on screen, in court units of the half it is shown on

// A phone held upright (touch, taller than wide): the court at the top, the TOUCH SPEED bar right under its icon row (the
// same place on the menu and in a match), and under that the menu buttons stacked, or in a match the thumb pad.
// The app lays itself out by its window's shape (data-orientation, kept current by the page): sideways, never the upright
// pad or menu; upright, the same layout as the website and Reddit.
const sidewaysOnly = () => landscapeOnly(document.documentElement.dataset);
const padMenu = document.querySelector('#pad-menu');
const menuHome = { parent: menu.parentNode, next: menu.nextSibling };
function layoutTouch() {
  const { landscape, view } = touchLayout({
    coarse: coarsePointer.matches, width: window.innerWidth, height: window.innerHeight, mode, landscapeOnly: sidewaysOnly()
  });
  document.documentElement.toggleAttribute?.('data-pad', Boolean(view));
  if (document.documentElement.dataset) document.documentElement.dataset.padView = view;
  // TOUCH SPEED (touch-layout.js): the app held upright has a button for it in the menu's bottom row that opens the bar just
  // above it; in a match the bar is always shown over the thumb pad, as on the website and Reddit.
  const tune = touchTuneLayout({ landscape, view, app: portal === 'app', open: touchTuneOpen });
  touchTuneOpen = tune.open;
  document.documentElement.toggleAttribute?.('data-landscape-touch', landscape);
  document.documentElement.toggleAttribute?.('data-touch-tune-open', touchTuneOpen && landscape);
  document.documentElement.toggleAttribute?.('data-touch-tune-pop', touchTuneOpen && !landscape);
  touchTuneToggle.hidden = !tune.button;
  touchTuneToggle.setAttribute('aria-expanded', String(touchTuneOpen));
  touchTune.hidden = !tune.bar;
  // The menu buttons move under the court on the upright menu, and back into the court everywhere else.
  if (view === 'menu' && menu.parentNode !== padMenu) padMenu?.append(menu);
  if (view !== 'menu' && menu.parentNode !== menuHome.parent) menuHome.parent?.insertBefore(menu, menuHome.next);
  if (padMenu) padMenu.hidden = view !== 'menu';
  let space = 0;
  if (view === 'play') {
    pad.hidden = false;
    pad.style.height = '0px';
    // The page's own bottom padding (the app's gesture-bar inset; none on the website) stays clear of the pad too.
    const pagePad = parseFloat(window.getComputedStyle?.(document.body)?.paddingBottom) || 0;
    space = window.innerHeight - touchTune.getBoundingClientRect().bottom - 24 - pagePad;
    pad.style.height = Math.max(0, space) + 'px';
  }
  // Too little room under the court: then the finger plays on the court itself.
  padActive = view === 'play' && space >= 110;
  pad.hidden = !padActive;
  try { if (localStorage.getItem(padHintKey)) pad.dataset.used = ''; } catch { /* the hint shows every time */ }
}
window.addEventListener?.('resize', layoutTouch);
coarsePointer.addEventListener?.('change', layoutTouch);
window.addEventListener?.('orientationchange', () => setTimeout(layoutTouch, 250));
touchTuneToggle.addEventListener('click', () => {
  touchTuneOpen = !touchTuneOpen;
  layoutTouch();
});

function showTouchGain() {
  touchGainInput.value = String(touchGain);
  touchGainValue.textContent = touchGain.toFixed(1) + '×';
}
touchGainInput.addEventListener('input', () => {
  touchGain = Number(touchGainInput.value);
  touchGainValue.textContent = touchGain.toFixed(1) + '×';
  try { localStorage.setItem(touchGainKey, String(touchGain)); } catch { /* until this page closes */ }
  deviceStorage?.setItem(touchGainKey, String(touchGain));
});
showTouchGain();
touchReady = true;
layoutTouch();

function touchPush(time) {
  const phase = currentView().phase;
  if (gamePaused || (phase !== 'live' && phase !== 'between' && phase !== 'starting')) return;
  const left = shownSide() === 'left';
  touchRacket ??= { x: left ? center / 2 : center * 1.5, y: 280 };
  racketIsTouch = true;
  setRacket({ x: mirrored() ? width - touchRacket.x : touchRacket.x, y: touchRacket.y, time });
}

// Follows one finger on `surface` (the court or the pad).
function touchDrag(event, surface) {
  if (!event.isPrimary) return;
  if (event.type === 'pointerdown' || !thumb || thumb.id !== event.pointerId) {
    if (event.type !== 'pointerdown' && event.buttons === 0) return;
    thumb = { id: event.pointerId, x: event.clientX, y: event.clientY };
    try { surface.setPointerCapture(event.pointerId); } catch { /* moves over the surface still arrive */ }
    touchPush(event.timeStamp);
    return;
  }
  const scale = width / court.getBoundingClientRect().width * touchGain;
  const left = shownSide() === 'left';
  touchRacket ??= { x: left ? center / 2 : center * 1.5, y: 280 };
  touchRacket = {
    x: left ? clamp(touchRacket.x + (event.clientX - thumb.x) * scale, 0, center - racketRadius)
      : clamp(touchRacket.x + (event.clientX - thumb.x) * scale, center + racketRadius, width),
    y: clamp(touchRacket.y + (event.clientY - thumb.y) * scale, 0, floor)
  };
  thumb.x = event.clientX;
  thumb.y = event.clientY;
  touchPush(event.timeStamp);
}

// 2 PLAYERS: every finger is followed on its own (the one-player pad above follows only the first).
const duoTouch = createDuoTouch({
  screenWidth: () => window.innerWidth,
  scale: () => width / court.getBoundingClientRect().width * touchGain,
  center, width, floor, racketRadius
});
function duoDrag(event) {
  const moved = event.type === 'pointerdown' ? duoTouch.down(event.pointerId, event.clientX, event.clientY)
    : duoTouch.move(event.pointerId, event.clientX, event.clientY);
  if (!moved) return;
  if (event.type === 'pointerdown') {
    try { event.target.setPointerCapture(event.pointerId); } catch { /* moves over the surface still arrive */ }
  }
  const phase = currentView().phase;
  if (gamePaused || (phase !== 'live' && phase !== 'between' && phase !== 'starting')) return;
  solo.moveRacket(moved.side, { x: moved.racket.x, y: moved.racket.y, time: event.timeStamp });
}

function touchEnd(event) {
  if (!thumb || (event && event.pointerId !== thumb.id)) return;
  thumb = undefined;
  delete pad.dataset.held;
}

for (const type of ['pointerdown', 'pointermove']) {
  pad.addEventListener(type, event => {
    if (gamePaused) return;
    event.preventDefault();
    if (type === 'pointerdown') {
      pad.dataset.held = '';
      pad.dataset.used = '';
      try { localStorage.setItem(padHintKey, '1'); } catch { /* shown again next time */ }
    }
    touchDrag(event, pad);
  });
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, touchEnd);

// On its side (or with no room for the pad) the whole screen is the pad: a finger anywhere but on a button or the bar
// moves the racket by how far it slides.
const screenPadSkip = 'button, a, input, label, output, #pad, #touch-tune, #guide';
document.addEventListener('pointerdown', event => {
  if (event.pointerType === 'mouse' || padActive || gamePaused || (mode !== 'solo' && mode !== 'online')) return;
  if (event.target?.closest?.(screenPadSkip)) return;
  event.preventDefault?.();
  if (duo && mode === 'solo') { duoDrag(event); return; }
  touchDrag(event, event.target);
});
document.addEventListener('pointermove', event => {
  if (duo && duoTouch.has(event.pointerId)) { event.preventDefault?.(); duoDrag(event); return; }
  if (!thumb || event.pointerId !== thumb.id || event.target?.closest?.('#pad')) return;
  event.preventDefault?.();
  touchDrag(event, event.target);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  document.addEventListener(type, event => { duoTouch.up(event.pointerId); if (!event.target?.closest?.('#pad')) touchEnd(event); });
}

function racketPath(context, x, y, polygon, scale = 1) {
  context.moveTo(x + polygon[0].x * scale, y + polygon[0].y * scale);
  for (let i = 1; i < polygon.length; i++) context.lineTo(x + polygon[i].x * scale, y + polygon[i].y * scale);
  context.closePath();
}

// What a skin needs to know about the moment, kept between frames (one per racket on screen).
const skinRuntime = { state: {}, last: undefined, vx: 0, vy: 0, score: { left: 0, right: 0 }, flash: undefined };
const otherRuntime = { state: {}, last: undefined, vx: 0, vy: 0 };

// A point was just scored: remember whose, so the Mini Court can light up. A score that goes back down is a new match.
function noteSkinScore(view) {
  const score = view.score;
  if (!score) return;
  const before = skinRuntime.score;
  if (score.left + score.right < before.left + before.right) skinRuntime.flash = undefined;
  else if (score.left > before.left) skinRuntime.flash = { mine: localSide === 'left', at: performance.now() };
  else if (score.right > before.right) skinRuntime.flash = { mine: localSide === 'right', at: performance.now() };
  skinRuntime.score = { left: score.left, right: score.right };
}

// The facts a skin is drawn from, for the local racket this frame. Directions are the player's own view (the court is flipped
// when it is mirrored).
function skinFacts(position, r, side, other = false) {
  const now = performance.now();
  const flip = mirrored() ? -1 : 1;
  const runtime = other ? otherRuntime : skinRuntime;
  const last = runtime.last;
  if (last && now > last.time) {
    const seconds = Math.min(0.1, (now - last.time) / 1000);
    runtime.vx += ((position.x - last.x) / seconds * flip - runtime.vx) * 0.35;
    runtime.vy += ((position.y - last.y) / seconds - runtime.vy) * 0.35;
  }
  runtime.last = { x: position.x, y: position.y, time: now };
  const shuttle = drawnView?.shuttle;
  const toward = shuttle ? { dx: (shuttle.x - position.x) * flip, dy: shuttle.y - position.y, dist: Math.hypot(shuttle.x - position.x, shuttle.y - position.y) } : undefined;
  const squash = squashes[side];
  const flash = skinRuntime.flash ? { mine: skinRuntime.flash.mine !== other, age: (now - skinRuntime.flash.at) / 1000 } : undefined;
  return {
    x: position.x, y: position.y, r, t: now / 1000, ink: palette.ink, colour: other ? opponentLook?.colour ?? racketById(opponentLook?.racket)?.colours?.[0] : closet?.colour(closet.equipped), effect: drawnView?.effect, shake: drawnView?.shake ?? 0, score: drawnView?.score?.[side] ?? 0, toward,
    vx: runtime.vx, vy: runtime.vy, sinceHit: squash ? (now - squash.start) / 1000 : 9, flash, mirror: mirrored(),
    reduced: reduceMotion.matches, state: runtime.state
  };
}

let drawnView;

function drawRacket(position, fill, stroke, side) {
  const squash = squashes[side];
  const amount = squash && juice.squash && !reduceMotion.matches ? squashAmount(performance.now() - squash.start) : 0;
  const r = position.radius ?? position.r ?? racketRadius;
  // Two players on one device: both rackets have a side that cannot be reached, so both show it.
  const own = portal === 'app' && side !== undefined && (side === localSide || duo);
  // Online, the other player's racket wears what they have on.
  const theirs = portal === 'app' && mode === 'online' && side !== undefined && side !== localSide;
  const skin = own ? racketById(closet?.equipped) : theirs ? racketById(opponentLook?.racket) : undefined;
  // In local two-player, keep each medal's hits and point celebration on the correct side.
  const secondMedal = duo && skin?.dailyRank && side !== localSide;
  const facts = skin && skin.id !== 'classic' ? skinFacts(position, r, side, theirs || secondMedal) : undefined;
  // The plain racket takes the colour the player picked.
  if (own && !facts && closet?.colour('classic')) fill = closet.colour('classic') + '77';
  if (theirs && !facts && opponentLook?.racket === 'classic' && opponentLook.colour) fill = opponentLook.colour + '99';
  ctx.beginPath();
  if (facts) {
    ctx.globalAlpha *= 0.94;
    drawSkin(ctx, skin.id, facts);
    ctx.globalAlpha = 1;
    // The ring of the real hitbox, over any skin.
    ctx.beginPath();
    ctx.arc(position.x, position.y, r, 0, Math.PI * 2);
  } else {
    // Squash: a little flatter along the way the shuttle was sent, a little wider across it.
    if (amount) ctx.ellipse(position.x, position.y, r * (1 - amount), r * (1 + amount * 0.6), squash.angle, 0, Math.PI * 2);
    else ctx.arc(position.x, position.y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.lineWidth = 2;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  if (own) bleed.push({ x: mirrored() ? width - position.x : position.x, y: position.y, r, fill, stroke, skin: facts ? skin : undefined, facts });
}

function drawDoublesRackets(view) {
  const active = view.phase === 'starting' || view.phase === 'live';
  for (const [key, team, fill, stroke] of [
    ['leftB', 'left', '#a9d67844', palette.ink],
    ['rightB', 'right', '#cf936b66', '#774935'],
    ['right', 'right', '#cf936b99', '#774935'],
    ['left', 'left', '#a9d67899', palette.ink]
  ]) {
    const racket = view[key];
    if (racket) drawRacket(racket, fill, stroke, key === team ? key : undefined);
    if (active && view.turn[team] === key) {
      // A dashed outline marks the player's starting spot until a mouse or touch supplies a position.
      const { x, y } = racket ?? { x: 245, y: 300 };
      ctx.save();
      if (!racket) ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(x, y, racketRadius + 6, 0, Math.PI * 2);
      ctx.strokeStyle = palette.court;
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawCourt(view, flipCourt) {
  const top = view.netTop ?? netTop;
  const base = courtBasePalette();
  ctx.fillStyle = base.court;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = base.floor;
  ctx.fillRect(0, floor, width, height - floor);
  const liveBomb = view.bomb?.lit && view.shuttle;
  const bombWash = liveBomb && portal !== 'app';
  if (liveBomb && portal === 'app') {
    overlayFx.bomb = { x: mirrored() ? width - liveBomb.x : liveBomb.x, alpha: 0.14 + 0.08 * (1 - clamp(view.bomb.fuse / 2.4, 0, 1)) };
  }
  const now = performance.now();
  const bombDuck = bombCrowdMotion.update(now, reduceMotion.matches ? undefined : liveBomb?.x);
  const backdrops = backdropSides(view);
  // The light and weather over the whole screen are drawn on the full-screen layer (the strips beside the court too).
  if (backdrops) overlayFx.backdrops = backdrops;
  const stands = standsFor(view);
  const leftAuction = backdrops?.left?.id === 'vault';
  const rightAuction = backdrops?.right?.id === 'vault';
  const leftPlatform = backdrops?.left?.id === 'night-platform';
  const rightPlatform = backdrops?.right?.id === 'night-platform';
  if (portal === 'app') {
    const auctionSides = leftAuction && rightAuction ? 'left right'
      : leftAuction ? (flipCourt ? 'right' : 'left')
        : rightAuction ? (flipCourt ? 'left' : 'right') : undefined;
    if (stage.dataset.auction !== auctionSides) {
      if (auctionSides) stage.dataset.auction = auctionSides;
      else delete stage.dataset.auction;
    }
    const platformSides = leftPlatform && rightPlatform ? 'left right'
      : leftPlatform ? (flipCourt ? 'right' : 'left')
        : rightPlatform ? (flipCourt ? 'left' : 'right') : undefined;
    if (stage.dataset.platform !== platformSides) {
      if (platformSides) stage.dataset.platform = platformSides;
      else delete stage.dataset.platform;
    }
    const christmas = backdrops?.left?.id === christmasId;
    const christmasRight = backdrops?.right?.id === christmasId;
    const christmasSides = christmas && christmasRight ? 'left right'
      : christmas ? (flipCourt ? 'right' : 'left')
        : christmasRight ? (flipCourt ? 'left' : 'right') : undefined;
    if (stage.dataset.christmas !== christmasSides) {
      if (christmasSides) stage.dataset.christmas = christmasSides;
      else delete stage.dataset.christmas;
    }
    const pavilion = backdrops?.left?.id === 'weather';
    const pavilionRight = backdrops?.right?.id === 'weather';
    const pavilionSides = pavilion && pavilionRight ? 'left right'
      : pavilion ? (flipCourt ? 'right' : 'left')
        : pavilionRight ? (flipCourt ? 'left' : 'right') : undefined;
    if (stage.dataset.pavilion !== pavilionSides) {
      if (pavilionSides) stage.dataset.pavilion = pavilionSides;
      else delete stage.dataset.pavilion;
    }
  }
  for (const [side, span] of halves) {
    const facts = backdrops?.[side];
    if (!facts) continue;
    if (facts.id === 'vault') {
      facts.mirrored = flipCourt;
      facts.bidders = auctionBidders(stands.people, facts);
      const cheer = crowdNow.cheer;
      facts.bid = cheer?.side === side ? clamp(cheerAmount((now - cheer.since) / 1000, cheer.finale), 0, 1) : 0;
    } else if (facts.id === 'weather') {
      facts.style = pavilionStyle(facts);
      facts.umbrellas = pavilionUmbrellas(stands.people, facts);
    } else if (facts.id === 'night-platform') {
      facts.split = backdrops.split;
      facts.mirrored = flipCourt;
      facts.detectives = platformDetectives(stands.people, facts);
      facts.trainAge = platformTrainAge(facts, view.score?.[facts.scoreSide] ?? 0);
    } else if (facts.id === christmasId) {
      facts.split = backdrops.split;
      facts.mirrored = flipCourt;
      facts.gaze = view.gaze ?? view.gazes?.[0];
      facts.cast = christmasSeats(stands.people, facts.half, facts.split);
    }
    drawBackdrop(ctx, facts.id, { ...facts, span }, 'court');
  }
  const leftStyle = backdrops?.left?.style;
  const rightStyle = backdrops?.right?.style;
  const leftStands = backdropStandsPalette(backdrops?.left, base);
  const rightStands = backdropStandsPalette(backdrops?.right, base);
  const standOptions = {
    adorn: backdrops ? backdropAdorn(backdrops) : undefined,
    skip: backdrops ? backdropSkip(backdrops) : undefined, armUp: backdrops ? backdropArmUp(backdrops) : undefined,
    replacePerson: backdrops ? backdropSeating(backdrops) : undefined,
    rowExtra: backdrops ? backdropRow(backdrops) : undefined, dress: backdrops ? backdropDressing(backdrops) : undefined,
    bareHead: backdrops ? person => backdrops[person.x < center ? 'left' : 'right']?.cast?.has(person) : undefined,
    gaze: view.gaze, gazes: view.gazes, palette: base, cheer: crowdNow.cheer, now, mood: crowdNow.mood,
    boo: reduceMotion.matches ? undefined : crowdNow.boo,
    jolt: reduceMotion.matches ? 0 : shockJolt(view.shake), bombDuck: reduceMotion.matches ? undefined : bombDuck
  };
  if (leftStands !== rightStands) {
    for (const [side, span] of halves) {
      const facts = backdrops[side];
      const auction = facts?.id === 'vault';
      drawStands(ctx, stands, { ...standOptions, span,
        scenery: backdropScenery(backdrops, side), trim: backdropTrim(backdrops, side),
        palette: side === 'left' ? leftStands : rightStands, peoplePalette: backdropCrowdPalette(facts),
        structure: auction ? auctionStandsStructure : facts?.style });
    }
  } else {
    drawStands(ctx, stands, { ...standOptions,
      scenery: backdrops ? backdropScenery(backdrops) : undefined, trim: backdrops ? backdropTrim(backdrops) : undefined,
      palette: leftStands, peoplePalette: backdropCrowdPalette(backdrops?.left),
      structure: leftAuction ? auctionStandsStructure : leftStyle });
  }
  if (backdrops) backdropFront(backdrops);
  if (bombWash) {
    const left = liveBomb.x < center ? 0 : center;
    const red = ctx.createLinearGradient(0, 0, 0, floor);
    red.addColorStop(0, '#d334337f');
    red.addColorStop(0.43, '#d33433');
    ctx.save();
    ctx.fillStyle = red;
    ctx.globalAlpha = 0.14 + 0.08 * (1 - clamp(view.bomb.fuse / 2.4, 0, 1));
    ctx.fillRect(left, 0, center, floor);
    ctx.restore();
  }
  startConfetti(view);
  const leftCourt = leftStyle ?? base;
  const rightCourt = rightStyle ?? base;
  const leftColor = leftCourt.line;
  const rightColor = rightCourt.line;
  ctx.fillStyle = leftColor;
  ctx.fillRect(leftLine, floor, center - leftLine, 8);
  ctx.fillStyle = rightColor;
  ctx.fillRect(center, floor, rightLine - center, 8);
  if (view.trampoline) drawTrampoline(view.trampoline, leftColor, rightColor);

  ctx.fillStyle = leftCourt === rightCourt ? leftCourt.net :
    leftCourt === base ? mix(base.net, rightCourt.net, 0.32) :
      rightCourt === base ? mix(base.net, leftCourt.net, 0.32) : mix(leftCourt.net, rightCourt.net, 0.5);
  // NET CORD: the tape dips and shivers for a moment where the shuttle clipped it.
  const wobble = reduceMotion.matches ? 0 : view.cord?.wobble ?? 0;
  const dip = wobble * Math.abs(Math.sin(wobble * 26)) * 5;
  ctx.fillRect(center - 2, top + dip, 4, floor - top - dip);
  ctx.fillRect(center - 9, top + dip, 18, 4);
  ctx.fillStyle = '#f7f6e9';
  for (const x of [leftLine, center, rightLine]) ctx.fillRect(x - 2, floor, 4, 8);
}

// The backgrounds on each half of the court (the app only): mine on my half, the opponent's on theirs (the plain stadium when they
// have none, as the CPU does). Each reads the score from its own player's side.
const backdropRuntime = { left: {}, right: {} };
let opponentLook;   // What the other player has on: background, sound, racket and its colour.
function sendAppLook() {
  if (portal === 'app' && closet) send({ type: 'look', background: closet.background, sound: closet.sound, racket: closet.equipped, colour: closet.colour(closet.equipped) ?? null });
}
function backdropSides(view) {
  if (portal !== 'app' || !closet) return undefined;
  const online = mode === 'online';
  const mine = online ? localSide : 'left';
  const own = closet.background;
  const score = view.score ?? { left: 0, right: 0 };
  const t = performance.now() / 1000;
  const make = (side, id, from = side, display = true) => (id && backdropIds.includes(id) ? {
    id, t, lead: score[from] - score[from === 'left' ? 'right' : 'left'], state: backdropRuntime[from], reduced: reduceMotion.matches,
    half: side === 'left' ? 0 : 1, scoreSide: from, width, floor, display, style: gamePaletteForBackdrop(id)
  } : undefined);
  if (!online) {
    // One sky over the whole court (my score decides the weather); local two-player keeps a sky for each half.
    if (duo) return make('left', own) ? { split: true, left: make('left', own), right: make('right', own), fans: 'half' } : undefined;
    const left = make('left', own);
    return left ? { split: false, left, right: make('right', own, 'left', false), fans: 'left' } : undefined;
  }
  const other = opponentLook?.background;
  const sides = { split: true, fans: 'half', left: make('left', mine === 'left' ? own : other), right: make('right', mine === 'right' ? own : other) };
  return sides.left || sides.right ? sides : undefined;
}
// The scenery inside the stands: each half has its own.
const backdropScenery = (sides, only) => c => {
  for (const [name, [from, to]] of [['left', [0, center]], ['right', [center, width]]]) {
    if (only && name !== only) continue;
    const facts = sides[name];
    if (!facts) continue;
    c.save();
    c.beginPath();
    c.rect(from, 0, to - from, standsBottom);
    c.clip();
    drawBackdrop(c, facts.id, { ...facts, span: [from, to] }, 'scenery');
    c.restore();
  }
};
// What a background draws in front of the stands and over the court's top, underneath the rackets and shuttle.
const halves = [['left', [0, center]], ['right', [center, width]]];
function backdropStandsPalette(facts, fallback = palette) {
  if (facts?.id === 'vault') return auctionStandsPalette;
  if (facts?.id === 'night-platform') return platformStandsPalette;
  if (facts?.id === christmasId) return christmasStandsPalette;
  return facts?.style ?? fallback;
}
function backdropCrowdPalette(facts) {
  if (facts?.id === christmasId) return christmasCrowdPalette;
  if (facts?.id === 'night-platform') return platformPalette;
}

function backdropFront(sides) {
  for (const [name, [from, to]] of halves) {
    const facts = sides[name];
    if (!facts) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(from, 0, to - from, height);
    ctx.clip();
    drawBackdrop(ctx, facts.id, { ...facts, span: [from, to] }, 'front');
    ctx.restore();
  }
}
const backdropSkip = sides => person => {
  const facts = sides[person.x < center ? 'left' : 'right'];
  if (facts?.id === 'vault') return auctionSeatHidden(person, facts);
  return person.row === 3 && !!facts && backdropHasFrontRow(facts.id);
};
const backdropSeating = sides => (c, person, gaze) => {
  const facts = sides[person.x < center ? 'left' : 'right'];
  if (facts?.cast?.get(person) === 'snowman') return drawBackdrop(c, facts.id, facts, 'seat', person, gaze);
};
const backdropRow = sides => (c, row) => {
  if (row !== 3) return;
  for (const [name, [from, to]] of halves) {
    const facts = sides[name];
    if (facts && backdropHasFrontRow(facts.id)) drawBackdrop(c, facts.id, { ...facts, span: [from, to] }, 'row');
  }
};
const backdropTrim = (sides, only) => (c, kind, top, h) => {
  for (const [name, [from, to]] of halves) {
    if (only && name !== only) continue;
    const facts = sides[name];
    if (!facts) continue;
    c.save();
    c.beginPath(); c.rect(from, 0, to - from, 180); c.clip();
    drawBackdrop(c, facts.id, { ...facts, span: [from, to], trim: { kind, top, h } }, 'trim');
    c.restore();
  }
};
const backdropFan = (sides, here, facts, person) =>
  facts.id === 'weather' || person.team === (sides.fans === 'half' ? here : sides.fans) ||
  facts.bidders?.includes(person) || facts.detectives?.includes(person) || facts.cast?.has(person);
const backdropDressing = sides => person => {
  const here = person.x < center ? 'left' : 'right';
  const facts = sides[here];
  return facts && backdropFan(sides, here, facts, person) ? backdropDress(facts.id, person, facts) : undefined;
};
const backdropArmUp = sides => person => {
  const here = person.x < center ? 'left' : 'right';
  const facts = sides[here];
  return facts ? backdropArm(facts.id, person, facts) : 0;
};
const backdropAdorn = sides => (c, person, gaze, tones) => {
  const here = person.x < center ? 'left' : 'right';
  const facts = sides[here];
  if (facts && backdropFan(sides, here, facts, person)) drawBackdrop(c, facts.id, facts, 'adorn', person, gaze, tones);
};

// TRAMPOLINE: each half of the floor swells into a dome; where the shuttle landed it dents in, then springs back.
function drawTrampoline({ swell, press }, leftColor, rightColor) {
  const dent = press ? trampolineDent(press.age) : 0;
  const surface = x => floor - trampolineLift(x, swell) +
    (press ? dent * Math.exp(-(((x - press.x) / 55) ** 2)) : 0);
  for (const [from, to, color] of [[leftLine, center - 8, leftColor], [center + 8, rightLine, rightColor]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(from, floor + 8);
    for (let x = from; x <= to; x += 5) ctx.lineTo(x, surface(x));
    ctx.lineTo(to, surface(to));
    ctx.lineTo(to, floor + 8);
    ctx.closePath();
    ctx.fill();
  }
}

// BUMPER: a fixed round post that grows in, with a ring (like the one at a racket hit) when the shuttle bounces off.
function drawBumper({ x, y, r, size, ring }) {
  const radius = r * size;
  if (radius <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = palette.ink;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.6, 0, Math.PI * 2);
  ctx.strokeStyle = palette.court;
  ctx.lineWidth = 3;
  ctx.stroke();
  if (ring > 0) {
    ctx.beginPath();
    ctx.arc(x, y, radius + 4 + (1 - ring) * 36, 0, Math.PI * 2);
    ctx.globalAlpha = ring;
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

// DECOY: the fakes look exactly like the real shuttle; a burst is a thin ring and a few shards.
function drawDecoys(view, alpha = 1) {
  for (const decoy of view.decoys ?? []) {
    ctx.save();
    drawShuttle({ flash: 0, phase: 'live', shuttle: decoy, frozen: false }, alpha);
    ctx.restore();
  }
}

function drawPops(pops) {
  ctx.save();
  ctx.strokeStyle = palette.ink;
  ctx.lineCap = 'round';
  for (const pop of pops) {
    const t = pop.progress;
    ctx.globalAlpha = 1 - t;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pop.x, pop.y, 10 + t * 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const angle = pop.angle + k * Math.PI / 4;
      ctx.moveTo(pop.x + Math.cos(angle) * (8 + t * 26), pop.y + Math.sin(angle) * (8 + t * 26));
      ctx.lineTo(pop.x + Math.cos(angle) * (16 + t * 40), pop.y + Math.sin(angle) * (16 + t * 40));
    }
    ctx.stroke();
  }
  ctx.restore();
}

function draw(view, scenery = false) {
  drawnView = view;
  if (!scenery) noteSkinScore(view);
  const flipCourt = !scenery && mirrored();
  ctx.clearRect(0, 0, width, height);
  bleed.length = 0;
  overlayFx = {};
  beyondCourt = [];
  if (portal === 'app' && !scenery) view = appShuttles(view);
  ctx.save();
  viewTransform(ctx, view, flipCourt);
  drawCourt(view, flipCourt);
  if (view.force?.type === 'wind') drawWind(view.force);
  const front = portal === 'app' && frontCtx;
  if (front) {
    // the background's weather goes into the court canvas here, under the rackets; the screen's side strips keep their own layer
    drawBackdropLayer();
    intoCourt();
    ctx.restore();
    frontCtx.save();
    frontCtx.setTransform(1, 0, 0, 1, 0, 0);
    frontCtx.clearRect(0, 0, frontCanvas.width, frontCanvas.height);
    frontCtx.restore();
    // The menu demo: its shuttle flies above the court's top edge too, where a background's layer would cover it. Raised to
    // that layer it stays in sight, still under the menu and its panels. (A match draws that part again: see beyondCourt.)
    const level = scenery ? '1' : '';
    if (frontCanvas.style.zIndex !== level) frontCanvas.style.zIndex = level;
    ctx = frontCtx;
    ctx.save();
    viewTransform(ctx, view, flipCourt);
  }
  if (view.phase !== 'ready') {
    if (scenery) ctx.globalAlpha = demoAlpha.racket;
    if (view.turn && !scenery) drawDoublesRackets(view);
    else {
      const other = localSide === 'left' ? 'right' : 'left';
      if (view[other]) drawRacket(view[other], '#cf936b99', '#774935', scenery ? undefined : other);
      // Online matches draw the locally predicted racket; a quick-match CPU game (which also
      // has a connection open while waiting) draws the game's own racket.
      const ownRacket = mode === 'online' && !scenery ? localRacket : view[localSide];
      if (ownRacket && view.phase !== 'finished') drawRacket(ownRacket, '#a9d67877', palette.ink, scenery ? undefined : localSide);
    }
    if (view.bumper) drawBumper(view.bumper);
    if (view.bomb && view.shuttle) {
      // The next serve's bomb waits pale at its spot, growing in.
      const grow = view.bomb.waiting ? view.shuttle.scale : undefined;
      ctx.save();
      if (grow !== undefined && grow < 1) {
        ctx.translate(view.shuttle.x, view.shuttle.y);
        ctx.scale(Math.max(grow, 0.001), Math.max(grow, 0.001));
        ctx.translate(-view.shuttle.x, -view.shuttle.y);
      }
      if (view.bomb.waiting) ctx.globalAlpha *= view.shuttleAlpha ?? 1;
      drawBomb(view.shuttle, view.bomb);
      ctx.restore();
    }
    else if (view.shuttles) {
      // Between twin-shuttle rounds the two waiting shuttles are pale; one may be growing in at its serve spot.
      for (const shuttle of view.shuttles) {
        const grow = shuttle.scale;
        if (grow !== undefined && grow < 1) {
          ctx.save();
          ctx.translate(shuttle.x, shuttle.y);
          ctx.scale(Math.max(grow, 0.001), Math.max(grow, 0.001));
          ctx.translate(-shuttle.x, -shuttle.y);
        }
        drawShuttle({ shuttle, phase: view.phase, flash: shuttle.flash ?? 0 }, shuttle.alpha ?? 1);
        if (grow !== undefined && grow < 1) ctx.restore();
      }
      if (view.settledShuttle) drawShuttle({ shuttle: view.settledShuttle, phase: view.phase, flash: 0 });
    } else if (view.shuttle) {
      // A shuttle that flew off the screen grows in at the next serve spot.
      const grow = view.shuttle.scale;
      if (grow !== undefined && grow < 1) {
        ctx.save();
        ctx.translate(view.shuttle.x, view.shuttle.y);
        ctx.scale(Math.max(grow, 0.001), Math.max(grow, 0.001));
        ctx.translate(-view.shuttle.x, -view.shuttle.y);
      }
      // Between points the shuttle sliding or growing in is drawn plain (it turns into the next serve's shape on the way).
      if (view.hot && view.phase !== 'between') drawBurningShuttle(view);
      else drawShuttle(view, (scenery ? demoAlpha.bird : 1) * (view.shuttleAlpha ?? 1));
      if (grow !== undefined && grow < 1) ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (const one of view.flying ?? []) drawFlying(one);
    if (portal === 'app' && !scenery) {
      const shown = view;
      for (const one of view.flying ?? []) if (outsideCourt(one.shuttle, 90)) beyondCourt.push({ flip: flipCourt, draw: () => drawFlying(one) });
      if (shown.bomb && shown.shuttle) {
        if (outsideCourt(shown.shuttle)) beyondCourt.push({ flip: flipCourt, draw: () => drawBomb(shown.shuttle, shown.bomb) });
      } else if (shown.hot && shown.shuttle && shown.phase !== 'between') {
        // HOT POTATO: past the court's edge it keeps burning (the same flame, drawn on beside the court).
        if (outsideCourt(shown.shuttle, 90)) beyondCourt.push({ flip: flipCourt, draw: () => drawBurningShuttle({ ...shown, flash: 0 }) });
      } else for (const shuttle of shown.shuttles ?? [shown.shuttle]) {
        if (outsideCourt(shuttle)) beyondCourt.push({ flip: flipCourt, draw: () => drawShuttle({ shuttle, phase: shown.phase, flash: 0 }, shown.shuttles ? shuttle.alpha ?? 1 : shown.shuttleAlpha ?? 1) });
      }
    }
    if (view.shuttleClash) {
      const { x, y, age } = view.shuttleClash;
      ctx.save();
      ctx.globalAlpha = 0.7 * (1 - age / 0.22);
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, reduceMotion.matches ? 14 : 7 + age * 74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (view.bombBurst) drawBombBurst(view.bombBurst);
    drawDecoys(view);
    if (view.pops) drawPops(view.pops);
    if (!scenery) {
      drawDust();
      drawConfetti();
      drawHint(view);
    }
  }
  ctx.restore();
  ctx = courtCtx;
  // The app lays the shock veil and the bomb wash over the whole screen (the strips beside the court too), from drawOverlay.
  if (view.shake && !reduceMotion.matches && portal === 'app') overlayFx.veil = shockFlicker(view.shake);
  if (view.shake && !reduceMotion.matches && portal !== 'app') {
    const veil = shockFlicker(view.shake);
    for (const [color, alpha] of [['#0b1410', veil.dark], ['#ffffff', veil.light]]) {
      if (alpha <= 0) continue;
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.globalAlpha = 1;
  }
  if (!front) drawBackdropLayer();
  drawOverlay();
}

function drawDust() {
  if (!dust.length) return;
  const now = performance.now();
  ctx.save();
  ctx.fillStyle = palette.ink;
  dust = dust.filter(speck => {
    const at = dustAt(speck, now);
    if (!at) return false;
    ctx.globalAlpha = 0.7 * at.alpha;
    ctx.fillRect(at.x - at.size / 2, at.y - at.size, at.size, at.size);
    return true;
  });
  ctx.restore();
}

// First visit only: a faint "Move to hit" over the player's half until their first hit.
function drawHint(view) {
  if (duo || !hint.shown || !juice.hint || !['starting', 'live', 'between'].includes(view.phase)) return;
  let alpha = 0.35;
  if (hint.fading !== undefined) {
    const t = (performance.now() - hint.fading) / juiceTiming.hintFadeMs;
    if (t >= 1) {
      hint.shown = false;
      return;
    }
    alpha *= 1 - t;
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = palette.ink;
  ctx.font = '650 26px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.translate(localSide === 'left' ? center / 2 : center * 1.5, floor * 0.42);
  // Words read the right way round on a mirrored court.
  if (mirrored()) ctx.scale(-1, 1);
  ctx.fillText('Move to hit', 0, 0);
  ctx.restore();
}

function playJuice(events, time, side) {
  for (const event of events) {
    if (event.type === 'hit') {
      squashes[event.side] = { start: time, angle: event.angle };
      if (event.side === side && hint.shown && hint.fading === undefined) {
        hint.fading = time;
        markHintSeen(storage);
      }
    } else if (event.type === 'land' && moving('dust')) {
      dust.push(...makeDust(event.x, time));
    } else if (event.type === 'score' && moving('scorePop')) {
      const pop = [{ scale: 1.18 }, { scale: 1 }];
      if (duo || event.side === side) scoreboard.animate?.(pop, { duration: juiceTiming.popMs, easing: 'ease-out' });
      // The upright app shows one number per side: the one that just went up pops, whoever won the point.
      const shown = mirrored() ? (event.side === 'left' ? 'right' : 'left') : event.side;
      if (sideScores && !sideScores.board.hidden) sideScores[shown]?.animate?.(pop, { duration: juiceTiming.popMs, easing: 'ease-out' });
    }
  }
}

// Your connection as 1-3 bars beside the sound button, always shown. Nothing else is shown until you hover
// over the bars (mouse) or tap them (touch, 2.5 seconds): then "42 ms (Good)", the round trip and a word for it.
const linkQuality = createLinkQuality();
const forcedSignal = [1, 2, 3].includes(Number(testParams.get('signal'))) ? Number(testParams.get('signal')) : 0;
let linkNumberUntil = 0;
let linkFrames = { frames: 0, starved: 0 };
let linkHover = false;
const linkView = document.querySelector('#link-own');

function showLinkBars() {
  // Always on screen. Online it is your measured connection; in a CPU game or a menu nothing travels over the
  // network, so it simply shows full bars.
  const online = mode === 'online';
  const known = online && linkQuality.known;
  const level = online ? (known ? String(linkQuality.level) : '') : '3';
  const details = (online ? known : true) && (linkHover || performance.now() < linkNumberUntil);
  const text = !details ? '' : online ? linkQuality.rtt + ' ms (' + ['', 'Poor', 'Fair', 'Good'][linkQuality.level] + ')' : 'Offline (Good)';
  // The app shows the bars only in an online match: nothing travels in a CPU game, and the menu column stays tidy.
  if (portal === 'app') linkView.hidden = !online;
  if (linkView.dataset.level !== level) linkView.dataset.level = level;
  const word = linkView.querySelector('b');
  if (word.textContent !== text) word.textContent = text;
}
linkView.addEventListener('pointerenter', event => { linkHover = event.pointerType === 'mouse'; });
linkView.addEventListener('pointerleave', () => { linkHover = false; });
linkView.addEventListener('pointerdown', () => { linkNumberUntil = performance.now() + 2500; });

let stands;
let standsScore = -1;
let confetti, confettiSide, christmasGifts;
// A new crowd for every match: the score going back down means a new one began.
// The deeper into the stages, the fuller the stands: nearly empty for stage 1, packed from the bosses on. (Practice
// matches keep their random crowd.)
const stageCrowd = id => Math.min(1, 0.12 + 0.88 * (id - 1) / 19);
function standsFor(view) {
  const total = view.score ? view.score.left + view.score.right : 0;
  if (!stands || total < standsScore) stands = makeStands(undefined, selectedStage ? (selectedStage.daily ? 0.85 : stageCrowd(selectedStage.id)) : undefined);
  standsScore = total;
  return stands;
}

// The crowd as of this frame (crowd.js): who cheers, who is standing, how the effect running affects them.
const crowd = createCrowd();
const bombCrowdMotion = createBombCrowdMotion();
let crowdNow = { cues: [], mood: undefined };

// At the end of a match, confetti drifts down over the winner's side.
function startConfetti(view) {
  if (view.phase === 'finished' && view.winner) {
    if (confetti || christmasGifts || reduceMotion.matches) return;
    const now = performance.now();
    const backdrop = overlayFx.backdrops?.[view.winner];
    confettiSide = view.winner;
    if (backdrop?.id === christmasId && backdrop.scoreSide === view.winner) {
      christmasGifts = launchChristmasGifts(view.winner, now);
    } else {
      confetti = launchConfetti(view.winner, now);
    }
  } else if (view.phase !== 'finished') {
    confetti = undefined;
    christmasGifts = undefined;
  }
}

function drawConfetti() {
  const now = performance.now();
  if (christmasGifts) return drawChristmasGifts(ctx, christmasGifts, now);
  const pieces = confettiAt(confetti, now);
  if (!pieces) return;
  const colorOf = color => color === 'ink' ? palette.ink : color === 'net' ? palette.net : color === 'line' ? palette.line : color;
  const winnerBackdrop = overlayFx.backdrops?.[confettiSide];
  ctx.save();
  for (const piece of pieces) {
    ctx.fillStyle = colorOf(piece.color);
    ctx.globalAlpha = piece.alpha * 0.9;
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.angle);
    ctx.scale(piece.width, 1);
    if (winnerBackdrop?.id === 'night-platform' && winnerBackdrop.scoreSide === confettiSide) {
      drawPlatformTicket(ctx, piece.size);
    } else if (winnerBackdrop?.id === 'vault') {
      // the vault background: banknotes and coins fall instead of confetti
      if (Math.round(piece.size * 10) % 3) {
        ctx.fillStyle = '#6fa175';
        ctx.fillRect(-piece.size * 1.1, -piece.size * 0.55, piece.size * 2.2, piece.size * 1.1);
        ctx.fillStyle = '#a9cfa9';
        ctx.beginPath(); ctx.arc(0, 0, piece.size * 0.28, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#e6bc44';
        ctx.beginPath(); ctx.arc(0, 0, piece.size * 0.7, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -piece.size * 1.2);
      ctx.lineTo(piece.size * 0.8, 0);
      ctx.lineTo(0, piece.size * 1.2);
      ctx.lineTo(-piece.size * 0.8, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

// GUST: faint streaks flowing the way the wind blows (still and fainter with reduced motion).
const streaks = Array.from({ length: 30 }, (_, i) => ({
  lane: (i * 0.618034) % 1, offset: (i * 0.381966 + 0.13) % 1, length: 36 + (i * 37) % 70, speed: 0.55 + ((i * 13) % 10) / 12
}));
function drawWind(force) {
  const { strength } = forceAt(force);
  if (!strength) return;
  const still = reduceMotion.matches;
  const clock = still ? 0 : performance.now() / 1000;
  const vertical = force.y !== 0;
  const sign = Math.sign(vertical ? force.y : force.x);
  ctx.save();
  ctx.globalAlpha = (still ? 0.08 : 0.2) * strength;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const streak of streaks) {
    const along = (((streak.offset + clock * streak.speed * 0.8 * sign) % 1) + 1) % 1;
    if (vertical) {
      const x = streak.lane * width;
      const y = along * (floor + 120) - 60;
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - sign * streak.length);
    } else {
      const y = streak.lane * floor;
      const x = along * (width + 160) - 80;
      ctx.moveTo(x, y);
      ctx.lineTo(x - sign * streak.length, y);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawBomb({ x, y, size, angle }, { fuse, lit, remaining }) {
  const still = reduceMotion.matches;
  const urgent = lit && fuse <= 2.4;
  const glow = urgent && (still || Math.sin(fuse * (26 - 6 * fuse)) > 0);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = glow ? '#a82f23' : palette.ink;
  ctx.beginPath();
  ctx.arc(0, 0, size, 0, Math.PI * 2);
  ctx.fill();

  // Draw the unburnt section of the quadratic curve and put the ember on its moving tip.
  const t = 0.1 + 0.9 * remaining;
  const root = -size;
  const controlX = 6 * t;
  const controlY = root - 22 * t;
  const tipX = (1 - t) * controlX + t * (6 + 12 * t);
  const tipY = (1 - t) * controlY + t * (root - 22 + 7 * t);
  ctx.fillStyle = palette.net;
  ctx.fillRect(-4, root - 3, 8, 6);
  ctx.strokeStyle = '#825727';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, root);
  ctx.quadraticCurveTo(controlX, controlY, tipX, tipY);
  ctx.stroke();
  if (lit) {
    const flicker = still ? 0.5 : 0.5 + 0.5 * Math.sin(fuse * 44);
    ctx.fillStyle = '#eb6027';
    ctx.beginPath();
    ctx.arc(tipX, tipY, 4 + flicker * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffdc75';
    ctx.beginPath();
    ctx.arc(tipX, tipY, 2.2, 0, Math.PI * 2);
    ctx.fill();
    if (!still) {
      for (let i = 0; i < 3; i++) {
        const distance = 5 + ((fuse * 28 + i * 3) % 8);
        const direction = fuse * 8 + i * 2.1;
        ctx.fillRect(tipX + Math.cos(direction) * distance, tipY + Math.sin(direction) * distance, 2, 2);
      }
    }
  }
  ctx.restore();
}

function drawBombBurst({ x, y, age }) {
  const life = Math.max(0, 1 - age / 0.57);
  const radius = reduceMotion.matches ? 46 : 18 + (1 - life) * 76;
  ctx.save();
  ctx.globalAlpha = life;
  ctx.fillStyle = '#c54720';
  ctx.strokeStyle = '#be5829';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 7; i++) {
    const angle = i * 2 * Math.PI / 7;
    ctx.beginPath();
    ctx.arc(x + Math.cos(angle) * radius * 0.82, y + Math.sin(angle) * radius * 0.82, 3 + life * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// HOT POTATO. The way the bird is flying comes from where it was last drawn, so any view (local or sent) will do.
let hotTrail;
function drawBurningShuttle({ shuttle, hot, flash, phase }) {
  const now = performance.now() / 1000;
  const elapsed = hotTrail ? now - hotTrail.time : 0;
  if (!hotTrail || elapsed > 0.25 || hotTrail.flight !== shuttle.flight) hotTrail = { x: shuttle.x, y: shuttle.y, time: now, vx: 0, vy: 0, flight: shuttle.flight };
  else if (elapsed > 1 / 240) {
    hotTrail = { x: shuttle.x, y: shuttle.y, time: now, vx: (shuttle.x - hotTrail.x) / elapsed, vy: (shuttle.y - hotTrail.y) / elapsed, flight: shuttle.flight };
  }
  if (flash > 0 && phase === 'live') {
    ctx.beginPath();
    ctx.arc(shuttle.x, shuttle.y, 26 + (0.22 - flash) * 105, 0, Math.PI * 2);
    ctx.globalAlpha = flash / 0.22;
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Reduced motion: the colour still tells the heat, without the flicker.
  drawHotShuttle(ctx, { x: shuttle.x, y: shuttle.y, rings: shuttleOutline(shuttle), size: shuttle.size, vx: hotTrail.vx, vy: hotTrail.vy,
    // Always alight: from a middling flame up to the hottest as one side keeps it.
    heat: 0.46 + 0.54 * hot.heat, t: reduceMotion.matches ? 0 : now, ink: palette.ink });
}

function drawShuttle({ flash, phase, shuttle, frozen }, alpha = 1) {
  if (flash > 0 && phase === 'live') {
    ctx.beginPath();
    ctx.arc(shuttle.x, shuttle.y, 26 + (0.22 - flash) * 105, 0, Math.PI * 2);
    ctx.globalAlpha = alpha * flash / 0.22;
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = alpha;
  }
  // Sliding to the next serve: the old shuttle turns into the next one on the way.
  const layers = shuttle.morph ? morphOutline(shuttle.morph.from, shuttle, shuttle.morph.t) : [{ rings: shuttleOutline(shuttle), alpha: 1 }];
  // The pale shuttle waiting for the serve gets a thin court-coloured rim, so it still shows over a background's dark ceiling or crowd.
  const waiting = (phase === 'between' || phase === 'starting') && alpha < 1;
  // So does one that flies above the court in front of a background's dark wall: the rim comes in as it leaves the top edge.
  const high = portal === 'app' && overlayFx.backdrops ? Math.min(1, Math.max(0, (20 - shuttle.y) / 40)) : 0;
  const rim = waiting ? 0.85 : 0.85 * alpha * high;
  for (const layer of layers) {
    ctx.beginPath();
    for (const ring of layer.rings) {
      ring.forEach((point, index) => {
        const x = shuttle.x + point.x;
        const y = shuttle.y + point.y;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
    }
    // FREEZE: the shuttle fades to a paler version of its own colour, in keeping with the palette.
    if (rim > 0) {
      ctx.globalAlpha = rim * layer.alpha;
      ctx.strokeStyle = palette.court;
      ctx.lineWidth = waiting ? 2.5 : 5;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.globalAlpha = (frozen ? alpha * 0.4 : alpha) * layer.alpha;
    ctx.fillStyle = shuttle.color ?? (phase === 'live' ? palette.ink : palette.net);
    ctx.fill('evenodd');
  }
}

let lastFrameErrorAt = -Infinity;
// ?maxfps=20 plays at a slow machine's frame rate (for reproducing what only happens there).
const maxFps = Math.min(240, Math.max(8, Number(testParams.get('maxfps')) || 0)) * (testParams.get('maxfps') ? 1 : 0);
let lastThrottle = -Infinity;
function frame(time) {
  if (maxFps && time - lastThrottle < 1000 / maxFps - 2) {
    requestAnimationFrame(frame);
    return;
  }
  lastThrottle = time;
  // The app held upright: the court can move without changing size (the safe areas arrive after the first frame, the screen
  // turns), and the page's bands and the stands' rails are painted around where it is.
  if (portal === 'app' && courtBounds && court.getBoundingClientRect().top !== courtBounds.top) resize();
  try {
    advanceFrame(time);
  } catch (error) {
    // A failed draw may leave canvas transforms/clip state on the stack.
    lastFrame = undefined;
    accumulator = 0;
    if (time - lastFrameErrorAt >= 5000) {
      console.error('Odd Birdle frame failed', { mode, phase: stage.dataset.phase }, error);
      reportAppError(error, 'frame:' + placeOf(error));
      lastFrameErrorAt = time;
    }
    resize();
  } finally {
    requestAnimationFrame(frame);
  }
}

function advanceFrame(time) {
  // Freeze only this client's presentation. Online snapshots keep arriving;
  // resuming jumps to the current server state instead of replaying a backlog.
  if (gamePaused) {
    lastFrame = undefined;
    accumulator = 0;
    frameMeter?.reset();
    return;
  }
  const workStart = frameMeter ? performance.now() : 0;
  // On a mirrored CPU court the shuttle shapes are built back to front so they look right and hit as they look.
  setMirroredShapes(mirrored());
  if (debugNet) netDebug.frames.push(time);
  if (mode === 'online') netMeter.frame(time);
  const scenery = demoShowing();
  if (stageIntroRemaining > 0 && lastFrame !== undefined && !gamePaused) {
    stageIntroRemaining = Math.max(0, stageIntroRemaining - Math.min((time - lastFrame) / 1000, 0.05));
    if (!stageIntroRemaining) { stageIntro.hidden = true; accumulator = 0; flagYou(); }
  }
  if ((mode === 'solo' || scenery) && lastFrame !== undefined && !gamePaused && !(guideHold && !scenery) && !stageIntroRemaining) {
    accumulator += Math.min((time - lastFrame) / 1000, 0.05);
    while (accumulator >= step) {
      if (scenery) demo.advance(step);
      else solo.simulate(step);
      accumulator -= step;
    }
  }
  lastFrame = time;
  const view = mode === 'online' ? playback.at(time) ?? currentView() : currentView();
  if (view.frozen) {
    prediction = undefined;
    localOverlap = false;
  }
  if (view.frozen && localRacket) Object.assign(localRacket, { vx: 0, vy: 0 });
  displayedFrozen = view.frozen;
  displayedSupport = view.support;
  displayedShuttle = view.phase === 'live' && !view.frozen ? view.shuttle : undefined;
  if (mode === 'online' && localRacket && view.phase === 'live' && !view.frozen) {
    const hit = predictContact(localRacket, localRacket, contactMotion(localRacket, time), time);
    if (hit || time - lastHold >= 45) {
      lastHold = time;
      send({ type: 'hold', seenTime: hit ? hitSeenTime : playback.displayedTime, time });
    }
  }
  lastShown = mode === 'online' && displayedShuttle ? { shuttle: displayedShuttle, time: playback.displayedTime } : undefined;
  noteFinish(view);
  if (quick.on) {
    if (mode === 'online' && view.phase === 'finished') quick.finished = true;
    if (quick.found && mode === 'online' && view.phase === 'live') {
      quick.found = undefined;
      track('quick_match_start');
    }
    showQueueStatus();
  }
  setPlaying((mode === 'solo' || mode === 'online') && view.phase !== 'finished');
  const demoView = scenery ? demo.view() : undefined;
  // Effect names from the demo show on the plain menus, not over codes or messages.
  const demoBanner = demoView && mode === 'menu' && !lobbyMessage.textContent;
  updateHud(demoBanner ? { ...view, eventText: demoView.eventText, eventWind: demoView.eventWind } : view);
  showLinkBars();
  let drawing = mode === 'online' ? predictedView(view, time) : view;
  // Windy Day: a quiet wind bed runs under the whole stage.
  sound.setBed('wind', mode === 'solo' && selectedStage?.rules.permanent === 'wind' && !stageIntroRemaining && !gamePaused && view.phase !== 'finished');
  if ((mode === 'solo' || mode === 'online') && !stageIntroRemaining) {
    const ownSide = mode === 'online' ? localSide : 'left';
    for (const cue of soundCues.cues(drawing, time, ownSide, duo)) {
      sound.play(cue, Boolean(view.shuttleCalls) &&
        (cue.startsWith('shuttle') || cue === 'pointWon' || cue === 'pointLost' || cue === 'win' || cue === 'lose'),
      closet && matchSoundSample(cue, {
        localSide: ownSide, ownSound: closet.sound, opponentSound: mode === 'online' ? opponentLook?.sound : undefined,
        hitter: soundCues.hitter, hit: soundCues.hitIndex, shuttle: drawing.shuttle, mirrored: mirrored()
      }));
    }
  }
  const pose = drawing.shuttle;
  if (mode === 'online' && !view.frozen && pose && localRacket &&
      (pose.x < center ? 'left' : 'right') === localSide &&
      (view.support === localSide || (localOverlap && localRacket.vy < 0 && !isSwing(localRacket)))) {
    const y = supportedShuttleY(pose, localRacket, localRacket);
    if (y !== undefined) drawing = { ...drawing, shuttle: { ...pose, y } };
  }
  if (mode === 'solo' || mode === 'online') {
    const events = juiceTracker.update(drawing, time);
    const own = mode === 'solo' ? 'left' : localSide;
    playJuice(events, time, own);
    crowdNow = crowd.update(drawing, events, performance.now(), own);
    for (const cue of crowdNow.cues) sound.play(cue);
  } else if (scenery) {
    // The stands watch the demo match too: they cheer its points and stand up in its long rallies, without a sound.
    crowdNow = { ...crowd.update(demoView, demoJuice.update(demoView, time), performance.now(), 'left'), cues: [] };
  } else {
    juiceTracker.reset();
    demoJuice.reset();
    crowd.reset();
    crowdNow = { cues: [], mood: undefined };
  }
  if (scenery) draw(demoView, true);
  else draw(drawing);
  if (frameMeter) {
    if (gamePaused || document.hidden) frameMeter.reset();
    else frameMeter.record(time, performance.now() - workStart);
    if (time - lastFrameReport > 500) {
      lastFrameReport = time;
      const s = frameMeter.summary();
      frameReport.textContent = s
        ? `${s.fps.toFixed(0)} FPS | JS p95 ${s.workP95.toFixed(1)} ms | frame p95 ${s.gapP95.toFixed(1)} ms\n${window.top === window ? 'direct' : 'iframe'} | ${mode} | canvas ${court.width}×${court.height} | DPR ${devicePixelRatio}`
        : 'Measuring FPS…';
    }
  }
}

court.addEventListener('pointerenter', event => {
  if (event.pointerType === 'mouse') moveRacket(event);
});
court.addEventListener('pointermove', moveRacket);
court.addEventListener('pointerdown', moveRacket);
for (const type of ['pointerleave', 'pointercancel', 'lostpointercapture']) {
  court.addEventListener(type, event => {
    if (event.pointerType === 'mouse' && !racketIsTouch) setRacket(null);
  });
}
stage.addEventListener('click', event => {
  if (!gamePaused) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);
// ---- First game on a phone held on its side (the whole screen is the pad, nothing on screen says so): a short guide on a
// dimmed screen over the court, before the countdown. The countdown waits for it (5 s or SKIP). Upright phones have the
// pad with its own words, and the mouse needs none. ----
const guide = document.querySelector('#guide');
const guideSeconds = 5;
const guideKey = 'oddbirdle-guide-screen';
let guideOpen = false;
let guideHold = false;
let guideFinish;
document.querySelector('#guide-skip')?.addEventListener('click', () => guideFinish?.());
function closeGuide() {
  guideOpen = false;
  guideHold = false;
  if (guide) guide.hidden = true;
}
function guideBeforeCountdown(after) {
  const { sideGuide } = touchLayout({
    coarse: coarsePointer.matches, width: window.innerWidth, height: window.innerHeight, mode, landscapeOnly: sidewaysOnly()
  });
  let seen = !sideGuide || testParams.has('test') || !guide;
  try { seen ||= Boolean(localStorage.getItem(guideKey)); } catch { /* not remembered: show it */ }
  if (seen || guideOpen) return after?.();
  try { localStorage.setItem(guideKey, '1'); } catch { /* shown again next visit */ }
  guideOpen = true;
  guideHold = true;
  guide.hidden = false;
  // Restart the 5 s bar.
  const bar = document.querySelector('#guide-bar');
  bar.classList?.remove('run');
  void bar.offsetWidth;
  bar.classList?.add('run');
  const timer = setTimeout(() => guideFinish?.(), guideSeconds * 1000);
  guideFinish = () => {
    if (!guideOpen) return;
    clearTimeout(timer);
    closeGuide();
    // The countdown starts from where it stood.
    lastFrame = undefined;
    accumulator = 0;
    after?.();
  };
}

// Without ONLINE the menu is CPU only: no QUICK MATCH, rooms or codes.
if (!features.online) for (const id of ['#quick', '#create', '#join']) document.querySelector(id).hidden = true;
const createRoom = () => connect(appGrid ? { type: 'create', roomMode: appRoomMode } : { type: 'create' });
document.querySelector('#create').addEventListener('click', () =>
  portal === 'gamedistribution' ? afterMatchBreak(createRoom) : createRoom());
document.querySelector('#join').addEventListener('click', () => {
  setMode('join');
  codeInput.focus();
});
// Both app menus use the same remembered CPU level.
const cpuLevels = [undefined, 1, 2, 3, 4, 5];
const appCpuLevels = appMenuAvailable ? byId('app-cpu-levels').querySelectorAll('[data-app-cpu-level]') : [];
function showCpuLevel() {
  const name = selectedCpuLevel ?? 'RANDOM';
  cpuLevelButton.textContent = 'LV ' + name;
  cpuLevelButton.setAttribute('aria-label', `CPU level: ${String(name).toLowerCase()}. Change level`);
  for (const button of appCpuLevels) {
    button.setAttribute('aria-pressed', String(button.dataset.appCpuLevel === String(selectedCpuLevel ?? 'random')));
  }
}
function chooseCpuLevel(level) {
  selectedCpuLevel = level;
  try {
    localStorage.setItem('oddbirdle-cpu-level', String(level ?? 'random'));
  } catch {
    // Remembered for this visit only.
  }
  showCpuLevel();
}
try {
  const saved = Number(localStorage.getItem('oddbirdle-cpu-level'));
  if (cpuLevels.includes(saved)) selectedCpuLevel = saved;
} catch {
  // Storage blocked: random level.
}
showCpuLevel();
cpuLevelButton.addEventListener('click', () => chooseCpuLevel(cpuLevels[(cpuLevels.indexOf(selectedCpuLevel) + 1) % cpuLevels.length]));
const cardStageIds = new Set([10, 16, 20, 21]);
const cardNames = canShareCard
  ? { ready: 'Share card', posting: 'Preparing…', posted: 'Shared', failed: 'Could not share, try again' }
  : { ready: 'Post card', posting: 'Posting…', posted: 'Posted', failed: 'Could not post, try again' };
function setCardState(state) {
  cardButton.dataset.state = state;
  cardButton.disabled = state === 'posting' || state === 'posted';
  cardButton.setAttribute('aria-label', cardNames[state]);
  cardButton.title = cardNames[state];
  cardLabel.textContent = cardNames[state].toUpperCase();
}

// Posts the full-time card as a comment from inside Reddit (the app's own server does the posting, as the player).
cardButton.addEventListener('click', async () => {
  const view = currentView();
  if (!view?.winner || cardButton.disabled) return;
  const cardStage = selectedStage;
  cardButton.disabled = true;
  setCardState('posting');
  try {
    const summary = matchStats.summary(view);
    const seed = Math.floor(Date.now() / 1000);
    const line = verdictFor(summary, seed);
    const user = redditName();
    const canvas = document.createElement('canvas');
    canvas.width = cardWidth; canvas.height = cardHeight;
    try { await document.fonts.load('650 40px "Space Grotesk"'); } catch { /* the card falls back to the system font */ }
    const dailyCard = cardStage?.daily && dailyResult ? {
      number: cardStage.number, key: cardStage.key, title: cardStage.name, seconds: dailyResult.seconds, attempt: dailyResult.attempt,
      attempts: cardStage.attempts, rank: dailyResult.rank, date: dailyResult.date,
      streak: streakOf([...(dailyState?.calendar ?? []), dailyResult.date], dailyResult.date)
    } : undefined;
    const label = cardStage && !cardStage.daily ? stageLabel(cardStage) : undefined;
    drawCard(canvas.getContext('2d'), { ...summary, palette, stageLabel: label,
      stageName: cardStage?.daily ? undefined : cardStage?.name, daily: dailyCard, line, seed, name: user ? 'u/' + user : '' });
    const text = dailyCard
      ? `DAILY #${dailyCard.number} ${dailyCard.date}: ${dailyCard.title}. CLEARED in ${dailyCard.seconds}s, #${dailyCard.rank} to clear today. ${line}`
      : `FULL-TIME ${summary.mine}:${summary.theirs} vs CPU Lv.${summary.cpuLevel}. ${label ? `${label}: ${cardStage.name}. ` : ''}${line}`;
    if (canShareCard) {
      // The phone app: the share sheet, as often as the player likes.
      const outcome = await shareCardImage({ canvas, text });
      setCardState(outcome === 'failed' ? 'failed' : 'ready');
      cardButton.disabled = false;
      return;
    }
    const response = await fetch('/api/card', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ image: canvas.toDataURL('image/jpeg', 0.9), ...(dailyCard ? { daily: true } : { text }) })
    });
    const result = await response.json();
    setCardState(result.ok || result.posted ? 'posted' : 'failed');
    cardButton.disabled = !!(result.ok || result.posted);
    if ((result.ok || result.posted) && dailyCard && dailyState) { dailyState.cardPosted = true; renderTeaser(); }
  } catch {
    setCardState('failed');
    cardButton.disabled = false;
  }
});

// Shows YOU over the player's half for a moment as a match starts.
let youFlagTimer;
function flagYou() {
  if (duo) return;
  touchEnd();
  touchRacket = undefined;
  youFlag.dataset.side = shownSide();
  youFlag.hidden = true;
  // Re-adding it restarts the fade.
  void youFlag.offsetWidth;
  youFlag.hidden = false;
  clearTimeout(youFlagTimer);
  youFlagTimer = setTimeout(() => { youFlag.hidden = true; }, 1800);
}

// Each CPU match puts the player on a random side (the ?test= pages keep the left).
function restartCpu() {
  stands = undefined; // a new crowd for the new match, sized for the stage
  if (duo) {
    // Two people: no CPU, no mirroring, each stays on their own side for every match (so nobody has to swap seats).
    cpuMirrored = false;
    setMirroredShapes(false);
    duoTouch.reset();
    solo = duoGame;
    duoOpening = duoOpening === undefined ? (Math.random() < 0.5 ? 'left' : 'right') : duoOpening === 'left' ? 'right' : 'left';
    duoGame.restart(3, undefined, null, { touchLimit: threeTouchLimit, openingSide: duoOpening });
    // Both rackets are on court from the start (each is moved by its own finger afterwards).
    for (const side of ['left', 'right']) duoGame.moveRacket(side, { ...duoTouch.down(-1, side === 'left' ? 0 : window.innerWidth, 0).racket, time: performance.now() });
    duoTouch.up(-1);
    return;
  }
  cpuMirrored = !testParams.has('test') && Math.random() < 0.5;
  // Before the restart, so the first serve's outline is already built for this court.
  setMirroredShapes(cpuMirrored);
  // Practice while waiting for QUICK MATCH: a plain match by the online rule (the tamer smash) against a CPU of a new random
  // level each time, whatever level the CPU menu remembers and whatever stage came before.
  const practice = quick.on;
  const rules = practice ? undefined : selectedStage?.rules ?? cpuMatchRules;
  const touchLimit = (portal === 'reddit' || portal === 'app') && (practice || !selectedStage?.daily) ? threeTouchLimit : undefined;
  solo = rules?.twinShuttles ? createTwinShuttleGame() : singles;
  // No level given: the game draws Lv.1 to 5 itself on every restart.
  solo.restart(3, practice ? undefined : rules?.cpuLevel ?? selectedCpuLevel, rules ?? null,
    { touchLimit, freePlayCpu: practice ? false : freePlayCpu, peopleSmash: practice });
}

function startCpu({ duo: twoPlayers = false, freePlay = false, rules } = {}) {
  freePlayCpu = freePlay;
  cpuMatchRules = rules;
  duo = twoPlayers;
  if (duo) duoOpening = undefined;
  matchStats.reset();
  restartCpu();
  accumulator = 0;
  setMode('solo');
  if (selectedStage) showStageIntro();
  else flagYou();
  finishedNoted = false;
  if (!duo) track('game_start', { mode: 'cpu', level: String(selectedCpuLevel ?? 'random') });
}
// 2 PLAYERS: the phone app only.
const duoButton = document.querySelector('#duo');
function startDuo() {
  return afterMatchBreak(() => {
    if (hostingAppRoom()) leave('', true);
    selectedStage = undefined;
    startCpu({ duo: true });
  });
}
if (portal === 'app') {
  duoButton.hidden = false;
  duoButton.addEventListener('click', startDuo);
}
document.querySelector('#cpu').addEventListener('click', () => afterMatchBreak(() => {
  const chosen = appGrid && mode === 'app-cpu' ? appCpuMode : 'normal';
  selectedStage = undefined;
  startCpu({ freePlay: !portal || portal === 'app', rules: chosen === 'bomb' ? bombRallyRules : chosen === 'hot' ? hotPotatoRules : undefined });
  guideBeforeCountdown();
}));

// What a stage is played to, said plainly: "FIRST TO 5", and the head start (or deficit) when there is one.
const goalText = challenge => {
  const { points, startScore } = challenge.rules;
  const behind = startScore && startScore.right > startScore.left ? ` · YOU START ${startScore.left}:${startScore.right}` : '';
  return `FIRST TO ${points}${behind}`;
};

// Stage UI is exclusive to Reddit. Random CPU matches remain available as practice.
const stageLabel = challenge => challenge.hidden ? 'SECRET STAGE' : 'STAGE ' + challenge.id;
let stageProgress;
let shownStages = [[], false];
function renderStages(cleared, online) {
  shownStages = [cleared, online];
  if (!stagesOn) return;
  const done = cleared.filter(id => id <= 20).length;
  const progress = `${done}/20`;
  stageCount.textContent = progress;
  if (appMenuAvailable) setText(byId('app-account-stages'), `${progress} CLEARED`);
  stageBar.style.width = `${done * 5}%`;
  stageProgressLabel.textContent = 'cleared';
  stageScore.title = online ? 'Saved to Reddit' : 'Saved on this device only';
  const buttons = visibleStages(cleared).map(challenge => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.stageId = challenge.id;
    const top = document.createElement('span'); top.className = 'stage-top';
    const number = document.createElement('span');
    number.className = challenge.hidden ? 'stage-number stage-secret' : 'stage-number';
    number.textContent = challenge.hidden ? stageLabel(challenge) : String(challenge.id).padStart(2, '0');
    const check = document.createElement('span'); check.className = 'stage-check';
    check.textContent = cleared.includes(challenge.id) ? '✓' : '';
    top.append(number, check);
    // What the first clear pays (the app's shop only).
    if (portal === 'app' && /\bshop\b/.test(document.documentElement.dataset.features ?? '') && Number.isInteger(challenge.id)) {
      const pay = document.createElement('span');
      pay.className = 'stage-coins';
      const amount = challenge.boss ? rewards.bossStage : rewards.stage;
      const paid = closet?.claimedStages.includes(challenge.id);
      if (paid) pay.dataset.claimed = '';
      pay.innerHTML = appIcon('coins') + (paid ? 'CLAIMED' : amount);
      pay.setAttribute('aria-label', paid ? `${amount} coins received` : `${amount} coins for the first clear`);
      top.append(pay);
    }
    if (cleared.includes(challenge.id)) button.dataset.cleared = '';
    if (challenge.boss) {
      button.dataset.boss = '';
      const tag = document.createElement('span'); tag.className = 'stage-boss'; tag.textContent = 'BOSS';
      top.insertBefore(tag, check);
    }
    const copy = document.createElement('span'); copy.className = 'stage-copy';
    const name = document.createElement('strong'); name.textContent = challenge.name;
    const description = document.createElement('span'); description.textContent = challenge.description;
    const goal = document.createElement('span'); goal.className = 'stage-goal'; goal.textContent = goalText(challenge).replace('YOU START', 'START');
    copy.append(name, description, goal);
    button.setAttribute('aria-label', `${stageLabel(challenge)}: ${challenge.name}. ${challenge.description} ${goalText(challenge).toLowerCase()}.${cleared.includes(challenge.id) ? ' Cleared.' : ''}`);
    button.append(top, copy);
    button.addEventListener('click', () => afterMatchBreak(() => {
      selectedStage = challenge;
      startCpu();
    }));
    return button;
  });
  const focused = document.activeElement?.dataset?.stageId;
  const scroll = stageList.scrollTop;
  stageList.replaceChildren(...buttons);
  stageList.scrollTop = scroll;
  if (focused) stageList.querySelector(`[data-stage-id="${focused}"]`)?.focus({ preventScroll: true });
  requestAnimationFrame(updateStageArrows);
}
// The stage that follows `challenge` among those the player can see (the hidden one appears once every other is cleared).
function nextStageAfter(challenge) {
  return visibleStages(stageProgress?.cleared ?? []).find(candidate => candidate.id > challenge.id);
}
nextStageButton.addEventListener('click', () => {
  const following = selectedStage && nextStageAfter(selectedStage);
  if (!following) return;
  afterMatchBreak(() => { selectedStage = following; startCpu(); });
});
function showStageIntro() {
  soundCues.reset();
  stageIntroRemaining = 1.8;
  stageIntroNumber.textContent = selectedStage.daily ? `DAILY #${selectedStage.number} · TRY ${selectedStage.tryNumber}/${selectedStage.attempts}` : stageLabel(selectedStage);
  stageIntroName.textContent = selectedStage.name;
  stageIntroDescription.textContent = selectedStage.rules.doubles ? 'Take turns hitting with your partner.' : selectedStage.description;
  stageIntroGoal.textContent = goalText(selectedStage);
  stageIntro.hidden = false;
  youFlag.hidden = true;
}
function openStages() {
  leave();
  setMode('stages');
  stageList.querySelector('button')?.focus({ preventScroll: true });
  requestAnimationFrame(updateStageArrows);
}
// The cards slide sideways: arrow buttons (shown only where there is more to see), and the mouse wheel for desktop.
const stagePrev = document.querySelector('#stage-prev');
const stageNext = document.querySelector('#stage-next');
function updateStageArrows() {
  // The cards fade out at the left edge once the list has slid (not at rest, where the first card sits there).
  stageList.toggleAttribute('data-scrolled', stageList.scrollLeft > 4);
  if (!stagePrev || !stageNext) return;
  const max = stageList.scrollWidth - stageList.clientWidth;
  stagePrev.disabled = stageList.scrollLeft < 4;
  stageNext.disabled = stageList.scrollLeft > max - 4;
}
stageList.addEventListener('scroll', updateStageArrows, { passive: true });
if (stagePrev && stageNext) {
  stagePrev.addEventListener('click', () => stageList.scrollBy({ left: -stageList.clientWidth * 0.85, behavior: 'smooth' }));
  stageNext.addEventListener('click', () => stageList.scrollBy({ left: stageList.clientWidth * 0.85, behavior: 'smooth' }));
}
// The mouse wheel slides the cards: one card column per notch, smoothly (a free scroll, so nothing snaps back).
let wheelAt = 0;
stageList.addEventListener('wheel', event => {
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  if (!delta) return;
  event.preventDefault();
  const now = performance.now();
  if (now - wheelAt < 120) return;
  wheelAt = now;
  const column = stageList.querySelector('button')?.getBoundingClientRect().width ?? 150;
  stageList.scrollBy({ left: Math.sign(delta) * (column + 6) * (Math.abs(delta) > 200 ? 2 : 1), behavior: 'smooth' });
}, { passive: false });
// ---- Daily challenge (Reddit): the server says what today's challenge is and keeps the tries and the clear. ----
// In the phone app the daily calls go to the app server, as the signed-in player (app-account.js).
let appAccount;
let appAccountReady;
const dailyClient = createDailyClient(portal === 'app'
  ? { request: (...args) => appAccountReady.then(account => account.daily(...args)) }
  : undefined);
const dailyEl = id => document.querySelector('#' + id);
let dailyState;       // the server's answer for today: { plan, attemptsUsed, cleared?, calendar }
let dailyToken;       // the try in progress
let dailyResult;      // the clear this try earned (from the server)
let dailyPending = false;
let dailyMessage = '';
let dailyReady = false; // set once the daily block below has run
let dailyCardPosting = false;
let dailyCardPosted = false;

const dailyTriesLeft = () => dailyState ? Math.max(0, dailyState.plan.attempts - dailyState.attemptsUsed) : 0;
function dailyCanRetry() {
  return !dailyPending && !dailyResult && !dailyState?.cleared && dailyTriesLeft() > 0;
}

// The main menu's daily card: today's challenge, the tries left, the first five to clear it, and one button.
// The run of days cleared in a row: through today once today is cleared, otherwise through yesterday (still alive).
function currentStreak(state) {
  const calendar = state.calendar ?? [];
  if (state.cleared) return streakOf(calendar, state.plan.date);
  const yesterday = new Date(state.plan.date + 'T00:00:00Z');
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  return streakOf(calendar, yesterday.toISOString().slice(0, 10));
}

function renderTeaser() {
  const state = dailyState;
  const challenge = state ? playableDaily(state.plan) : undefined;
  const button = dailyButton;
  dailyEl('teaser-day').textContent = state ? `DAILY #${state.plan.number} · ${dayLabel(state.plan.date)}` : 'DAILY';
  dailyEl('teaser-title').textContent = challenge?.name ?? (dailyMessage || '…');
  dailyEl('teaser-rule').textContent = challenge ? `${goalText(challenge)} · CPU LV.${state.plan.cpuLevel}` : '';
  if (appMenuAvailable) {
    const description = dailyEl('app-daily-description');
    description.hidden = !appGrid || !challenge;
    setText(description, challenge?.description ?? '');
    const pay = dailyEl('app-daily-reward');
    if (pay) {
      pay.hidden = !appGrid || !/\bshop\b/.test(document.documentElement.dataset.features ?? '');
      pay.innerHTML = `<span>${appIcon('coins')}${rewards.daily}</span><span>TOP 3 BONUS ${appIcon('coins')}+${rewards.dailyPlace.join(' / +')}</span>`;
    }
  }
  const left = dailyTriesLeft();
  const streak = state ? currentStreak(state) : 0;
  dailyEl('teaser-streak').textContent = streak >= 2 ? `${streak}-DAY STREAK` : '';
  dailyEl('teaser-streak').hidden = streak < 2;
  dailyEl('teaser-tries').textContent = !state ? '' : (state.cleared ? 'CLEARED ✓' : left === 0 ? 'NO TRIES LEFT' : `${left} ${left === 1 ? 'TRY' : 'TRIES'} LEFT`);
  const board = state?.board ?? [];
  dailyEl('teaser-board').replaceChildren(...Array.from({ length: appGrid ? 10 : 5 }, (_, index) => {
    const entry = board.find(item => item.rank === index + 1);
    const li = document.createElement('li');
    const place = document.createElement('span'); place.className = 'place'; place.textContent = '#' + (index + 1);
    const who = document.createElement('span'); who.className = 'who'; who.textContent = entry ? (portal === 'app' ? (hiddenNames().includes(entry.name) ? 'hidden' : entry.name) : 'u/' + entry.name) : (index === 0 && state ? 'be the first' : '—');
    const time = document.createElement('span'); time.className = 'time'; time.textContent = entry ? entry.seconds + 's' : '';
    if (!entry) li.dataset.empty = '';
    li.append(place, who, time);
    if (portal === 'app' && entry && state.cleared?.rank !== entry.rank) {
      // Anyone's name can be reported (three reports from different players take a nickname down).
      const flag = document.createElement('button');
      flag.type = 'button';
      flag.className = 'flag';
      if (appGrid) flag.innerHTML = appIcon('flag');
      else flag.textContent = '⚑';
      flag.setAttribute('aria-label', 'Report and block ' + entry.name);
      flag.addEventListener('click', async () => {
        // A flag is small and cannot be undone, so it asks first.
        if (!window.confirm(`Report and hide ${entry.name}?`)) return;
        flag.disabled = true;
        const answer = await appAccount.report(state.plan.date, entry.rank);
        // Reporting also blocks the name on this phone, whether or not the report got through.
        hideName(entry.name);
        who.textContent = 'hidden';
        showNotice(answer.ok ? 'REPORTED AND HIDDEN' : 'HIDDEN. COULD NOT REPORT');
      });
      li.append(flag);
    }
    return li;
  }));
  if (portal === 'app') showAppName(appAccount?.profile?.name);
  const icon = dailyEl('daily-icon'), label = dailyEl('daily-label');
  icon.hidden = true;
  if (!state) { label.textContent = 'CHALLENGE'; button.disabled = true; }
  else if (state.cleared) {
    // Today is cleared: the button posts the card of that clear.
    icon.hidden = false;
    // In the app the card is shared as often as the player likes; on Reddit it is posted once.
    const posted = !canShareCard && (dailyCardPosted || state.cardPosted);
    label.textContent = canShareCard ? (dailyCardPosting ? 'PREPARING…' : 'SHARE CARD') : posted ? 'POSTED ✓' : dailyCardPosting ? 'POSTING…' : 'POST CARD';
    button.disabled = posted || dailyCardPosting;
  } else if (left === 0) { label.textContent = 'NO TRIES LEFT'; button.disabled = true; }
  else { label.textContent = 'CHALLENGE'; button.disabled = dailyPending; }
}
const renderDaily = renderTeaser;

function hiddenNames() {
  try { return JSON.parse(localStorage.getItem('oddbirdle-hidden-names')) ?? []; } catch { return []; }
}
function hideName(name) {
  try { localStorage.setItem('oddbirdle-hidden-names', JSON.stringify([...new Set([...hiddenNames(), name])].slice(-200))); } catch { /* not kept */ }
}

// The button: start a try right away, or (today already cleared) post the card of the clear.
function onChallenge() {
  if (!dailyState) { refreshDaily(); return; }
  if (dailyState?.cleared) postDailyPanelCard();
  else startDaily();
}

async function refreshDaily() {
  const before = dailyState?.plan.date;
  dailyState = await dailyClient.today();
  if (dailyState && before && before !== dailyState.plan.date) { dailyCardPosted = false; dailyCardPosting = false; }
  if (!dailyState) dailyMessage = 'Daily unavailable';
  else dailyMessage = '';
  renderTeaser();
  if (appGrid && mode === 'account') renderAccountRecords();
}

async function startDaily() {
  if (dailyPending) return;
  dailyPending = true;
  renderTeaser();
  const result = await dailyClient.start();
  dailyPending = false;
  if (!result.ok) {
    dailyMessage = result.reason === 'offline' ? 'Could not connect' : '';
    await refreshDaily();
    return;
  }
  dailyToken = result.token;
  dailyResult = undefined;
  dailyMessage = '';
  const challenge = playableDaily(result.plan);
  afterMatchBreak(() => {
    selectedStage = { ...challenge, id: 'daily', daily: true, tryNumber: result.attempt };
    startCpu();
  });
}

// Tells the server how a daily try ended; the server decides (and times) a clear and gives it its place in the order.
async function reportDailyTry(view, won) {
  const token = dailyToken;
  dailyToken = undefined;
  dailyPending = true;
  recordText = 'SAVING…';
  const answer = token ? await dailyClient.finish(token, { won, mine: view.score.left, theirs: view.score.right }) : { ok: false, reason: 'offline' };
  dailyPending = false;
  if (answer.ok && answer.cleared) {
    dailyResult = answer.record;
    recordText = `DAILY CLEARED · #${answer.record.rank} TO CLEAR`;
    if (answer.reward?.coins > 0) { recordText += ` · +${answer.reward.coins} COINS`; closet?.sync(appAccount?.profile); }
    refreshDaily();
  } else if (answer.ok) {
    dailyState = answer.state;
    const left = dailyTriesLeft();
    recordText = left > 0 ? `${left} ${left === 1 ? 'TRY' : 'TRIES'} LEFT` : 'NO TRIES LEFT TODAY';
    renderDaily();
  } else {
    recordText = answer.reason === 'too-fast' ? 'RESULT NOT COUNTED' : 'COULD NOT SAVE THE RESULT';
    refreshDaily();
  }
}

// The card of a clear, posted from the daily panel (a later visit, no live match behind it).
async function postDailyPanelCard() {
  const record = dailyState?.cleared;
  if (!record || dailyCardPosting || (!canShareCard && (dailyCardPosted || dailyState.cardPosted))) return;
  dailyCardPosting = true;
  renderTeaser();
  try {
    const challenge = playableDaily(dailyState.plan);
    const seed = Math.floor(Date.now() / 1000);
    const summary = { won: true, mine: record.mine, theirs: record.theirs, cpuLevel: dailyState.plan.cpuLevel, rally: 0, effects: [] };
    const line = verdictFor(summary, seed);
    const user = redditName();
    const canvas = document.createElement('canvas');
    canvas.width = cardWidth; canvas.height = cardHeight;
    try { await document.fonts.load('650 40px "Space Grotesk"'); } catch { /* system font */ }
    const daily = { number: challenge.number, key: challenge.key, title: challenge.name, seconds: record.seconds, attempt: record.attempt,
      attempts: challenge.attempts, rank: record.rank, date: record.date,
      streak: streakOf([...(dailyState.calendar ?? []), record.date], record.date) };
    drawCard(canvas.getContext('2d'), { ...summary, palette, daily, line, seed, name: user ? 'u/' + user : '' });
    if (canShareCard) {
      await shareCardImage({ canvas, text: `DAILY #${daily.number} ${daily.date}: ${daily.title}. CLEARED in ${daily.seconds}s, #${daily.rank} to clear today. ${line}` });
      dailyCardPosting = false;
      renderTeaser();
      return;
    }
    const response = await fetch('/api/card', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ image: canvas.toDataURL('image/jpeg', 0.9), daily: true }) });
    const result = await response.json();
    // 'posted' (409): the server already has a card for this clear, so it is done either way.
    dailyCardPosted = !!result.ok || !!result.posted;
  } catch {
    dailyCardPosted = false;
  }
  dailyCardPosting = false;
  renderTeaser();
}

if (portal === 'reddit') {
  layoutPad();
  dailyEl('daily-teaser').hidden = false;
  dailyButton.addEventListener('click', onChallenge);
  dailyReady = true;
  refreshDaily();
  stagesButton.hidden = false;
  document.querySelector('#cpu').textContent = 'FREE PLAY';
  stageProgress = createStageProgress({ storage, identity: redditIdentity(), onChange: renderStages });
  renderStages([], false);
  stagesButton.addEventListener('click', openStages);
  resultStagesButton.addEventListener('click', () => { if (selectedStage?.daily) leave(); else openStages(); });
}

// ---- The phone app's account screen and its link to the daily card (app-account.js; docs/APP-API.md) -------------------
// ---- The rackets: the account shows the one in hand and the ones owned, the shop sells the day's three ------------------------
var previewTimer;
var shopTimer;
let shopShelfDate;

function stopPreview() {
  if (previewTimer) cancelAnimationFrame(previewTimer);
  previewTimer = undefined;
}

function stopShopClock() {
  clearInterval(shopTimer);
  shopTimer = undefined;
}

// A skin as a small still picture for the shop and the racket row: drawn once with the skin's own code, then kept.
const skinPictures = new Map();
function paintSkinIcon(context, racket, size, t, colour) {
  const scale = 3;
  context.clearRect(0, 0, size * scale, size * scale);
  const r = size * scale * (racket.id === 'flame' ? 0.27 : 0.34);   // every circle the same size (the wings reach out of it)
  const centre = size * scale / 2;
  context.lineJoin = 'round';
  if (racket.id === 'classic') {
    context.beginPath();
    context.arc(centre, centre, r, 0, Math.PI * 2);
    context.fillStyle = (colour ?? '#a9d678') + '77';
    context.fill();
  } else {
    // No shuttle here: the skin is shown "looking around" — a pretend shuttle circles it so eyes roam, the compass swings,
    // the flame trails, the billiard number changes.
    const a = t * 1.7;
    drawSkin(context, racket.id, {
      x: centre, y: centre, r, t, ink: palette.ink, colour, score: 1 + Math.floor(t / 1.4) % 15,
      toward: racket.id === 'eyes' ? { dx: Math.cos(a), dy: Math.sin(a * 0.8) * 0.8, dist: 90 } : { dx: Math.cos(a), dy: Math.sin(a), dist: 90 },
      vx: Math.cos(a + 1.5) * 260, vy: Math.sin(a + 1.5) * 200, sinceHit: 9, demo: true,
      flash: racket.id === 'minicourt' ? { mine: true, age: (t % 1.6) / 1.6 * 0.5 } : undefined, mirror: false, reduced: false, state: iconStates.get(racket.id) ?? iconStates.set(racket.id, {}).get(racket.id)
    });
  }
  context.beginPath();
  context.arc(centre, centre, r, 0, Math.PI * 2);
  context.lineWidth = 2 * scale * 0.6;
  context.strokeStyle = palette.ink;
  context.stroke();
}
const iconStates = new Map();
function racketIcon(racket, size) {
  if (racket.kind === 'background') return backdropIcon(racket, size);
  if (racket.kind === 'sound') return appIcon('volume');
  const colour = closet?.colour(racket.id);
  if (racket.id !== 'classic' && !reduceMotion.matches) {
    // Moving skins move in the lists too, so their charm shows; one shared timer paints all of them (see runLiveIcons).
    queueMicrotask(runLiveIcons);
    return `<canvas class="live-icon" data-kind="racket" data-id="${racket.id}" data-size="${size}" data-colour="${colour ?? ''}" width="${size * 3}" height="${size * 3}" style="width:${size}px;height:${size}px" aria-hidden="true"></canvas>`;
  }
  const key = racket.id + ':' + size + ':' + (colour ?? '') + ':' + palette.ink;
  let url = skinPictures.get(key);
  if (!url) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size * 3;
    paintSkinIcon(canvas.getContext('2d'), racket, size, 0.6, colour);
    url = canvas.toDataURL();
    skinPictures.set(key, url);
  }
  return `<img src="${url}" width="${size}" height="${size}" alt="" aria-hidden="true" draggable="false">`;
}
let liveIconTimer;
function runLiveIcons() {
  if (liveIconTimer) return;
  let last = 0;
  const frame = now => {
    liveIconTimer = undefined;
    const icons = document.querySelectorAll('canvas.live-icon');
    if (!icons.length) return;   // restarts the next time a list is drawn
    if (now - last > 33 && !document.hidden) {
      last = now;
      for (const canvas of icons) {
        if (!canvas.offsetParent) continue;
        const item = racketById(canvas.dataset.id);
        if (!item) continue;
        const size = Number(canvas.dataset.size);
        const context = canvas.getContext('2d');
        if (item.kind === 'background') {
          const view = size * 3, seconds = now / 1000;
          context.clearRect(0, 0, view, view);
          drawBackdropScene(context, item.id, { x: 0, y: 0, w: view, h: view, scale: view / 190, t: seconds, lead: Math.floor(seconds / 3) % 3 - 1, state: iconStates.get('bg:' + item.id) ?? iconStates.set('bg:' + item.id, {}).get('bg:' + item.id) });
          context.lineWidth = 2 * 3 * 0.6;
          context.strokeStyle = palette.ink;
          context.strokeRect(1, 1, view - 2, view - 2);
        } else paintSkinIcon(context, item, size, now / 1000 + (canvas.dataset.id.length % 5), canvas.dataset.colour || undefined);
      }
    }
    liveIconTimer = requestAnimationFrame(frame);
  };
  liveIconTimer = requestAnimationFrame(frame);
}

// A background as a small still picture: a slice of the stands in that setting.
const sampleStands = makeStands(7, 0.75);
const backdropPictures = new Map();
function drawBackdropScene(context, id, { x, y, w, h, scale, t, lead, state }) {
  const auction = id === 'vault';
  const pavilion = id === 'weather';
  const station = id === 'night-platform';
  const christmas = id === christmasId;
  context.save();
  context.beginPath();
  context.rect(x, y, w, h);
  context.clip();
  const focus = auction ? 155 : pavilion ? 151 : station || christmas ? 198 : center;
  context.translate(x - (focus - w / scale / 2) * scale, y);
  context.scale(scale, scale);
  const style = gamePaletteForBackdrop(id);
  context.fillStyle = style?.court ?? palette.court;
  context.fillRect(0, 0, width, standsBottom + 40);
  const facts = backdropIds.includes(id) ? { id, t, lead, state, reduced: reduceMotion.matches, half: 0, width, floor: standsBottom + 30, style } : undefined;
  if (auction) {
    facts.bidders = auctionBidders(sampleStands.people, facts);
    facts.bid = Math.max(0, Math.sin(t * 2));
  } else if (pavilion) {
    facts.umbrellas = pavilionUmbrellas(sampleStands.people, facts);
    facts.style = pavilionStyle(facts);
  } else if (station) {
    facts.detectives = platformDetectives(sampleStands.people, facts);
    facts.trainAge = t % 6;
  } else if (christmas) {
    facts.cast = christmasSeats(sampleStands.people, 0);
  }
  if (facts) drawBackdrop(context, id, { ...facts, span: [0, width] }, 'court');
  const fan = person => pavilion || person.team === 'left' || facts?.bidders?.includes(person) || facts?.detectives?.includes(person) || facts?.cast?.has(person);
  drawStands(context, sampleStands, {
    palette: backdropStandsPalette(facts), peoplePalette: backdropCrowdPalette(facts),
    structure: auction ? auctionStandsStructure : facts?.style,
    now: t * 1000, scenery: facts ? c => drawBackdrop(c, id, facts, 'scenery') : undefined,
    adorn: facts ? (c, person, gaze, tones) => fan(person) && drawBackdrop(c, id, facts, 'adorn', person, gaze, tones) : undefined,
    armUp: facts ? person => backdropArm(id, person, facts) : undefined,
    dress: facts ? person => fan(person) ? backdropDress(id, person, facts) : undefined : undefined,
    bareHead: christmas ? person => facts.cast.has(person) : undefined,
    replacePerson: christmas ? backdropSeating({ left: facts }) : undefined,
    skip: auction ? person => auctionSeatHidden(person, facts) :
      facts && backdropHasFrontRow(id) ? person => person.row === 3 : undefined,
    rowExtra: facts && backdropHasFrontRow(id) ? (c, row) => { if (row === 3) drawBackdrop(c, id, { ...facts, span: [0, width] }, 'row'); } : undefined,
    trim: facts ? (c, kind, top, h) => drawBackdrop(c, id, { ...facts, trim: { kind, top, h } }, 'trim') : undefined
  });
  if (facts) drawBackdrop(context, id, { ...facts, span: [0, width] }, 'front');
  if (facts) drawBackdrop(context, id, { ...facts, area: { x0: 0, y0: 0, x1: width, y1: standsBottom + 40 } }, 'overlay');
  context.restore();
}
function backdropIcon(item, size) {
  if (backdropIds.includes(item.id) && !reduceMotion.matches) {
    queueMicrotask(runLiveIcons);
    return `<canvas class="live-icon" data-kind="background" data-id="${item.id}" data-size="${size}" width="${size * 3}" height="${size * 3}" style="width:${size}px;height:${size}px" aria-hidden="true"></canvas>`;
  }
  const key = item.id + ':' + size + ':' + palette.ink;
  let url = backdropPictures.get(key);
  if (!url) {
    const scale = 3;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size * scale;
    const context = canvas.getContext('2d');
    const view = size * scale;
    drawBackdropScene(context, item.id, { x: 0, y: 0, w: view, h: view, scale: view / 190, t: 0.4, lead: item.id === 'weather' ? -1 : 1, state: {} });
    context.lineWidth = 2 * scale * 0.6;
    context.strokeStyle = palette.ink;
    context.strokeRect(1, 1, view - 2, view - 2);
    url = canvas.toDataURL();
    backdropPictures.set(key, url);
  }
  return `<img src="${url}" width="${size}" height="${size}" alt="" aria-hidden="true" draggable="false">`;
}

// The racket in hand, held up while one shuttle bounces on it: tok, tok, tok.
function startPreview() {
  stopPreview();
  if (appShopCategory === 'sound') return;
  const previewState = {};
  const sceneState = {};
  const canvas = byId('ac-preview');
  const context = canvas.getContext('2d');
  const still = reduceMotion.matches;
  const draw = now => {
    if (appShopCategory === 'background') {
      // The background on, shown for a few seconds in each of the three weathers (when it has any).
      const seconds = now / 1000, lead = Math.floor(seconds / 3.5) % 3 - 1;
      context.clearRect(0, 0, canvas.width, canvas.height);
      drawBackdropScene(context, closet?.background ?? 'stadium', { x: 0, y: 30, w: canvas.width, h: canvas.height - 60, scale: 0.62, t: seconds, lead, state: sceneState });
      if (!still) previewTimer = requestAnimationFrame(draw);
      return;
    }
    const racket = racketById(closet?.equipped) ?? racketById('classic');
    const colour = closet?.colour(racket.id);
    const radius = racketRadius * 1.55;
    const period = 0.78;
    const u = ((now / 1000) % period) / period;
    const lift = still ? 0.5 : 4 * u * (1 - u);
    const racketX = canvas.width / 2;
    const racketY = canvas.height - 24 - radius;
    const top = racketY - radius;
    const ballR = 11;
    // A lower bounce that always fits the picture, so the shuttle is never cut off at the top.
    const rise = Math.max(0, Math.min(56, top - ballR - 3 - 8));
    const ballY = top - ballR - 3 - lift * rise;
    // The racket gives a little as the shuttle lands on it.
    const give = still ? 0 : Math.max(0, 1 - lift * 9) * 5;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineWidth = 3;
    context.lineJoin = 'round';
    if (racket.id === 'classic') {
      context.beginPath();
      context.arc(racketX, racketY + give, radius, 0, Math.PI * 2);
      context.fillStyle = (colour ?? '#a9d678') + '77';
      context.fill();
    } else {
      const seconds = now / 1000;
      drawSkin(context, racket.id, {
        x: racketX, y: racketY + give, r: radius, t: seconds, ink: palette.ink, colour, score: Math.floor(seconds / 1.2) % 16,
        toward: { dx: 0, dy: ballY - racketY, dist: Math.abs(ballY - racketY) }, vx: 0, vy: 0, sinceHit: u < 0.06 ? u : 9,
        flash: racket.dailyRank ? { mine: true, age: seconds % (period * 4) }
          : racket.id === 'minicourt' && u < 0.3 ? { mine: true, age: u } : undefined, mirror: false, reduced: still, state: previewState
      });
    }
    context.beginPath();
    context.arc(racketX, racketY + give, radius, 0, Math.PI * 2);
    context.strokeStyle = palette.ink;
    context.stroke();
    // A shadow on the floor shrinks as the shuttle climbs.
    context.fillStyle = palette.ink;
    context.globalAlpha = 0.12 * (1 - lift * 0.6);
    context.beginPath();
    context.ellipse(racketX, canvas.height - 6, 30 * (1 - lift * 0.3), 5, 0, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.beginPath();
    context.arc(racketX, ballY + give, ballR, 0, Math.PI * 2);
    context.fillStyle = '#d9b497';
    context.fill();
    context.strokeStyle = '#774935';
    context.lineWidth = 2.5;
    context.stroke();
    if (!still) previewTimer = requestAnimationFrame(draw);
  };
  previewTimer = requestAnimationFrame(draw);
}

function renderRackets() {
  const wrap = byId('ac-rackets-wrap');
  wrap.hidden = !closet;
  if (!closet) return;
  const kind = appShopCategory === 'coins' ? 'racket' : appShopCategory;
  const wearing = { background: closet.background, sound: closet.sound, racket: closet.equipped }[kind];
  setText(byId('ac-rackets-note'), kind === 'background' ? 'Backgrounds change what you see behind the court.'
    : kind === 'sound' ? 'Tap a sound to equip it.' : 'Skins change how your racket looks.');
  if (appGrid) setText(byId('app-equipped-name'), racketById(wearing).name);
  const row = byId('ac-rackets');
  const first = row.dataset.category !== kind;
  const kept = row.scrollLeft;
  row.dataset.category = kind;
  if (!row.dataset.ready) { row.dataset.ready = '1'; dragScroll(row); }
  if (appGrid) row.setAttribute('aria-label', `Owned ${shopGroup[kind]}`);
  row.replaceChildren(...closet.owned.filter(id => racketById(id)?.kind === kind).map(id => {
    const racket = racketById(id);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rk';
    button.setAttribute('role', 'option');
    button.setAttribute('aria-label', racket.name);
    button.setAttribute('aria-selected', String(id === wearing));
    button.innerHTML = racketIcon(racket, 44);
    button.toggleAttribute('data-new', closet.unseen.includes(id));
    if (kind === 'sound') {
      const label = document.createElement('span');
      label.textContent = racket.name;
      button.append(label);
    }
    button.addEventListener('click', () => {
      if (!closet.equip(id)) return;
      renderRackets();
      if (kind === 'sound') previewShopSound(id);
      else startPreview();
    });
    return button;
  }));
  // Choosing a racket must not throw the row back to the start (or jump it): it stays where the finger left it.
  if (first) row.querySelector('[aria-selected="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  else row.scrollLeft = kept;
  renderColours();
}

// A row that slides sideways under a finger. The browser's own scrolling kept losing to the buttons in the row, so the finger
// drags the row itself (with a little glide after the lift), and a drag never counts as a press on a racket.
function dragScroll(row) {
  let touch, glide;
  let suppress = false;
  const stop = () => { if (glide) cancelAnimationFrame(glide); glide = undefined; };
  row.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    stop();
    touch = { id: event.pointerId, x: event.clientX, left: row.scrollLeft, moved: false, last: event.clientX, time: event.timeStamp, speed: 0 };
  });
  row.addEventListener('pointermove', event => {
    if (!touch || event.pointerId !== touch.id) return;
    const dx = event.clientX - touch.x;
    if (!touch.moved && Math.abs(dx) > 6) { touch.moved = true; try { row.setPointerCapture(touch.id); } catch { /* the drag still works */ } }
    if (!touch.moved) return;
    row.scrollLeft = touch.left - dx;
    const dt = event.timeStamp - touch.time;
    if (dt > 0) touch.speed = touch.speed * 0.7 + ((touch.last - event.clientX) / dt) * 0.3;
    touch.last = event.clientX;
    touch.time = event.timeStamp;
  });
  const lift = event => {
    if (!touch || event.pointerId !== touch.id) return;
    const done = touch;
    touch = undefined;
    if (!done.moved) return;
    suppress = true;
    setTimeout(() => { suppress = false; }, 60);
    let speed = done.speed * 16;
    if (reduceMotion.matches) return;
    const glideOn = () => {
      row.scrollLeft += speed;
      speed *= 0.94;
      glide = Math.abs(speed) > 0.3 ? requestAnimationFrame(glideOn) : undefined;
    };
    glide = requestAnimationFrame(glideOn);
  };
  row.addEventListener('pointerup', lift);
  row.addEventListener('pointercancel', lift);
  row.addEventListener('click', event => { if (suppress) { event.stopPropagation(); event.preventDefault(); } }, true);
  row.addEventListener('wheel', stop, { passive: true });
}

// The colour of the racket in hand: a button by the preview opens a window with three bars (hue, saturation, lightness) for any
// colour at all. A skin with a fixed look (fire, the moon, gold, the balls) has no colour and the button hides.
let colourWindow;

function openColourWindow() {
  const racket = racketById(closet.equipped);
  if (!racket?.colours) return;
  colourWindow?.remove();
  const box = document.createElement('div');
  box.id = 'ac-colour-window';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Racket colour');
  const now = hexToHsl(closet.colour(racket.id));
  const values = [Math.round(now.h), Math.round(now.s * 100), Math.round(now.l * 100)];
  const bars = [['H', 360], ['S', 100], ['L', 100]];
  box.innerHTML = `<div class="cw-card"><h3>${racket.name} COLOUR</h3><div class="cw-swatch"></div><output class="cw-hex"></output>`
    + bars.map(([name, max], i) => `<label class="cw-bar"><span>${name}</span><div class="cw-track"><input type="range" min="0" max="${max}" step="1" value="${values[i]}" aria-label="${name}" tabindex="-1"></div><output></output></label>`).join('')
    + '<div class="cw-buttons"><button type="button" data-cw="reset">RESET</button><button type="button" data-cw="done">DONE</button></div></div>';
  const sliders = [...box.querySelectorAll('input')];
  const show = () => {
    const [h, s, l] = sliders.map(slider => Number(slider.value));
    const hex = hslToHex({ h, s: s / 100, l: l / 100 });
    box.querySelector('.cw-swatch').style.background = hex;
    box.querySelector('.cw-hex').textContent = hex.toUpperCase();
    const rainbow = [0, 60, 120, 180, 240, 300, 360].map(hue => `hsl(${hue} ${s}% ${l}%)`).join(',');
    sliders[0].style.background = `linear-gradient(90deg, ${rainbow})`;
    sliders[1].style.background = `linear-gradient(90deg, hsl(${h} 0% ${l}%), hsl(${h} 100% ${l}%))`;
    sliders[2].style.background = `linear-gradient(90deg, hsl(${h} ${s}% 0%), hsl(${h} ${s}% 50%), hsl(${h} ${s}% 100%))`;
    sliders.forEach((slider, i) => { slider.parentElement.nextElementSibling.textContent = i ? slider.value + '%' : slider.value + '°'; });
    closet.setColour(racket.id, hex);
  };
  const close = () => { box.remove(); colourWindow = undefined; renderRackets(); };
  // A finger anywhere on a bar sets the value there and slides it: the bar itself is the handle, not just the small knob.
  for (const slider of sliders) {
    const track = slider.parentElement;
    const setFrom = event => {
      const box = track.getBoundingClientRect();
      const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
      slider.value = Math.round(Number(slider.min) + share * (Number(slider.max) - Number(slider.min)));
      show();
    };
    track.addEventListener('pointerdown', event => { event.preventDefault(); track.setPointerCapture(event.pointerId); track.dataset.held = ''; setFrom(event); });
    track.addEventListener('pointermove', event => { if (track.hasPointerCapture(event.pointerId)) setFrom(event); });
    track.addEventListener('pointerup', () => { delete track.dataset.held; });
    track.addEventListener('pointercancel', () => { delete track.dataset.held; });
  }
  box.addEventListener('click', event => {
    const action = event.target.closest?.('[data-cw]')?.dataset.cw;
    if (action === 'reset') {
      const start = hexToHsl(closet.defaultColour(racket.id));
      [start.h, start.s * 100, start.l * 100].forEach((value, i) => { sliders[i].value = Math.round(value); });
      show();
    } else if (action === 'done' || event.target === box) close();
  });
  document.body.append(box);
  colourWindow = box;
  show();
}

function renderColours() {
  const holder = byId('app-equipped-preview') ?? byId('ac-colours');
  if (!holder) return;
  let button = byId('ac-colour-open');
  if (!button) {
    button = document.createElement('button');
    button.id = 'ac-colour-open';
    button.type = 'button';
    button.setAttribute('aria-label', 'Change racket colour');
    button.innerHTML = appIcon('palette');
    button.addEventListener('click', openColourWindow);
    holder.append(button);
  }
  const racket = racketById(closet.equipped);
  button.hidden = !racket?.colours;
}

const shopHint = { picked: undefined, dropped: undefined };
const shopGroup = { racket: 'rackets', background: 'backgrounds', sound: 'sounds' };

function previewShopSound(id) {
  sound.preview(soundSkinPreview(id)).then(played => {
    if (played === false && mode === 'shop' && appShopCategory === 'sound') {
      setText(byId('shop-message'), 'Sound preview is unavailable.');
    }
  });
}

// The red dot: skins the player got (an event gift, a reward) and has not looked at in CUSTOMIZE yet. It sits on the CUSTOMIZE
// button and, inside, on the category and the skin itself; leaving CUSTOMIZE counts everything there as seen.
function renderUnseen() {
  const unseen = closet?.unseen ?? [];
  const has = kind => unseen.some(id => racketById(id)?.kind === kind);
  for (const button of [document.querySelector('[data-app-open="shop"]'), byId('ac-shop')]) {
    if (!button) continue;
    button.toggleAttribute('data-new', unseen.length > 0);
    if (unseen.length) button.setAttribute('aria-description', 'New items');
    else button.removeAttribute('aria-description');
  }
  for (const button of byId('app-shop-categories')?.querySelectorAll('[data-app-shop-category]') ?? []) {
    button.toggleAttribute('data-new', has(button.dataset.appShopCategory));
  }
}

function showShopCategory(category) {
  const changed = category !== appShopCategory;
  if (changed) sound.stopPreview();
  appShopCategory = category;
  const shelves = Object.hasOwn(shopGroup, category);
  for (const button of byId('app-shop-categories').querySelectorAll('[data-app-shop-category]')) {
    button.setAttribute('aria-pressed', String(button.dataset.appShopCategory === category));
  }
  byId('app-shop-coins-open')?.setAttribute('aria-pressed', String(category === 'coins'));
  const kind = shelves ? category : 'racket';
  const equipped = byId('app-equipped');
  if (equipped) equipped.dataset.category = kind;
  byId('app-sound-preview').hidden = kind !== 'sound';
  if (changed && shelves) { shopHint.picked = undefined; byId('shop-message').textContent = ''; }
  setText(byId('shop-when'), shopClockText());
  const coins = category === 'coins';
  for (const id of ['shop-when', 'shop-shelf', 'app-shop-actions', 'shop-message']) byId(id).hidden = !shelves;
  byId('app-shop-packs').hidden = !coins;
  byId('app-shop-pack-message').hidden = !coins;
  if (shelves && closet) { renderShop(); renderRackets(); startPreview(); }
  if (coins) renderPacks();
}

const packFailure = { login: 'Sign in to buy coins.', offline: 'No connection. Try again.', pending: 'Waiting for approval. The coins arrive when it is approved.', cancelled: '', failed: 'The purchase did not go through.', paid: 'Payment received. The coins will arrive shortly: open the shop again.', unavailable: 'Coins are not available on this device.' };
let packPrices = {};

async function renderPacks() {
  const box = byId('app-shop-packs');
  const message = byId('app-shop-pack-message');
  if (!coinStore?.available) { box.replaceChildren(); message.textContent = packFailure.unavailable; return; }
  if (!closet.signedIn) message.textContent = packFailure.login;
  box.replaceChildren(...coinStore.packs.map(pack => {
    const button = document.createElement('button');
    button.type = 'button';
    // No price from the store yet: nothing to agree to, so nothing to press.
    button.disabled = !closet.signedIn || !packPrices[pack.id];
    const amount = document.createElement('span');
    amount.innerHTML = appIcon('coins');
    amount.append(' +' + pack.coins);
    const price = document.createElement('small');
    price.textContent = packPrices[pack.id] ?? '';
    button.append(amount, price);
    button.addEventListener('click', async () => {
      for (const other of box.querySelectorAll('button')) other.disabled = true;
      message.textContent = 'Waiting for the store…';
      const result = await coinStore.buy(pack.id);
      message.textContent = result.ok ? (result.earned > 0 ? `+${result.earned} coins added.` : 'Already added.') : packFailure[result.reason] ?? packFailure.failed;
      shopAmount(byId('shop-coins'), closet.coins);
      if (mode === 'shop') renderShop();
      renderPacks().then(() => { if (result.ok) message.textContent = `+${result.earned} coins added.`; });
    });
    return button;
  }));
  if (!Object.keys(packPrices).length) coinStore.prices().then(found => { if (Object.keys(found).length) { packPrices = found; if (appShopCategory === 'coins') renderPacks(); } });
}

function shopAmount(element, amount) {
  if (appGrid) {
    element.innerHTML = appIcon('coins');
    element.append(' ' + amount);
  } else element.textContent = '◎ ' + amount;
}

const sellsCoins = () => /\biap\b/.test(document.documentElement.dataset.features ?? '');

// The coin count in the shop's header, with a + beside it: both open the coin packs (and a second tap goes back to the rackets).
function mountCoinButton() {
  const amount = byId('shop-coins');
  // Selling coins for money is a build switch (--features=...,iap): without it there is no way into the packs.
  if (!sellsCoins() || !amount || byId('app-shop-coins-open')) return;
  const group = document.createElement('span');
  group.id = 'app-shop-coin-group';
  const plus = document.createElement('button');
  plus.id = 'app-shop-coins-open';
  plus.type = 'button';
  plus.setAttribute('aria-label', 'Buy coins');
  plus.setAttribute('aria-pressed', 'false');
  plus.innerHTML = appIcon('plus');
  amount.before(group);
  group.append(amount, plus);
  const toggle = () => showShopCategory(appShopCategory === 'coins' ? 'racket' : 'coins');
  plus.addEventListener('click', toggle);
  amount.addEventListener('click', toggle);
}

function renderShop(now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  shopShelfDate = today;
  const kind = appShopCategory === 'coins' ? 'racket' : appShopCategory;
  const shelf = shelfFor(today, 3, kind, closet.had);
  const picked = shelf.find(racket => racket.id === shopHint.picked);
  const coins = byId('shop-coins');
  shopAmount(coins, closet.coins);
  coins.setAttribute('aria-label', `Coins: ${closet.coins}`);
  const shelfElement = byId('shop-shelf');
  shelfElement.dataset.category = kind;
  if (appGrid) shelfElement.setAttribute('aria-label', `Shop ${shopGroup[kind]}`);
  shelfElement.replaceChildren(...shelf.map((racket, index) => {
    const owned = closet.has(racket.id);
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'tile';
    if (appGrid) tile.setAttribute('aria-pressed', String(picked?.id === racket.id));
    else tile.setAttribute('role', 'listitem');
    if (owned) tile.dataset.owned = '';
    if (picked?.id === racket.id) tile.dataset.picked = '';
    const code = document.createElement('span');
    code.className = 'code';
    code.textContent = 'A' + (index + 1);
    const price = document.createElement('span');
    price.className = 'price';
    if (owned && appGrid) {
      price.innerHTML = appIcon('check');
      price.append(' Owned');
    } else if (owned) price.textContent = 'YOURS ✓';
    else shopAmount(price, racket.price);
    const name = document.createElement('span');
    name.className = 'rname';
    name.textContent = racket.name;
    tile.innerHTML = racketIcon(racket, 56);
    if (kind === 'racket') tile.append(code);
    tile.append(name, price);
    tile.addEventListener('click', () => {
      shopHint.picked = racket.id;
      byId('shop-message').textContent = owned ? appGrid ? 'Equip it on the right.' : 'You have it. Put it on in ACCOUNT.' : '';
      if (kind === 'sound') previewShopSound(racket.id);
      renderShop();
    });
    return tile;
  }));
  const pick = byId('shop-pick');
  const buy = byId('shop-buy');
  // Signed out, the buy button is the way in: it says LOG IN and opens the account screen (where the phone's sign-in buttons are).
  buy.textContent = closet.signedIn ? 'BUY' : 'LOG IN';
  if (!picked) { pick.textContent = kind === 'background' ? 'PICK A BACKGROUND' : kind === 'sound' ? 'PICK A SOUND' : 'PICK A SLOT'; buy.disabled = closet.signedIn; }
  else {
    const slot = kind === 'racket' ? 'A' + (shelf.indexOf(picked) + 1) : picked.name;
    const owned = closet.has(picked.id);
    pick.textContent = owned ? `${slot} · YOURS` : `${slot} · ◎ ${picked.price}`;
    // Signed in, BUY stays off for what is owned or costs more coins than the wallet holds.
    const short = !owned && closet.coins < picked.price;
    buy.disabled = closet.signedIn && (owned || short);
    if (!closet.signedIn && !owned) byId('shop-message').textContent = `Sign in to buy ${shopGroup[kind]}.`;
    else if (short && !byId('shop-message').textContent) byId('shop-message').textContent = 'Not enough coins.';
  }
  const tray = byId('shop-tray');
  const dropped = racketById(shopHint.dropped);
  tray.dataset.hint = dropped ? '' : 'TAKE YOUR RACKET HERE';
  tray.innerHTML = dropped ? racketIcon(dropped, 38) : '';
}

const shopFailure = { coins: 'Not enough coins.', login: 'Sign in to buy it.', owned: 'You already have it.', shelf: 'It left the shelf. Look again.', offline: 'No connection.' };

async function buySelected() {
  const racket = racketById(shopHint.picked);
  if (!racket) return;
  byId('shop-buy').disabled = true;
  const result = await closet.buy(racket.id);
  const added = appGrid ? `${racket.name} added to your ${shopGroup[racket.kind]}.` : `${racket.name} dropped. Put it on in ACCOUNT.`;
  byId('shop-message').textContent = result.ok ? added : shopFailure[result.reason] ?? 'Could not buy it.';
  shopHint.dropped = result.ok ? racket.id : undefined;
  renderShop();
  if (appGrid && result.ok) renderRackets();
}

function shopClockText(now = new Date()) {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const left = Math.max(0, Math.floor((next - now.getTime()) / 1000));
  const two = value => String(value).padStart(2, '0');
  return `TODAY · NEW IN ${two(Math.floor(left / 3600))}:${two(Math.floor(left % 3600 / 60))}:${two(left % 60)}`;
}

async function syncCloset() {
  if (!closet || !appAccount) return;
  const profile = (await appAccount.me()) ?? appAccount.profile;
  await syncWallet(profile);
  renderProfileLine();
  coinStore?.recover().then(earned => { if (earned > 0 && mode === 'shop') renderShop(); });
}

function openShop() {
  setMode('shop');
  syncCloset().then(() => { if (mode === 'shop') { renderShop(); if (appGrid) renderRackets(); } });
  shopHint.picked = undefined;
  shopHint.dropped = undefined;
  byId('shop-message').textContent = '';
  renderShop();
  if (appGrid) {
    showShopCategory(appShopCategory);
    renderRackets();
    startPreview();
  }
  byId('shop-when').textContent = shopClockText();
  stopShopClock();
  shopTimer = setInterval(() => {
    const now = new Date();
    setText(byId('shop-when'), shopClockText(now));
    if (!byId('shop-shelf').hidden && now.toISOString().slice(0, 10) !== shopShelfDate) {
      shopHint.picked = undefined;
      byId('shop-message').textContent = '';
      renderShop(now);
    }
  }, 1000);
}

const accountText = {
  'nickname-invalid': 'Use 3 to 16 letters, numbers, _ or -.',
  'nickname-banned': 'That name is not allowed.',
  'nickname-in-use': 'That name is already in use.',
  'nickname-taken-today': 'You can change your nickname once a day.',
  'nickname-locked': 'Your nickname was taken down after reports.',
  'login-required': 'Sign in first.',
  offline: 'No connection.',
  unavailable: 'Not available on this phone.',
  failed: 'Sign-in did not work. Try again.',
  'already-signed-in': 'Sign out first to use another account.',
  'bad-token': 'The sign-in could not be checked. Try again.',
  'bad-nonce': 'The sign-in took too long. Try again.'
};

function showAppName(name) {
  setText(byId('account-name'), name ?? 'ACCOUNT');
  if (appMenuAvailable) setText(byId('app-profile').querySelector('span'), name ?? 'Guest');
  renderProfileLine();
}

// The second line of the account button, shown when the phone is held upright (the button is then a card in the bottom row of
// the menu): coins and matches played when signed in, an invitation to sign in for a guest.
function renderProfileLine() {
  // Only once the menu is built (initAppMenu), when everything it reads is ready.
  const line = appGrid && byId('app-profile-sub');
  if (!line) return;
  const matches = appMatchRecord?.summary?.matches ?? 0;
  const played = `${matches} ${matches === 1 ? 'MATCH' : 'MATCHES'}`;
  line.hidden = false;
  if (closet?.signedIn) shopAmount(line, closet.coins), line.append(' · ' + played);
  else line.textContent = 'TAP TO SIGN IN';
}

const winRate = ({ matches, wins }) => matches ? `${Math.round(100 * wins / matches)}%` : '—';

function renderAccountRecords() {
  byId('app-account-records').hidden = !appGrid;
  if (!appGrid) return;

  const totals = appMatchRecord.summary;
  setText(byId('app-account-matches'), String(totals.matches));
  setText(byId('app-account-wins'), String(totals.wins));
  setText(byId('app-account-win-rate'), winRate(totals));
  for (const mode of ['cpu', 'online']) {
    const counts = totals[mode];
    const { matches, wins } = counts;
    setText(byId('app-account-' + mode), `${wins} W / ${matches - wins} L · ${winRate(counts)}`);
  }
  byId('app-account-online-row').hidden = !features.online;
  byId('app-account-stage-row').hidden = !features.stages;
  const daily = dailyState ? `${dailyState.calendar?.length ?? 0} CLEARS · ${currentStreak(dailyState)}-DAY STREAK` : '—';
  setText(byId('app-account-daily'), daily);
}

async function renderAccount() {
  renderAccountRecords();
  const profile = (await appAccount.me()) ?? appAccount.profile;
  if (closet) syncWallet(profile).then(() => renderRackets());
  const providers = appAccount.providers();
  byId('ac-name').textContent = profile?.name ?? '…';
  byId('ac-status').textContent = !profile ? 'No connection.' : profile.account ? 'Signed in'
    : giftOpen() ? 'Playing as a guest · Log in by Dec 27 for a free Christmas Eve background' : 'Playing as a guest';
  byId('ac-signin').hidden = !profile || profile.account || !providers.length;
  byId('ac-apple').hidden = !providers.includes('apple');
  byId('ac-google').hidden = !providers.includes('google');
  byId('ac-nick').hidden = !profile?.account || profile.nicknameLocked;
  // The wait is the server's; counting down from when the answer arrived does not depend on the phone's date.
  nickname.has = Boolean(profile?.nickname);
  nickname.freeAt = profile?.nicknameWaitMs ? performance.now() + profile.nicknameWaitMs : 0;
  showNicknameButton();
  byId('ac-signout').hidden = !profile?.account;
  const cleared = dailyState?.calendar?.length ?? 0;
  const streak = dailyState ? currentStreak(dailyState) : 0;
  byId('ac-clears').textContent = `${cleared} ${cleared === 1 ? 'CLEAR' : 'CLEARS'}`;
  byId('ac-streak').textContent = `${streak}-DAY STREAK`;
  byId('ac-stats').hidden = !dailyState;
  showAppName(profile?.name);
  if (!appGrid) renderRackets();
}

function openAccount() {
  setMode('account');
  byId('ac-message').textContent = '';
  renderAccount();
  if (closet && !appGrid) startPreview();
}

// The coins a stage clear just paid: shown with the result when there is room for it.
const nickname = { has: false, freeAt: 0 };
let nicknameTimer;

// Once a day: until then the button is off and says how long is left.
function showNicknameButton() {
  clearTimeout(nicknameTimer);
  const left = nickname.freeAt - performance.now();
  const button = byId('ac-nick');
  button.disabled = left > 0;
  const minutes = Math.ceil(left / 60000);
  setText(byId('ac-nick-label'), left > 0
    ? `NICKNAME IN ${minutes >= 60 ? `${Math.floor(minutes / 60)}H ` : ''}${minutes % 60}M`
    : nickname.has ? 'CHANGE NICKNAME' : 'SET NICKNAME');
  if (left > 0) nicknameTimer = setTimeout(showNicknameButton, Math.min(left, 15000));
}

// The wallet from the server, then the coins of any stage cleared before signing in or while offline.
async function syncWallet(who) {
  await closet.sync(who);
  // Christmas week (christmas-gift.js): a guest hears once per visit that signing in gives the background.
  if (who && !who.account && giftOpen() && !giftHintShown) {
    giftHintShown = true;
    showNotice('LOG IN BY DEC 27 FOR A FREE CHRISTMAS EVE BACKGROUND', 8000);
  }
  closet.claimMissing(stageProgress?.cleared ?? []).then(earned => { if (earned > 0) noteCoins(earned); }, () => {});
}

let giftHintShown = false;

// The server handed out the Christmas gift just now (and gave back the coins of a player who had bought it).
function noteGift(gift) {
  showNotice(gift.refunded > 0
    ? `MERRY CHRISTMAS! CHRISTMAS EVE IS A GIFT · ${gift.refunded} COINS BACK`
    : 'MERRY CHRISTMAS! THE CHRISTMAS EVE BACKGROUND IS YOURS', 8000);
  if (mode === 'shop') renderShop();
}

// The server gave a Daily medal just now (the day it was won is over). The best one is told; after the Christmas notice if both came.
function noteMedals(medals, afterGift) {
  const best = medals.reduce((a, b) => (b.rank < a.rank ? b : a));
  const place = ['1ST', '2ND', '3RD'][best.rank - 1];
  const say = () => showNotice(`DAILY ${place} PLACE! ${racketById(best.id).name.toUpperCase()} IS YOURS`, 8000);
  if (afterGift) setTimeout(say, 8200); else say();
  if (mode === 'shop') renderShop();
}

function noteCoins(earned) {
  if (/CLEARED/.test(recordText ?? '')) recordText += ` · +${earned} COINS`;
  const label = byId('shop-coins');
  if (label && !byId('shop-coins').closest('[hidden]')) renderShop();
}

function initAppShop(storage) {
  // The account is made a little later, so the closet reaches it through the page's own variable.
  closet = createCloset(storage, {
    onClaimedChange: () => renderStages(...shownStages),
    // Only a test build lists `shopdemo` (scripts/build-portal.mjs); a store build never does, and the website has no list.
    demo: /\bshopdemo\b/.test(document.documentElement.dataset.features ?? ''),
    onBackgroundChange: applyAppBackgroundPalette,
    onGift: noteGift,
    onMedals: noteMedals,
    onUnseenChange: () => { renderUnseen(); if (mode === 'shop' && appGrid) renderRackets(); },
    onSoundChange: id => {
      sound.prepareSamples(soundSkinSamples(id));
      sendAppLook();
    },
    account: {
      wallet: () => appAccount.wallet(), buy: id => appAccount.buy(id), equip: id => appAccount.equip(id), claimStage: stage => appAccount.claimStage(stage)
    }
  });
  applyAppBackgroundPalette(closet.background);
  sound.prepareSamples(soundSkinSamples(closet.sound));
  renderUnseen();
  byId('app-sound-preview').addEventListener('click', () => previewShopSound(closet.sound));
  byId('ac-shop').hidden = false;
  byId('ac-shop').addEventListener('click', openShop);
  byId('shop-account').addEventListener('click', openAccount);
  byId('shop-buy').addEventListener('click', () => (closet.signedIn ? buySelected() : openAccount()));
  const platform = window.Capacitor?.getPlatform?.() ?? 'web';
  if (!sellsCoins()) return;
  coinStore = createCoinStore({
    plugin: window.Capacitor?.Plugins?.CoinStore, platform, closet,
    account: { me: () => appAccount.me(), get profile() { return appAccount.profile; }, redeem: proof => appAccount.redeem(proof) },
    onPaid: () => { if (mode === 'shop') renderShop(); }
  });
  coinStore.listen();
}

function mountAppMenu() {
  const slots = [
    ['cpu', '#app-cpu-setup'],
    ['join-form', '#app-join-room'], ['create', '#app-create-room'],
    ['copy-link', '#app-room-result'],
    ['room-display', '#app-room-result'],
    ['quick', '#app-multiplay-actions'], ['duo', '#app-multiplay-actions'],
    ['daily-teaser', '#app-daily-card'], ['teaser-board', '#app-daily-rankings'],
    ['shop-coins', '#app-custom-shop header'],
    ['shop-when', '#app-custom-shop'], ['shop-shelf', '#app-custom-shop'],
    ['shop-buy', '#app-shop-actions'], ['shop-coins-add', '#app-shop-actions'],
    ['shop-message', '#app-custom-shop'], ['ac-preview', '#app-equipped-preview'],
    ['ac-rackets-wrap', '#app-equipped']
  ];
  // Keep the original controls and their existing event handlers.
  for (const [id, selector] of slots) {
    document.querySelector(selector).append(byId(id));
  }
  byId('app-multiplay-actions').append(byId('app-nearby'));
  appGrid = true;
  document.documentElement.dataset.appMenu = 'grid';
  byId('shop-shelf').setAttribute('role', 'group');
  byId('shop-shelf').setAttribute('aria-label', 'Shop rackets');
  setText(byId('cpu'), 'PLAY');
  setText(byId('create'), 'CREATE ROOM');
  copyLinkLabel.classList.add('sr-only');
  copyLink.title = 'Share invite link';
  const join = joinForm.querySelector('button');
  setText(join, 'JOIN ROOM');
  join.setAttribute('aria-label', 'Join room');
  setMode(mode, lobbyMessage.textContent);
}

function selectAppRoomMode(roomMode) {
  appRoomMode = roomMode;
  for (const option of byId('app-room-modes').querySelectorAll('[data-app-room-mode]')) {
    option.setAttribute('aria-pressed', String(option.dataset.appRoomMode === roomMode));
  }
}

function initAppMenu() {
  byId('app-online-panels').hidden = !features.online;
  const choices = byId('app-main-menu');
  choices.querySelector('[data-app-open="stages"]').hidden = !features.stages;
  choices.querySelector('[data-app-open="app-daily"]').hidden = !features.daily;
  choices.querySelector('[data-app-open="shop"]').hidden = !features.shop;
  for (const button of choices.querySelectorAll('[data-app-open]')) {
    button.addEventListener('click', () => {
      if (button.dataset.appOpen === 'shop') openShop();
      else if (button.dataset.appOpen === 'stages') openStages();
      else {
        if (button.dataset.appOpen === 'multiplay') selectAppRoomMode('normal');
        setMode(button.dataset.appOpen);
        if (mode === 'app-daily') refreshDaily();
      }
    });
  }
  const modes = byId('app-cpu-modes').querySelectorAll('[data-app-cpu-mode]');
  for (const button of modes) button.addEventListener('click', () => {
    appCpuMode = button.dataset.appCpuMode;
    for (const option of modes) option.setAttribute('aria-pressed', String(option === button));
  });
  for (const button of appCpuLevels) {
    button.addEventListener('click', () => chooseCpuLevel(cpuLevels[Number(button.dataset.appCpuLevel) || 0]));
  }
  const roomModes = byId('app-room-modes').querySelectorAll('[data-app-room-mode]');
  for (const button of roomModes) button.addEventListener('click', () => selectAppRoomMode(button.dataset.appRoomMode));
  byId('app-room-refresh').addEventListener('click', () => {
    if (!hostingAppRoom() || mode !== 'waiting' || gamePaused) return;
    leave('', true);
    createRoom();
  });
  for (const button of byId('app-shop-categories').querySelectorAll('[data-app-shop-category]')) {
    button.addEventListener('click', () => showShopCategory(button.dataset.appShopCategory));
  }
  byId('app-profile').addEventListener('click', openAccount);
  mountAppMenu();
  mountCoinButton();
}

// LICENSES AND BUSINESS INFO opens as a sheet over the account screen.
function initAppLegal() {
  const sheet = byId('app-legal'), open = byId('ac-licenses'), close = byId('app-legal-close'), main = document.querySelector('main');
  if (!sheet || !open || !close) return;
  const hide = () => { sheet.hidden = true; main.inert = false; open.focus(); };
  open.addEventListener('click', () => { sheet.hidden = false; main.inert = true; close.focus(); });
  close.addEventListener('click', hide);
  sheet.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
}

function initAppDeleteWarning(onDeleted) {
  const warning = byId('app-delete-warning');
  const open = byId('ac-delete');
  const cancel = byId('app-delete-cancel');
  const confirm = byId('app-delete-confirm');
  const error = byId('app-delete-error');
  const main = document.querySelector('main');
  let allowedAt, countdown;
  let deleting = false;

  function updateCountdown() {
    const remaining = allowedAt - performance.now();
    const seconds = Math.max(0, Math.ceil(remaining / 1000));
    confirm.disabled = seconds > 0;
    setText(confirm, seconds ? `CONFIRM (${seconds})` : 'CONFIRM');
    if (seconds) countdown = setTimeout(updateCountdown, remaining - (seconds - 1) * 1000);
  }

  function close() {
    clearTimeout(countdown);
    warning.hidden = true;
    main.inert = false;
    open.focus();
  }

  open.addEventListener('click', () => {
    if (!warning.hidden) return;
    allowedAt = performance.now() + 3000;
    setText(error, '');
    updateCountdown();
    warning.hidden = false;
    main.inert = true;
    cancel.focus();
  });
  cancel.addEventListener('click', () => {
    if (!warning.hidden && !deleting) close();
  });
  warning.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    event.preventDefault();
    if (!deleting) (confirm.disabled || document.activeElement === confirm ? cancel : confirm).focus();
  });
  confirm.addEventListener('click', async () => {
    if (warning.hidden || deleting || performance.now() < allowedAt) return;
    clearTimeout(countdown);
    deleting = true;
    cancel.disabled = confirm.disabled = true;
    warning.focus();
    setText(error, '');
    setText(confirm, 'DELETING…');
    const answer = await appAccount.deleteMe().catch(() => ({ ok: false }));
    deleting = false;
    cancel.disabled = false;
    updateCountdown();
    if (answer.ok) {
      close();
      onDeleted();
    } else {
      setText(error, accountText[answer.reason] ?? 'Could not delete right now.');
      confirm.focus();
    }
  });
}

function initAppAccount(storage) {
  const platform = window.Capacitor?.getPlatform?.() ?? 'web';
  appAccount = createAccount({ base: serverBase, storage, plugins: window.Capacitor?.Plugins, platform });
  // The side column scrolls: bring the answer into view, or a refusal looks like nothing happened.
  const say = text => { byId('ac-message').textContent = text; if (text) byId('ac-message').scrollIntoView({ block: 'nearest' }); };
  // The daily card sits on the menu, with the first five to clear it; the account is one tap away from it.
  byId('daily-teaser').hidden = false;
  byId('teaser-account').hidden = false;
  dailyButton.addEventListener('click', onChallenge);
  byId('teaser-account').addEventListener('click', openAccount);
  dailyReady = true;
  appAccount.me().then(profile => {
    showAppName(profile?.name);
    refreshDaily();
  });
  for (const provider of ['apple', 'google']) {
    byId('ac-' + provider).addEventListener('click', async () => {
      say('Signing in…');
      const answer = await appAccount.signIn(provider);
      if (answer.ok) {
        say(answer.merged ? 'Signed in. Records from this phone were added to your account.' : 'Signed in.');
        refreshDaily();
      } else if (answer.reason === 'cancelled') say('');
      else say(accountText[answer.reason] ?? 'Sign-in did not work. Try again.');
      renderAccount();
    });
  }
  // The nickname is typed in the phone's own dialog: the game page switches off text editing for itself (so that holding a
  // finger on a word never brings up the selection loupe), and a native box is also the same on every phone.
  byId('ac-nick').addEventListener('click', async () => {
    const dialog = window.Capacitor?.Plugins?.Dialog;
    let value;
    try {
      const answer = dialog
        ? await dialog.prompt({ title: 'Nickname', message: '3 to 16 letters, numbers, _ or -. You can change it once a day. By saving you agree to the Terms: no offensive, hateful or personal-information names.', inputText: appAccount.profile?.nickname ?? '',
          okButtonTitle: 'Save', cancelButtonTitle: 'Cancel' })
        : { cancelled: false, value: window.prompt('Nickname (3 to 16 letters, numbers, _ or -)', appAccount.profile?.nickname ?? '') };
      if (answer.cancelled || answer.value == null) return;
      value = answer.value;
    } catch {
      return;
    }
    const result = await appAccount.setNickname(value);
    await renderAccount();
    say(result.ok ? 'Saved.' : accountText[result.reason] ?? 'Could not save.');
    refreshDaily();
  });
  byId('ac-signout').addEventListener('click', async () => {
    await appAccount.signOut();
    say('Signed out.');
    dailyState = undefined;
    renderAccount();
    refreshDaily();
  });
  byId('ac-code').addEventListener('click', async () => {
    const code = await appAccount.deleteCode();
    say(code ? `Your delete code: ${code}\nKeep it. Entering it at oddbirdle.pages.dev/delete erases your data, even after you remove the app.` : accountText.offline);
  });
  // Privacy, terms and contact open outside the game (the phone's browser or mail app).
  byId('ac-privacy').addEventListener('click', () => window.open('https://studiyo.pages.dev/en/privacy/oddbirdle/', '_blank'));
  byId('ac-terms').addEventListener('click', () => window.open('https://studiyo.pages.dev/terms/oddbirdle/#english', '_blank'));
  byId('ac-contact').addEventListener('click', () => window.open('mailto:verejohn21@gmail.com?subject=Odd%20Birdle', '_blank'));
  const showStats = () => { byId('ac-usage').firstElementChild.textContent = 'ANONYMOUS STATS: ' + (statsOff() ? 'OFF' : 'ON'); };
  byId('ac-usage').addEventListener('click', () => { setStatsOff(!statsOff()); showStats(); });
  showStats();
  initAppLegal();
  initAppDeleteWarning(() => {
    appMatchRecord.clear();
    say('Your data was deleted.');
    dailyState = undefined;
    renderAccount().then(refreshDaily);
  });
  return appAccount;
}

// The phone app: the same stage list, saved on the device only (no account, no server).
if (portal === 'app') {
  if (features.stages) {
    stagesButton.hidden = false;
    byId('cpu').textContent = 'FREE PLAY';
    stagesButton.addEventListener('click', openStages);
    resultStagesButton.addEventListener('click', () => { if (selectedStage?.daily) leave(); else openStages(); });
  }
  appAccountReady = createAppStorage().then(appStorage => {
    appMatchRecord = createMatchRecord(appStorage);
    // Nothing is sent anywhere: the request below always fails, so the clears stay on this device.
    if (features.stages) {
      stageProgress = createStageProgress({ storage: appStorage, request: () => Promise.reject(new Error('device only')), onChange: renderStages });
      renderStages([], false);
    }
    const savedGain = Number(appStorage.getItem(touchGainKey));
    if (savedGain >= 0.8 && savedGain <= 3) { touchGain = Math.min(savedGain, 2.2); showTouchGain(); }
    deviceStorage = appStorage;
    if (features.shop) initAppShop(appStorage);
    if (appMenuAvailable) initAppMenu();
    return features.daily ? initAppAccount(appStorage) : undefined;
  });
  appAccountReady.then(() => syncCloset()).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (!document.hidden) appAccountReady.then(() => syncCloset()).catch(() => {}); });
}


// Declared before the test pages below, which start a CPU game (and so read it) while the file is still loading.
const quick = { on: false, queued: false, found: undefined, finished: false };

if (testThreeTouches) {
  selectedCpuLevel = 4;
  showCpuLevel();
  window.oddBirdleTest = { solo };
  startCpu();
}

if (testEffects) {
  // A CPU Lv.4 match straight away, with a button (or number key 1-7) per effect.
  selectedCpuLevel = 4;
  showCpuLevel();
  // For scripted checks (screenshots, swings) of this test page only.
  window.oddBirdleTest = { solo };
  const panel = document.createElement('div');
  panel.id = 'effect-test';
  panel.style.cssText = 'position:fixed;left:8px;bottom:8px;display:flex;flex-wrap:wrap;gap:4px;max-width:70vw;' +
    'font:12px "Space Grotesk",system-ui,sans-serif;z-index:5';
  const note = document.createElement('span');
  note.style.cssText = 'color:var(--court);align-self:center;margin-left:6px';
  const labels = ['SHOCK', 'INVISIBLE', 'GUST', 'BALLOON', 'FREEZE', 'HIGH NET', 'LOW NET'];
  const trigger = index => {
    const started = mode === 'solo' && solo.triggerEffect(effectIds[index]);
    note.textContent = started ? labels[index] : 'wait for a live rally';
  };
  // The three trial effects (keys 8, 9, 0): not in the live random pool.
  const triggerTrial = index => {
    const started = mode === 'solo' && solo.triggerEffect(trialEffectIds[index]);
    note.textContent = started ? trialEffectLabels[index] : 'wait for a live rally';
  };
  trialEffectIds.forEach((id, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${index === 2 ? 0 : index + 8} ${trialEffectLabels[index]}`;
    button.dataset.trial = id;
    button.style.cssText = 'padding:6px 8px;border:0;background:var(--court);color:var(--ink);cursor:pointer;font:inherit;outline:2px dashed var(--ink)';
    button.addEventListener('click', () => triggerTrial(index));
    panel.append(button);
  });
  effectIds.forEach((id, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${index + 1} ${labels[index]}`;
    button.style.cssText = 'padding:6px 8px;border:0;background:var(--court);color:var(--ink);cursor:pointer;font:inherit';
    button.addEventListener('click', () => trigger(index));
    panel.append(button);
  });
  // Net sizes to compare: choosing one sets it for HIGH/LOW NET from now on and starts the effect.
  const sizes = [['highNet', 5, [1.6, 2, 2.2]], ['lowNet', 6, [0.5, 0.4, 0.3]]];
  const chosen = { highNet: 2, lowNet: 0.3 };
  for (const [id, index, options] of [...sizes].reverse()) {
    const group = document.createElement('div');
    group.style.cssText = 'display:flex;gap:4px;width:100%';
    const label = document.createElement('span');
    label.textContent = labels[index] + ' size';
    label.style.cssText = 'color:var(--court);align-self:center;min-width:92px';
    group.append(label);
    for (const size of options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.net = id;
      button.textContent = `x${size}`;
      button.style.cssText = 'padding:6px 8px;border:0;background:var(--court);color:var(--ink);cursor:pointer;font:inherit';
      button.addEventListener('click', () => {
        solo.setNetScale(id, size);
        for (const other of group.querySelectorAll('button')) other.style.outline = other === button ? '2px solid var(--ink)' : '';
        trigger(index);
        note.textContent = `${labels[index]} x${size}`;
      });
      if (size === chosen[id]) button.style.outline = '2px solid var(--ink)';
      group.append(button);
    }
    panel.prepend(group);
  }
  // How long INVISIBLE lasts: choosing a time sets it from now on and starts the effect.
  const spans = [['invisible', 1, [1, 1.5, 2, 3]]];
  for (const [id, index, options] of spans) {
    const group = document.createElement('div');
    group.style.cssText = 'display:flex;gap:4px;width:100%';
    const label = document.createElement('span');
    label.textContent = labels[index] + ' time';
    label.style.cssText = 'color:var(--court);align-self:center;min-width:92px';
    group.append(label);
    for (const seconds of options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.span = id;
      button.textContent = `${seconds}s`;
      button.style.cssText = 'padding:6px 8px;border:0;background:var(--court);color:var(--ink);cursor:pointer;font:inherit';
      button.addEventListener('click', () => {
        solo.setEffectSeconds(id, seconds);
        for (const other of group.querySelectorAll('button')) other.style.outline = other === button ? '2px solid var(--ink)' : '';
        trigger(index);
        note.textContent = `${labels[index]} ${seconds}s`;
      });
      if (seconds === 1) button.style.outline = '2px solid var(--ink)';
      group.append(button);
    }
    panel.prepend(group);
  }
  panel.append(note);
  document.body.append(panel);
  // The panel covers part of the floor, where the lights and their gap are: fold it away with the button or H.
  const foldPanel = document.createElement('button');
  foldPanel.type = 'button';
  foldPanel.style.cssText = 'padding:6px 8px;border:0;background:var(--court);color:var(--ink);cursor:pointer;font:inherit';
  let panelOpen = true;
  const showPanel = () => {
    for (const child of panel.children) if (child !== foldPanel) child.hidden = !panelOpen;
    foldPanel.textContent = panelOpen ? 'FOLD (H)' : 'PANEL \u25b8 (H)';
  };
  foldPanel.addEventListener('click', () => { panelOpen = !panelOpen; showPanel(); foldPanel.blur(); });
  panel.prepend(foldPanel);
  document.addEventListener('keydown', event => {
    if (event.key.toLowerCase() === 'h') { panelOpen = !panelOpen; showPanel(); }
  });
  showPanel();
  document.addEventListener('keydown', event => {
    const index = Number(event.key) - 1;
    if (index >= 0 && index < effectIds.length) trigger(index);
    if (event.key === '8' || event.key === '9' || event.key === '0') triggerTrial(event.key === '0' ? 2 : Number(event.key) - 8);
  });
  startCpu();
}


// While playing online: measure the round trip (a tiny ping the server echoes) and note how late
// packets are running. Every 2 seconds, or every second with the readout on.
setInterval(() => {
  if (mode !== 'online' || socket?.readyState !== WebSocket.OPEN) return;
  send({ type: 'ping', t: performance.now() });
  netMeter.late(playback.stats.jitterP95);
}, debugNet ? 1000 : 2000);

// ?debug=net: a small readout of how the connection is doing, for checking on a phone.
if (debugNet) {
  const panel = document.createElement('pre');
  panel.id = 'net-debug';
  panel.style.cssText = 'position:fixed;left:4px;top:4px;margin:0;padding:4px 6px;background:rgba(0,0,0,.74);color:#9fe870;' +
    'font:11px/1.35 ui-monospace,Menlo,monospace;z-index:9;pointer-events:none;white-space:pre';
  document.body.append(panel);
  const window10 = 10000;
  let lastStates = 0;
  let lastStatesAt = performance.now();
  let statesPerSecond = 0;
  setInterval(() => {
    const now = performance.now();
    netDebug.rtts = netDebug.rtts.filter(entry => now - entry.at < window10);
    netDebug.frames = netDebug.frames.filter(time => now - time < window10);
    statesPerSecond = (netDebug.states - lastStates) / ((now - lastStatesAt) / 1000);
    lastStates = netDebug.states;
    lastStatesAt = now;
  }, 1000);
  const median = list => list.length ? list.slice().sort((a, b) => a - b)[Math.floor(list.length / 2)] : undefined;
  setInterval(() => {
    const now = performance.now();
    const stats = playback.stats;
    const rtts = netDebug.rtts.map(entry => entry.rtt);
    const gaps = netDebug.frames.slice(1).map((time, i) => time - netDebug.frames[i]);
    const inLastSecond = netDebug.frames.filter(time => now - time < 1000).length;
    const link = navigator.connection;
    const round = value => (value === undefined ? '-' : Math.round(value));
    const online = mode === 'online';
    panel.textContent = [
      `${oldNet ? 'OLD net behaviour' : beforeNet ? 'BEFORE (no burst cushion)' : 'new net behaviour'} | mode ${mode} | ${online ? 'ping ' + round(rtts.at(-1)) + 'ms (median ' + round(median(rtts)) + ', worst ' + round(Math.max(...rtts, 0)) + ')' : 'not in an online match'}`,
      online ? `snapshots ${statesPerSecond.toFixed(0)}/s | late p95 ${round(stats.jitterP95)}ms` : '',
      online ? `buffer ${round(stats.bufferMs)}ms | speed ${round(stats.rate * 100)}% | guessed ${(stats.starved / Math.max(1, stats.frames) * 100).toFixed(1)}% of frames` : '',
      `fps ${inLastSecond} | worst frame gap ${round(Math.max(...gaps, 0))}ms | ${racketIsTouch ? 'touch' : 'mouse'} | dpr ${devicePixelRatio}`,
      link ? `network ${link.effectiveType ?? '?'} est. rtt ${link.rtt ?? '?'}ms ${link.downlink ?? '?'}Mbps${link.saveData ? ' save-data' : ''}` : 'network (not reported by this browser)'
    ].filter(Boolean).join('\n');
  }, 250);
}

if (testShapes) {
  // ?test=shapes: a CPU match straight away, with a foldable panel to pin the shuttle's shape and size,
  // pick the CPU level and switch random effects on or off. Pinned choices apply from the next serve.
  selectedCpuLevel = 4;
  showCpuLevel();
  solo.setEffects(false);
  const shapeNames = ['tri', 'circle', 'square', 'bar', 'diamond', 'hex', 'star', '{', 'y', 'o', '}', 'L'];
  const sizeNames = ['S', 'M', 'L'];
  const choice = { shape: undefined, size: undefined, effects: false };
  const box = document.createElement('div');
  box.id = 'shape-test';
  // Its own dark backing so it reads on top of the court; fold it away (button or H) to see everything.
  box.style.cssText = 'position:fixed;left:8px;bottom:8px;max-width:min(560px, calc(100vw - 16px));z-index:5;padding:6px;' +
    'background:var(--page);font:12px "Space Grotesk",system-ui,sans-serif;color:var(--court)';
  const fold = document.createElement('button');
  fold.type = 'button';
  const body = document.createElement('div');
  body.style.cssText = 'display:flex;flex-direction:column;gap:4px;margin-bottom:4px';
  const base = 'padding:6px 8px;border:0;cursor:pointer;font:inherit;';
  const paint = (button, on) => {
    button.style.cssText = base + (on ? 'background:var(--court);color:var(--ink)' : 'background:transparent;color:var(--court);outline:1px solid var(--court)');
  };
  const group = (title, options, selected, pick) => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;align-items:center';
    const label = document.createElement('span');
    label.textContent = title;
    label.style.cssText = 'min-width:46px';
    row.append(label);
    const buttons = options.map(([text, value]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      paint(button, selected() === value);
      button.addEventListener('click', () => {
        pick(value);
        buttons.forEach(([other, otherValue]) => paint(other, selected() === otherValue));
      });
      return [button, value];
    });
    buttons.forEach(([button]) => row.append(button));
    body.append(row);
  };
  const apply = () => solo.setShuttle({ shape: choice.shape, size: choice.size });
  group('shape', [['RANDOM', undefined], ...Array.from({ length: shapeCount }, (_, i) => [shapeNames[i] ?? `#${i}`, i])],
    () => choice.shape, value => { choice.shape = value; apply(); });
  group('size', [['RANDOM', undefined], ...shuttleSizeOptions.map((px, i) => [`${sizeNames[i] ?? i} ${px}`, i])],
    () => choice.size, value => { choice.size = value; apply(); });
  group('CPU', [1, 2, 3, 4, 5].map(level => [`Lv${level}`, level]), () => selectedCpuLevel,
    value => { selectedCpuLevel = value; showCpuLevel(); startCpu(); });
  group('effects', [['OFF', false], ['ON', true]], () => choice.effects, value => { choice.effects = value; solo.setEffects(value); });
  const restart = document.createElement('button');
  restart.type = 'button';
  restart.textContent = 'RESTART MATCH';
  paint(restart, true);
  restart.addEventListener('click', () => { startCpu(); restart.blur(); });
  body.append(restart);
  const showPanel = open => {
    body.hidden = !open;
    fold.textContent = open ? 'SHAPES ▾  (H)' : 'SHAPES ▸  (H)';
    paint(fold, true);
  };
  let open = true;
  fold.addEventListener('click', () => { open = !open; showPanel(open); fold.blur(); });
  document.addEventListener('keydown', event => {
    if (event.key.toLowerCase() === 'h') { open = !open; showPanel(open); }
  });
  showPanel(true);
  box.append(body, fold);
  document.body.append(box);
  startCpu();
}

if (onlyEffectTest) {
  // No panel on screen. Only the chosen effect comes up; &fast=1 makes it come sooner.
  selectedCpuLevel = 4;
  showCpuLevel();
  solo.setOnlyEffect(onlyEffectTest);
  startCpu();
}

// ?test=netcord: a CPU Lv.3 match without effects, and a button (or N) that sends the shuttle from your side at the tape.
if (testParams.get('test') === 'netcord') {
  selectedCpuLevel = 3;
  showCpuLevel();
  solo.setEffects(false);
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'N  SHOT AT THE TAPE';
  button.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:5;padding:8px 12px;border:0;cursor:pointer;' +
    'background:var(--court);color:var(--ink);font:650 13px "Space Grotesk",system-ui,sans-serif';
  const note = document.createElement('span');
  note.style.cssText = 'position:fixed;left:8px;bottom:44px;z-index:5;color:var(--court);font:12px "Space Grotesk",system-ui,sans-serif';
  const shoot = () => {
    const sent = mode === 'solo' && solo.testNetCord();
    note.textContent = sent ? '' : 'wait for a live rally';
    button.blur();
  };
  button.addEventListener('click', shoot);
  document.addEventListener('keydown', event => { if (event.key.toLowerCase() === 'n' && !event.repeat) shoot(); });
  document.body.append(button, note);
  startCpu();
}

// ?test=bombout (this computer only, also in the app build): a BOMB match and a button (or B) that sends your bomb out over the far line, to watch the
// next bomb wait at its serve spot.
if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && new URLSearchParams(location.search).get('test') === 'bombout') {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'B  BOMB OUT';
  button.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:5;padding:8px 12px;border:0;cursor:pointer;' +
    'background:var(--court);color:var(--ink);font:650 13px "Space Grotesk",system-ui,sans-serif';
  const shoot = () => {
    if (mode === 'solo' && solo.view().phase === 'live') solo.testShot({ x: 300, y: 150, vx: 900, vy: -300, hitter: 'left' });
    button.blur();
  };
  button.addEventListener('click', shoot);
  document.addEventListener('keydown', event => { if (event.key.toLowerCase() === 'b' && !event.repeat) shoot(); });
  document.body.append(button);
  window.oddBirdleBombOut = shoot;
  window.oddBirdleView = () => solo.view();
  // F (or oddBirdleFloor) drops it on your own floor instead; &rules=hot plays HOT POTATO.
  window.oddBirdleFloor = () => mode === 'solo' && solo.view().phase === 'live' && solo.testShot({ x: 200, y: 300, vx: 0, vy: 300, hitter: 'left' });
  document.addEventListener('keydown', event => { if (event.key.toLowerCase() === 'f' && !event.repeat) window.oddBirdleFloor(); });
  const hot = new URLSearchParams(location.search).get('rules') === 'hot';
  startCpu({ rules: { ...(hot ? hotPotatoRules : bombRallyRules), cpuLevel: 1, points: 15 } });
}

if (testJuice) {
  // A CPU Lv.4 match straight away, with a switch per touch and a reset for the hint and records.
  selectedCpuLevel = 4;
  showCpuLevel();
  const names = ['1 Squash', '2 Dust', '3 Score pop', '4 First hint', '5 First win'];
  const panel = document.createElement('div');
  panel.id = 'juice-test';
  panel.style.cssText = 'position:fixed;left:8px;bottom:8px;display:flex;flex-wrap:wrap;gap:4px;max-width:calc(100vw - 16px);' +
    'font:12px "Space Grotesk",system-ui,sans-serif;z-index:5';
  const style = (button, on) => {
    button.setAttribute('aria-pressed', String(on));
    button.style.cssText = 'padding:6px 8px;border:0;cursor:pointer;font:inherit;' +
      (on ? 'background:var(--court);color:var(--ink)' : 'background:transparent;color:var(--court);text-decoration:line-through;opacity:.6');
  };
  juiceKeys.forEach((key, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = names[index];
    style(button, juice[key]);
    button.addEventListener('click', () => {
      juice[key] = !juice[key];
      style(button, juice[key]);
    });
    panel.append(button);
  });
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = 'Reset hint + records';
  reset.style.cssText = 'padding:6px 8px;border:1px solid var(--court);background:transparent;color:var(--court);cursor:pointer;font:inherit';
  reset.addEventListener('click', () => {
    resetJuiceRecords(storage);
    beatenThisVisit.clear();
    Object.assign(hint, { shown: true, fading: undefined });
    recordText = '';
    reset.blur();
  });
  panel.append(reset);
  document.body.append(panel);
  startCpu();
}

// QUICK MATCH: play the CPU right away and wait for another player in the background.
// Only players who are actually here (tab visible, recent input) wait, so a match
// can start straight away with no accept step.
const idleMs = 30000;
let lastInput = performance.now();
for (const type of ['pointermove', 'pointerdown', 'keydown']) {
  document.addEventListener(type, () => { lastInput = performance.now(); }, { passive: true });
}

function showQueueStatus() {
  // Only for the first countdown after a match is found, not for rematches.
  const found = quick.on && mode === 'online' && quick.found !== undefined;
  const looking = quick.on && mode === 'solo';
  const idle = performance.now() - lastInput >= idleMs;
  const lookingText = gamePaused || breakPending ? 'Matchmaking paused' : idle ? 'Move to keep searching…' : 'Looking for a player…';
  queueStatus.hidden = !(found || looking);
  queueStatus.toggleAttribute('data-found', found);
  setText(queueStatus, found ? 'Opponent found!' : looking ? lookingText : '');
}

function updateQueue() {
  const want = !gamePaused && !breakPending && quick.on && mode === 'solo' && document.visibilityState === 'visible' &&
    performance.now() - lastInput < idleMs;
  if (want !== quick.queued && socket?.readyState === WebSocket.OPEN) {
    send({ type: want ? 'queue' : 'unqueue', restartBarrier: coordinatedBreak, touchLimit: want ? threeTouchLimit : undefined });
    if (!want) quick.queued = false;
  }
  showQueueStatus();
}
setInterval(updateQueue, 1000);
document.addEventListener('visibilitychange', updateQueue);

function backToQuick(abortReason) {
  if (abortReason) track('quick_match_abort');
  leave('', true);
  startCpu();
  connect({ type: 'queue' }, 'quick');
}

document.querySelector('#quick').addEventListener('click', () => afterMatchBreak(() => {
  if (hostingAppRoom()) leave('', true);
  quick.on = true;
  track('quick_match_enter');
  startCpu();
  // Looking for a player starts once the guide (if any) is gone, so nobody is matched while reading it.
  guideBeforeCountdown(() => { if (quick.on && mode === 'solo' && !socket) connect({ type: 'queue' }, 'quick'); });
  showQueueStatus();
}));
joinForm.addEventListener('submit', event => {
  event.preventDefault();
  const code = normalizeRoomCode(codeInput.value);
  if (!code) {
    setMode(hostingAppRoom() ? mode : 'join', 'Room not found.', 'join');
    codeInput.focus();
    return;
  }
  if (appGrid && mode === 'waiting' && code === roomCode.value) {
    codeInput.blur();
    codeInput.value = '';
    startDuo();
    return;
  }
  if (hostingAppRoom()) leave('', true);
  if (coordinatedBreak) afterMatchBreak(() => connect({ type: 'join', code }));
  else connect({ type: 'join', code });
});
codeInput.addEventListener('input', () => {
  if (appGrid && !joinForm.hidden) setAppRoomStatus('join', '');
  else if (mode === 'join' && !socket) setMode('join');
});
// Inside a stage, back returns to the stage cards, not the main menu.
function backToParent() {
  if (mode === 'account' && byId('app-legal') && !byId('app-legal').hidden) {
    byId('app-legal-close').click();
    return;
  }
  if (mode === 'account' && !byId('app-delete-warning').hidden) {
    byId('app-delete-cancel').click();
    return;
  }
  if (appGrid && ['join', 'connecting', 'waiting'].includes(mode)) {
    leave();
    setMode('multiplay');
  } else if (appGrid && mode === 'solo' && freePlayCpu && !selectedStage && !duo) {
    leave();
    setMode('app-cpu');
  } else if (stagesOn && mode === 'solo' && selectedStage?.daily) leave();
  else if (stagesOn && mode === 'solo' && selectedStage) openStages();
  else leave();
}
back.addEventListener('click', backToParent);

// GamePix has no links out of the game, so there the room code itself is what gets copied.
const copyLabel = canShareCard ? 'SHARE INVITE' : closedPortal ? 'COPY CODE' : 'COPY LINK';
let copyReset;
setText(copyLinkLabel, copyLabel);
function showCopyResult(label) {
  setText(copyLinkLabel, label);
  if (appGrid) showNotice('INVITE LINK COPIED');
  clearTimeout(copyReset);
  copyReset = setTimeout(() => setText(copyLinkLabel, copyLabel), 1600);
}
copyLink.addEventListener('click', async () => {
  // On a portal, invite links stay on the portal (CrazyGames) or point at our site.
  const link = canShareCard ? inviteUrl(roomCode.value, siteUrl) : portalInviteLink(roomCode.value) ?? inviteUrl(roomCode.value, portal ? siteUrl : location.href);
  if (canShareCard) {
    // The phone app: the system share sheet, with the room code and a link that opens the game in a browser.
    const outcome = await shareInvite({ text: `Play Odd Birdle with me! Room code: ${roomCode.value}`, url: link });
    if (outcome === 'shared') track('link_copy');
    if (outcome !== 'unavailable') return;
  }
  try {
    await navigator.clipboard.writeText(link);
    showCopyResult('COPIED');
    track('link_copy');
    return;
  } catch {
    // Older or locked-down browsers: fall back to a temporary selection.
  }
  const field = document.createElement('textarea');
  field.value = link;
  field.setAttribute('readonly', '');
  field.className = 'sr-only';
  document.body.append(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  if (copied) {
    showCopyResult('COPIED');
    track('link_copy');
  }
  else setMode('waiting', link);
});

// Opening an invite link joins that room straight away, then tidies the address bar.
// CPU pause also withdraws matchmaking. A real online match continues on the
// server; only this client's scene, sound and input pause, with a clear warning.
onPortalPause(paused => {
  if (gamePaused === paused) return;
  gamePaused = paused;
  lastFrame = undefined;
  accumulator = 0;
  if (paused) {
    setRacket(null);
    setPlaying(false);
    if (quick.on && mode === 'solo' && socket) {
      quick.queued = false;
      // Closing also covers a start already in flight: callbacks from this old
      // socket are ignored, so a paused player cannot be moved into a match.
      leave('', true);
    }
  } else {
    resetPrediction();
    if (mode === 'online' && onlineView && Number.isFinite(latestOnlineTime)) {
      playback.reset();
      playback.push(latestOnlineTime, onlineView, performance.now());
    }
    lastInput = performance.now();
    if (quick.on && mode === 'solo' && !socket) connect({ type: 'queue' }, 'quick');
  }
  showPauseState();
  updateQueue();
});

initPortal().then(() => {
  loadingStart();
  const invitedRoom = roomFromLink(location.href) ?? normalizeRoomCode(portalInviteRoom());
  if (invitedRoom) {
    if (!portal) history.replaceState(null, '', location.pathname);
    codeInput.value = invitedRoom;
    if (coordinatedBreak) setMode('join');
    else connect({ type: 'join', code: invitedRoom }, 'link');
  } else if (isInstantMultiplayer()) {
    // A CrazyGames party leader: skip the menu and open a room to invite friends into.
    connect({ type: 'create' });
  }
  // An invite accepted while already in the game: leave whatever is going on and join.
  onJoinRoom(code => {
    const room = normalizeRoomCode(code);
    if (!room) return;
    if (socket) leave();
    codeInput.value = room;
    connect({ type: 'join', code: room }, 'link');
  });
  sound.setPortalMuted(portalMuted());
  onPortalMute(muted => {
    sound.setPortalMuted(muted);
    showSoundState();
  });
  showSoundState();
  loadingStop();
});
// The app (Android, iOS): the back button (Android only), and pausing while the app is in the background (app-shell.js).
let appShell;
if (portal === 'app') {
  import('./app-shell.js').then(({ startAppShell }) => { appShell = startAppShell({
    state: () => ({ mode, phase: currentView().phase, guideOpen }),
    setPaused: setAppPaused,
    toMenu: () => { if (appGrid || mode === 'account') backToParent(); else leave(); },
    wakeAudio: () => sound.wake(),
    sleepAudio: () => sound.sleep()
  }); }).catch(error => console.error('Odd Birdle app shell failed', error));
  // Errors go to the server (kind and place only): a broken screen shows up without anyone having to write in.
  {
    const platform = window.Capacitor?.getPlatform?.() ?? 'web';
    let version = 'unknown';
    const known = ['menu', 'solo', 'online', 'stages', 'account', 'join', 'waiting', 'connecting'];
    window.Capacitor?.Plugins?.App?.getInfo?.()?.then?.(info => { version = `${info.version}(${info.build})`; }).catch?.(() => {});
    reportAppError = createErrorReporter({
      platform, mode: () => known.includes(mode) ? mode : 'other', get version() { return version; },
      send: report => fetch(new URL('api/app/v1/error', serverBase), {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...report, version }), keepalive: true
      }).catch(() => {})
    });
    window.addEventListener('error', event => reportAppError(event.error ?? event.message, placeOf(event.error, event.filename ? `${event.filename.split('/').pop()}:${event.lineno}` : '')));
    window.addEventListener('unhandledrejection', event => reportAppError(event.reason, 'promise:' + placeOf(event.reason)));
  }
  // An invite link opened with the app installed (the site's /join/CODE address): straight into that room.
  let inviteTimer;
  let lastInvite = { room: '', at: 0 };
  const openInvite = url => {
    const room = roomFromInvite(url);
    if (!room || !features.online) return;
    // The same link can arrive twice (as the launch link and as the open event): the second one changes nothing.
    if (room === lastInvite.room && Date.now() - lastInvite.at < 8000) return;
    lastInvite = { room, at: Date.now() };
    // Whatever was going on ends here (a running match was held by the app going to the background): the invite wins.
    if (mode !== 'menu') leave();
    appShell?.release();
    // The link arrives while the app is still coming back from the background, and the game is held until that is over:
    // wait for it (a few seconds at most) and then go in.
    clearInterval(inviteTimer);
    let waited = 0;
    const go = () => {
      if (gamePaused && waited < 6000) return false;
      clearInterval(inviteTimer);
      if (socket) leave();
      codeInput.value = room;
      connect({ type: 'join', code: room }, 'link');
      return true;
    };
    if (go()) return;
    inviteTimer = setInterval(() => { waited += 150; go(); }, 150);
  };
  try {
    const appPlugin = window.Capacitor?.Plugins?.App;
    appPlugin?.addListener?.('appUrlOpen', event => openInvite(event?.url));
    // The app was not running: the link that started it.
    appPlugin?.getLaunchUrl?.()?.then?.(launch => { if (launch?.url) setTimeout(() => openInvite(launch.url), 600); }).catch?.(() => {});
  } catch { /* no App plugin in a browser preview */ }
}
trackVisit();
trackAppDay();
document.addEventListener('visibilitychange', () => { if (!document.hidden) trackAppDay(); });
startHeartbeat(() => mode === 'solo' ? 'cpu' : mode === 'online' ? 'online' : 'menu');

// Sound can only start from a click, tap or key press.
for (const type of ['pointerdown', 'keydown']) {
  document.addEventListener(type, () => sound.unlock(), { capture: true });
}
function showSoundState() {
  // Shows what is heard: a portal mute shows as muted even if the button was left on.
  soundToggle.setAttribute('aria-pressed', String(!sound.audible));
  const label = sound.portalMuted ? 'Sound muted by the portal' : sound.enabled ? 'Mute sound' : 'Turn sound on';
  soundToggle.setAttribute('aria-label', label);
  soundToggle.title = label;
}
soundToggle.addEventListener('click', () => {
  sound.toggle();
  showSoundState();
});
showSoundState();
// Full screen: the main site's own page only (portals have their own, and an embed frame may not allow it).
if (!portal && fullscreenSupported()) {
  const showFullscreenState = () => {
    const on = Boolean(fullscreenElement());
    document.querySelector('main').toggleAttribute('data-fullscreen', on);
    fullscreenToggle.setAttribute('aria-pressed', String(on));
    fullscreenToggle.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen');
    fullscreenToggle.title = on ? 'Leave full screen' : 'Full screen';
  };
  fullscreenToggle.hidden = false;
  fullscreenToggle.addEventListener('click', () => { toggleFullscreen(document.querySelector('main')); fullscreenToggle.blur(); });
  for (const type of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(type, showFullscreenState);
}
function playAgain() {
  if (gamePaused || breakPending || rematchReady) return;
  // A daily try is a new try on the server (it counts), not a plain restart.
  if (mode === 'solo' && selectedStage?.daily) { startDaily(); return; }
  const rematch = currentView().phase === 'finished' || onlineView?.phase === 'finished';
  const restart = () => {
    if (currentView().phase === 'finished' || onlineView?.phase === 'finished') {
      track('rematch', { mode: mode === 'solo' ? 'cpu' : 'online' });
    }
    // Online matches reset this flag only when a new 'start' arrives.
    if (mode === 'solo') {
      finishedNoted = false;
      track('game_start', { mode: 'cpu', level: selectedCpuLevel ?? 'random' });
      matchStats.reset();
      restartCpu();
      if (selectedStage) showStageIntro();
      else flagYou();
    }
    else {
      rematchReady = true;
      rematchStatus = 'Waiting for opponent…';
      send({ type: 'restart', round: onlineRound });
    }
  };
  if (rematch) afterMatchBreak(restart, { rematch: true });
  else restart();
}
gameControl.addEventListener('click', playAgain);
playAgainButton.addEventListener('click', playAgain);
toMenuButton.addEventListener('click', () => leave());
// After a match, Enter, Space or R also plays again (not while typing a room code).
document.addEventListener('keydown', event => {
  if (resultActions.hidden || event.repeat || event.target?.closest?.('input, textarea, button')) return;
  if (event.key !== 'Enter' && event.key !== ' ' && event.key.toLowerCase() !== 'r') return;
  event.preventDefault();
  playAgain();
});
resize();
new ResizeObserver(resize).observe(court);
requestAnimationFrame(frame);
