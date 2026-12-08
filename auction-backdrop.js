import { center, floor, height, width } from './game.js';
import { mix, standsBottom } from './stands.js';
import { ceilingBand } from './ceiling-band.js';

export const auctionPalette = Object.freeze({
  court: '#eae4d5', ink: '#51483a', floor: '#c8bda6', line: '#8d795a', net: '#75654e'
});
export const auctionStandsPalette = Object.freeze({
  ...auctionPalette, court: mix(auctionPalette.court, '#ddc69f', 0.7), ink: mix(auctionPalette.ink, '#604831', 0.75)
});

const wall = mix('#918053', auctionPalette.ink, 0.1);
const bay = mix('#af9667', auctionPalette.ink, 0.09);
const panel = mix('#685136', auctionPalette.ink, 0.09);
const brass = mix('#dfb65e', auctionPalette.court, 0.08);
const railFace = mix(brass, '#a78347', 0.43);
const bright = '#ffe2a1';
const caseFrame = mix('#cca253', auctionPalette.ink, 0.05);
const glass = mix('#aeb19d', auctionPalette.ink, 0.06);
const suit = mix(mix('#6c5646', auctionPalette.ink, 0.11), '#715f46', 0.55);
const latticeInk = mix(auctionPalette.court, mix('#a9874f', auctionPalette.ink, 0.15), 0.16);
const wallTint = mix(auctionPalette.court, '#d2af64', 0.24);
const emptyBay = [52, 202];
const tau = Math.PI * 2;

export const auctionStandsStructure = Object.freeze({
  pillar: mix(wall, '#cdb17a', 0.59),
  rail: mix(wall, '#c09e63', 0.54),
  board: mix(wall, '#9b8259', 0.53)
});

function rect(c, x, y, w, h, color) {
  if (w <= 0 || h <= 0) return;
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

function polygon(c, color, points) {
  c.fillStyle = color;
  c.beginPath();
  points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.closePath();
  c.fill();
}

function stroke(c, color, thickness, points) {
  c.strokeStyle = color;
  c.lineWidth = thickness;
  c.beginPath();
  points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.stroke();
}

function circle(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}

function sparkles(c, p, spots) {
  if (p.reduced) return;
  for (const [x, y, beat, size] of spots) {
    const strength = Math.max(0, Math.cos(tau * (p.t / 3.2 - beat))) ** 11;
    if (strength <= 0.07) continue;
    const r = 1 + size * strength, inner = r * 0.2;
    c.save();
    c.globalAlpha *= strength * 0.85;
    polygon(c, '#fff0b7', [[x, y-r], [x+inner, y-inner], [x+r, y], [x+inner, y+inner],
      [x, y+r], [x-inner, y+inner], [x-r, y], [x-inner, y-inner]]);
    c.restore();
  }
}

// Keep the wall's pattern aligned to world coordinates. It can end at either screen edge or the net.
function drawCourtWall(c, x0, x1) {
  const bottom = 348;
  const wash = c.createLinearGradient(0, standsBottom, 0, bottom);
  wash.addColorStop(0, wallTint);
  wash.addColorStop(1, auctionPalette.court);
  rect(c, x0, standsBottom, x1 - x0, bottom - standsBottom, wash);
  const strokes = c.createLinearGradient(0, standsBottom, 0, bottom);
  strokes.addColorStop(0, latticeInk);
  strokes.addColorStop(1, latticeInk + '00');
  c.save();
  c.beginPath();
  c.rect(x0, standsBottom, x1 - x0, bottom - standsBottom);
  c.clip();
  c.strokeStyle = strokes;
  c.lineWidth = 1.55;
  c.beginPath();
  const pitch = 50, slope = 0.89;
  for (const direction of [-1, 1]) {
    const start = Math.floor((x0 - bottom * slope - pitch) / pitch) * pitch;
    for (let x = start; x < x1 + bottom * slope + pitch; x += pitch) {
      c.moveTo(x + direction * slope * standsBottom, standsBottom);
      c.lineTo(x + direction * slope * bottom, bottom);
    }
  }
  c.stroke();
  c.restore();
}

function court(c, { span: [from, to] }) {
  rect(c, from, standsBottom, to - from, floor - standsBottom, auctionPalette.court);
  rect(c, from, floor, to - from, height - floor, auctionPalette.floor);
  drawCourtWall(c, from, to);
}

// The framed bays repeat in world coordinates, so one cut by the court's edge carries on in the strip beyond it.
function bays(c, from, to) {
  for (let x = 48 + Math.ceil((from - 48 - 110) / 130) * 130; x - 2 < to; x += 130) {
    rect(c, x-2, 7, 112, 49, mix(wall, panel, 0.7));
    rect(c, x, 9, 108, 45, bay);
    stroke(c, brass, 2, [[x,52], [x,9], [x+108,9]]);
    rect(c, x+4, 13, 100, 3, mix(bay, bright, 0.35));
    for (const dx of [16, 92]) {
      polygon(c, brass, [[x+dx,17], [x+dx+3,20], [x+dx,23], [x+dx-3,20]]);
    }
  }
}

function scenery(c) {
  rect(c, 0, 0, width, standsBottom, wall);
  rect(c, 0, 1, width, 3, brass);
  bays(c, 0, width);
}

function trim(c, { trim: { kind, top, h } }) {
  if (kind === 'step') {
    c.globalAlpha *= 0.3;
    rect(c, 30, top, 840, h - 1, brass);
    return;
  }
  drawRail(c, 0, width);
}

function drawRail(c, from, to) {
  rect(c, from, 153, to-from, 9, railFace);
  rect(c, from, 153, to-from, 1.15, bright);
  const firstGem = 30 + Math.ceil((from - 30) / 60) * 60;
  for (let x = firstGem; x < to; x += 60) {
    polygon(c, bright, [[x,154], [x+3.4,157.5], [x,161], [x-3.4,157.5]]);
  }
}

function display(c, p) {
  if (p.display === false) return;
  if (p.half === 1) {
    c.translate(width, 0);
    c.scale(-1, 1);
  }
  rect(c, 66, 6, 122, 152, wall);
  rect(c, 70, 10, 114, 144, panel);
  polygon(c, bay, [[70,12], [96,12], [83,137], [70,137]]);
  polygon(c, bay, [[184,12], [158,12], [170,137], [184,137]]);
  polygon(c, mix(panel, '#f2dfa9', 0.46), [[117,12], [137,12], [171,134], [84,134]]);
  rect(c, 88, 35, 78, 93, caseFrame);
  stroke(c, bright, 3.5, [[89,127], [89,35], [166,35]]);
  rect(c, 93, 40, 68, 83, glass);
  polygon(c, mix(glass, '#f2dfa9', 0.45), [[95,40], [106,40], [156,122], [145,122]]);
  stroke(c, bright, 1.8, [[94,42], [94,123], [160,123]]);
  const outline = [[109,62], [145,62], [154,73], [127,98], [100,73]];
  polygon(c, '#9fc1c6', outline);
  polygon(c, '#d4ded3', [[109,62], [127,62], [118,73], [100,73]]);
  polygon(c, '#789da0', [[145,62], [154,73], [127,98], [136,73]]);
  stroke(c, '#6d8f95', 1.05, [...outline, outline[0]]);
  stroke(c, '#6d8f95', 0.8, [[100,73], [154,73]]);
  stroke(c, '#6d8f95', 0.8, [[109,62], [118,73], [127,98], [136,73], [145,62]]);
  rect(c, 82, 127, 91, 11, brass);
  rect(c, 83, 128, 89, 1.6, bright);
  rect(c, 88, 138, 79, 18, panel);
  rect(c, 94, 140, 67, 12, caseFrame);
  rect(c, 98, 142, 59, 8, panel);
  polygon(c, bright, [[127,143], [130,146], [127,149], [124,146]]);
  for (const x of [75, 178]) rect(c, x, 16, 2.5, 105, brass);
  sparkles(c, p, [[146,63,0.20,4.6], [154,38,0.48,3.5], [99,126,0.78,2.7]]);
}

const bundleFront = mix('#819579', auctionPalette.floor, 0.18);
const bundleTop = mix('#9fae87', auctionPalette.floor, 0.18);
const bundleSide = mix('#62765e', auctionPalette.ink, 0.15);
const bundleBand = mix('#e4d4a8', auctionPalette.floor, 0.16);
function bundle(c, x, y, w) {
  rect(c, x, y-7, w, 7, bundleFront);
  polygon(c, bundleTop, [[x,y-7], [x+5,y-11], [x+w+5,y-11], [x+w,y-7]]);
  polygon(c, bundleSide, [[x+w,y-7], [x+w+5,y-11], [x+w+5,y-4], [x+w,y]]);
  const wrap = x + w * 0.47;
  rect(c, wrap, y-7, 6, 7, bundleBand);
  polygon(c, '#ece1bc', [[wrap,y-7], [wrap+5,y-11], [wrap+11,y-11], [wrap+6,y-7]]);
  stroke(c, bundleSide, 0.7, [[x+3,y-2], [wrap-1,y-2]]);
}
function goldBar(c, x, y, w) {
  polygon(c, '#d2a951', [[x,y], [x+4,y-8], [x+w-3,y-8], [x+w,y]]);
  polygon(c, '#f1d47e', [[x+4,y-8], [x+9,y-12], [x+w+2,y-12], [x+w-3,y-8]]);
  polygon(c, '#9b7338', [[x+w-3,y-8], [x+w+2,y-12], [x+w+6,y-4], [x+w,y]]);
  stroke(c, '#ffe8a2', 1.18, [[x+7,y-10], [x+w-1,y-10]]);
  rect(c, x+w*0.44, y-5, w*0.19, 1.2, '#9b7338');
}

function treasure(c, p) {
  const onRight = p.edge === 'right';
  const edge = onRight ? width - p.area.x1 : p.area.x0;
  // The pile always sits against the screen's own edge at a size that fills the corner, like the other backgrounds' props
  // (its left end may run past a strip's edge, its right end stays clear of the court's baseline).
  const scale = .9;
  if (onRight) {
    c.translate(width, 0);
    c.scale(-1, 1);
  }
  const base = p.floor + 45;
  c.translate(Math.min(0, edge) + 72, base);
  c.scale(scale, scale);
  c.fillStyle = mix(auctionPalette.floor, auctionPalette.ink, 0.16);
  c.beginPath();
  c.ellipse(-30, -2, 85, 4.4, 0, 0, tau);
  c.fill();
  const offsets = [0, -3, 2, 0, 4];
  for (const [x, y, w, count] of [[-108,-7,41,3], [-76,-8,43,5], [-39,-5,43,3], [-9,-7,34,1]]) {
    for (let row = 0; row < count; row++) bundle(c, x+offsets[row], y-row*7, w-(row%3)*2);
  }
  for (const [x, y, w] of [[-12,-25,28], [-26,-9,30], [18,-29,30], [-4,-16,29], [22,-21,27],
    [7,-12,29], [31,-12,23], [-5,-2,28], [21,-2,29]]) goldBar(c, x, y, w);
  bundle(c, -101, -1, 45);
  bundle(c, -56, 0, 47);
  // a second tier piled behind and on top, so the heap looks full
  for (const [x, y, w] of [[-98,-37,41], [-66,-45,43], [-32,-36,40]]) bundle(c, x, y, w);
  for (const [x, y, w] of [[-80,-61,28], [-52,-58,30], [-20,-52,28], [8,-40,29], [-104,-52,27]]) goldBar(c, x, y, w);
  for (const [x, y, w] of [[-116,-8,27], [36,-3,26], [44,-17,24]]) goldBar(c, x, y, w);
  sparkles(c, p, [[37,-32,0.28,5], [50,-21,0.62,3.8], [26,-40,0.92,4.5],
    [10,-16,0.42,3.8], [-13,-35,0.16,4.9], [43,-11,0.78,4.5]]);
}

// The canvas paints the court itself. This layer fills the strips beyond it and places props under play.
function overlay(c, p) {
  const { x0, x1, y0, y1 } = p.area;
  for (const [from, to] of [[x0, Math.min(x1, 0)], [Math.max(x0, width), x1]]) {
    if (to <= from) continue;
    rect(c, from, y0, to-from, standsBottom-y0, wall);
    rect(c, from, 1, to-from, 3, brass);
    c.save();
    c.beginPath();
    c.rect(from, 0, to-from, standsBottom);
    c.clip();
    bays(c, from, to);
    c.restore();
    rect(c, from, 152, to-from, standsBottom - 152, auctionStandsStructure.board);
    drawRail(c, from, to);
    rect(c, from, standsBottom, to-from, floor-standsBottom, auctionPalette.court);
    rect(c, from, floor, to-from, y1-floor, auctionPalette.floor);
    drawCourtWall(c, from, to);
  }
  ceilingBand(c, x0, x1, y0, { base: wall, rail: brass, lamp: '#f6dc98', shade: '#1a1408' });
  rect(c, x0, height, x1-x0, y1-height, auctionPalette.floor);
  if (p.edge) treasure(c, p);
}

const localX = (person, facts) => facts.half === 1 ? width - person.x : person.x;
export function auctionSeatHidden(person, facts) {
  const x = localX(person, facts);
  return facts.display !== false && x >= emptyBay[0] && x <= emptyBay[1];
}

export function auctionBidders(people, facts) {
  if (facts.display === false) return [];
  const seats = people.filter(person => {
    const x = localX(person, facts);
    return person.row === 3 && x > emptyBay[1] && x < center - 50;
  }).sort((a, b) => localX(a, facts) - localX(b, facts));
  return seats.length > 2 ? [seats[0], seats[2]] : seats;
}

export function auctionArm(person, facts) {
  return facts?.bidders?.includes(person) ? (facts.half === 1 ? -1 : 1) : 0;
}

export function auctionDress(person, facts) {
  return auctionArm(person, facts) || (person.row >= 2 && Math.round(person.x) % 3 !== 1) ? suit : undefined;
}

function adorn(c, p, person, gaze, tones) {
  const { x, y, s, row } = person;
  const arm = auctionArm(person, p);
  if (row >= 2 && Math.floor(x/29) % 3 !== 0) {
    const ey = y - 13*s, shade = '#4c3e31';
    rect(c, x-8*s, ey-2.5*s, 7*s, 4.6*s, shade);
    rect(c, x+s, ey-2.5*s, 7*s, 4.6*s, shade);
    rect(c, x-1.4*s, ey-0.9*s, 3*s, s, shade);
    polygon(c, '#e2d3b3', [[x-4*s,y+2*s], [x,y+4*s], [x+4*s,y+2*s], [x+4*s,y+7*s],
      [x,y+5*s], [x-4*s,y+7*s]]);
  }
  if (!arm) return;
  const lift = p.reduced ? 0 : (p.bid ?? 0);
  const wrist = [x+arm*(28-lift*1.5)*s, y+(4-lift*17)*s];
  c.lineCap = 'round';
  c.lineJoin = 'round';
  stroke(c, tones?.torso ?? suit, 7*s, [[x+arm*14*s,y+7*s],
    [x+arm*(23-lift*2)*s,y+(17-lift*6)*s], wrist]);
  c.translate(...wrist);
  c.rotate(arm*(-0.11+lift*0.12));
  stroke(c, '#79654f', 2.7*s, [[0,4.5*s], [0,-12*s]]);
  rect(c, -7.8*s, -23*s, 15.6*s, 13*s, '#a68a69');
  rect(c, -6.8*s, -22*s, 13.6*s, 11*s, '#e6d8b9');
  c.font = 'bold ' + 8.5*s + 'px sans-serif';
  c.textBaseline = 'alphabetic';
  c.textAlign = 'center';
  c.fillStyle = '#594e40';
  // The mirrored CPU view flips the whole court. Keep the sign's lettering readable from the screen.
  c.save();
  if (p.mirrored) c.scale(-1, 1);
  c.fillText(p.bidders[0] === person ? '3' : '7', 0, -13.5*s);
  c.restore();
  circle(c, -arm*0.9*s, 0, 4*s, tones?.face ?? '#e1cfac');
}

export const auctionBackdrop = {
  gamePalette: Object.freeze({ ...auctionPalette, page: '#2b2722', pageHover: '#40372d', courtHover: '#e0d3be' }),
  scenery, court, front: display, trim, overlay, adorn
};
