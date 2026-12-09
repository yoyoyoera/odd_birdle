import { center, floor, height, width } from './game.js';
import { standsBottom } from './stands.js';
import { ceilingBand } from './ceiling-band.js';

export const christmasId = 'christmas-eve';
export const christmasPalette = Object.freeze({
  court: '#e4ead7', ink: '#284b39', floor: '#bcc6a9', line: '#829373', net: '#61745d',
  pillar: '#788872', rail: '#6c7d67', board: '#647660'
});
export const christmasStandsPalette = Object.freeze({
  ...christmasPalette, court: '#aab39a', ink: '#344a3d'
});
export const christmasCrowdPalette = Object.freeze({
  ...christmasPalette, court: '#d3d1b7', ink: '#455749'
});

const roof = '#4e6456', rail = christmasPalette.board, wood = '#516357';
const tau = Math.PI * 2;
const seatsByCrowd = new WeakMap();

// The reindeer takes the seat immediately next to Santa, in the same row and on
// the same themed half. A sparse half with no neighboring seats gets Santa alone.
export function christmasSeats(people, half, split = false) {
  if (!seatsByCrowd.has(people)) seatsByCrowd.set(people, []);
  const choices = seatsByCrowd.get(people);
  const key = half + (split ? 2 : 0);
  if (choices[key]) return choices[key];

  const local = people.filter(person => +(person.x >= center) === half);
  const focus = half ? width - 198 : 198;
  const distance = x => Math.abs(x - focus);
  const ordered = [...local].sort((a, b) => a.x - b.x);
  const cast = new Map();
  if (!half || split) {
    let pair, best = Infinity;
    for (const row of [3, 2, 1, 0]) {
      const occupants = ordered.filter(person => person.row === row);
      for (let i = 1; i < occupants.length; i++) {
        const left = occupants[i - 1], right = occupants[i];
        if (right.x - left.x > 50 * left.s + 20) continue;
        const cost = distance((left.x + right.x) / 2) + (3 - row) * 85;
        if (cost >= best) continue;
        best = cost;
        pair = half ? [right, left] : [left, right];
      }
    }
    if (pair) {
      cast.set(pair[0], 'santa');
      cast.set(pair[1], 'rudolf');
    }
  }
  const extra = local.filter(person => !cast.has(person)).sort((a, b) =>
    (cast.size ? Number(a.row === 3) - Number(b.row === 3) : 0) || distance(a.x) - distance(b.x)
  )[0];
  if (extra) cast.set(extra, 'santa');

  const snowmanX = half ? width - 262 : 302;
  const snowmanRow = half ? 3 : 2;
  const seatCost = person => Math.abs(person.x - snowmanX) + Math.abs(person.row - snowmanRow) * 95;
  const seat = local.filter(person => !cast.has(person)).sort((a, b) => seatCost(a) - seatCost(b))[0];
  if (seat) cast.set(seat, 'snowman');
  return choices[key] = cast;
}

export function christmasDress(p, person) {
  const role = p.cast?.get(person);
  if (role === 'santa') return santaCoat(person);
  if (role === 'rudolf') return '#a68c6f';
}

const ribbons = [
  { box:'#c39772', face:'#d7a882', side:'#ae805e', ribbon:'#e8d5a2' },
  { box:'#9a5d58', face:'#b7766a', side:'#875350', ribbon:'#e7c895' },
  { box:'#738a68', face:'#8da07b', side:'#657c5e', ribbon:'#ddd2a4' }
];

function rect(c,x,y,w,h,fill){if(w<=0||h<=0)return;c.fillStyle=fill;c.fillRect(x,y,w,h);}
function oval(c,x,y,rx,ry,fill){c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);c.fill();}
function dot(c,x,y,r,fill){oval(c,x,y,r,r,fill);}
function poly(c,points,color){c.beginPath();c.moveTo(...points[0]);for(const q of points.slice(1))c.lineTo(...q);c.closePath();c.fillStyle=color;c.fill();}
function stroke(c,points,color,w){c.beginPath();c.moveTo(...points[0]);for(const q of points.slice(1))c.lineTo(...q);c.strokeStyle=color;c.lineWidth=w;c.stroke();}
function repeat(from,to,pitch,offset,draw){for(let i=Math.floor((from-offset)/pitch)-1;i*pitch+offset<to;i++)draw(i*pitch+offset,i);}
function clip(c,from,to,draw){c.save();c.beginPath();c.rect(from,0,to-from,height);c.clip();draw();c.restore();}
function star(c,x,y,r,fill){
  const pts=[];
  for(let i=0;i<10;i++){const a=-Math.PI/2+i*tau/10, d=i%2?.41*r:r;pts.push([x+Math.cos(a)*d,y+Math.sin(a)*d]);}
  poly(c,pts,fill);
}
function gradient(c,y0,y1,a,b) { const g=c.createLinearGradient(0,y0,0,y1);g.addColorStop(0,a);g.addColorStop(1,b);return g; }

function windowBank(c,from,to,t){
  rect(c,from,0,to-from,standsBottom,wood);
  clip(c,from,to,()=>{
    repeat(from,to,130,0,(x,i)=>{
      const a=x+45;
      rect(c,a,19,125,111,'#40564f');
      rect(c,a+3,22,119,105,gradient(c,22,127,'#40595e','#73847e'));
      poly(c,[[a+3,103],[a+17,88],[a+39,93],[a+61,74],[a+83,91],[a+105,88],[a+122,101],[a+122,127],[a+3,127]],'#6c8177');
      poly(c,[[a+3,113],[a+27,101],[a+44,102],[a+65,94],[a+93,104],[a+109,99],[a+122,105],[a+122,127],[a+3,127]],'#83928a');
      for(let k=0;k<23;k++){
        const u=((k*43+i*7+t*(3+k%4))%116+116)%116;
        const y=24+(k*37+t*(9+k%4*4))%96;
        dot(c,a+4+u,y,.55+(k%5)/5,k%5===0?'#ced5bf':'#aab9aa');
      }
      rect(c,a+59,22,3,105,'#596c63');
      rect(c,a+3,64,119,2.4,'#627369');
      rect(c,a,128,125,3,'#939b80');
      if(i%2===0){
        stroke(c,[[a+27,22],[a+27,39]],'#899582',.8);
        star(c,a+27,45,7,'#c4aa76');
        star(c,a+27,45,3.8,'#d9cc9b');
      }
    });
    rect(c,from,0,to-from,13,roof);
    rect(c,from,13,to-from,2,'#a9aa83');
    repeat(from,to,130,40,(x)=>{
      c.beginPath();c.moveTo(x,12);c.quadraticCurveTo(x+65,37,x+130,12);
      c.strokeStyle='#344e43';c.lineWidth=2.1;c.stroke();
      for(let i=1;i<9;i++){
        const f=i/9, xx=x+130*f, yy=12+50*f*(1-f);
        const colours=['#d5ba76','#ad8271','#c6ca9c','#e9cb7f','#c99275'];
        const color=colours[(i+Math.abs(Math.round(x/130)))%colours.length];
        stroke(c,[[xx,yy],[xx,yy+2]],'#63755b',1.05);
        dot(c,xx,yy+3.1,1.9,color);
        if(i%3===0) dot(c,xx,yy+3.1,.55,'#e1c590');
      }
    });
  });
}
function standTrim(c,from,to){
  clip(c,from,to,()=>{
    rect(c,from,152,to-from,26,rail);
    rect(c,from,152,to-from,2,'#c3c2a0');
    rect(c,from,168,to-from,2,'#899273');
    repeat(from,to,114,2,(x,i)=>{
      c.beginPath();c.moveTo(x,155);c.quadraticCurveTo(x+57,180,x+114,155);
      c.strokeStyle='#476451';c.lineWidth=5;c.stroke();
      for(let j=0;j<9;j++){
        const f=(j+.5)/9, xx=x+114*f, yy=155+50*f*(1-f);
        poly(c,[[xx-3,yy],[xx+5,yy-4],[xx+3,yy+1],[xx+1,yy+3]],j%2?'#7f9070':'#627f63');
        if(j%3===1) dot(c,xx+2,yy+1,1.8,j===4?'#ccb57f':'#aa7261');
      }
      if(i%2===0) {
        poly(c,[[x,157],[x-8,151],[x-12,152],[x-11,160],[x-6,162]],'#a97367');
        poly(c,[[x,157],[x+8,151],[x+12,152],[x+11,160],[x+6,162]],'#b37e6c');
        poly(c,[[x-2,158],[x+3,159],[x+8,167],[x+3,166],[x+1,170],[x-1,162],[x-5,169],[x-4,165],[x-8,165]],'#9c6e62');
        rect(c,x-2,155,4,4,'#c08c75');
      }
    });
  });
}
function santaCoat(person) {
  return ['#946158', '#a06a60', '#8a5e56'][person.row % 3];
}
function santa(c, person, lean) {
  const cloth = santaCoat(person), trim = '#e5e1ca', beard = '#efebd6';
  rect(c,-18,16,36,4,'#6a5b4e');
  rect(c,-2.6,15.5,5.2,5,'#c9af78');
  rect(c,-1.4,16.5,2.8,2.8,'#6a5b4e');

  c.rotate(lean);
  c.fillStyle=cloth;
  c.beginPath();c.moveTo(-11.3,-21.3);
  c.bezierCurveTo(-12,-29,-6,-34,1,-33.5);
  c.bezierCurveTo(7,-33.5,12,-30.5,14.2,-27.4);
  c.quadraticCurveTo(9,-29,10.8,-21.4);
  c.closePath();c.fill();
  rect(c, -9.5, -23, 19, 4.6, trim);
  dot(c, -9.5, -20.7, 2.3, trim);
  dot(c, 9.5, -20.7, 2.3, trim);
  dot(c,14.2,-27.5,2.55,trim);

  c.fillStyle=beard;
  c.beginPath();c.moveTo(-10.4,-13.4);
  c.quadraticCurveTo(-8.8,-8.2,-4,-8.4);
  c.quadraticCurveTo(0,-10.9,4,-8.4);
  c.quadraticCurveTo(8.8,-8.2,10.4,-13.4);
  c.bezierCurveTo(11.9,-3.2,6.8,3,0,3.4);
  c.bezierCurveTo(-6.8,3,-11.9,-3.2,-10.4,-13.4);
  c.closePath();c.fill();
}
function reindeer(c, dx = 0, dy = 0) {
  const dark='#70634d', fur='#9b8264', chest='#c3ac84';
  c.lineCap='round';c.lineJoin='round';
  for(const d of [-1,1]){
    stroke(c,[[d*7,-22],[d*11,-31],[d*10,-39]],dark,2.3);
    stroke(c,[[d*11,-32],[d*15,-36],[d*16,-40]],dark,1.85);
    stroke(c,[[d*10,-28],[d*16,-30],[d*19,-34]],dark,1.7);
    poly(c,[[d*7,-22],[d*14,-27],[d*19,-24],[d*16,-18],[d*9,-18]],fur);
    poly(c,[[d*11,-22],[d*16,-24],[d*15,-21],[d*12,-19]],'#bfa080');
  }
  rect(c,-5,-12,10,15,fur);
  oval(c,0,-15.5,12.4,13.8,fur);
  oval(c,0,-7,8.8,6.1,chest);
  // The eyes follow what the rest of the crowd is watching.
  const distance = Math.max(16, Math.hypot(dx, dy));
  for (const x of [-4.9, 4.9]) {
    oval(c, x, -15.5, 2.4, 2.6, '#e3d6bc');
    dot(c, x + dx / distance * 1.1, -15.5 + dy / distance * 1.1, 1.45, '#4f4a3c');
  }
  oval(c,0,-9.3,4.1,3.15,'#ab7167');
  dot(c,-1.05,-10.3,.9,'#c28a76');
  poly(c,[[-8,1],[8,1],[8,5],[2,6],[2,14],[-3,13],[-2,6],[-8,5]],'#78896d');
}
function present(c,x,y,w,h,paletteIndex,side=4){
  const b=ribbons[paletteIndex%ribbons.length];
  rect(c,x,y,w,h,b.box);
  poly(c,[[x+w,y],[x+w+side,y-2.4],[x+w+side,y+h-2.4],[x+w,y+h]],b.side);
  poly(c,[[x-1,y],[x+side-1,y-3],[x+w+side+1,y-3],[x+w+1,y]],b.face);
  rect(c,x-1,y,w+2,3.6,b.face);
  const m=x+w*.54;
  rect(c,m-1.4,y,w*.115,h,b.ribbon);
  rect(c,x+.7,y+h*.44,w-1.4,1.45,b.ribbon);
  poly(c,[[m,y-1],[m-3.3,y-3.7],[m-7,y-3.2],[m-4,y-.9]],b.ribbon);
  poly(c,[[m+.2,y-1],[m+2.3,y-4],[m+5.5,y-4],[m+4.1,y-1.2]],b.ribbon);
}
function pine(c, x, y, t) {
  c.save();c.translate(x,y);
  rect(c,-6,-29,12,28,'#8a7556');
  rect(c,-10,-13,20,13,'#7a7c57');rect(c,-12,-14,24,3,'#96936a');
  const tip=-147;
  for(let j=4;j>=0;j--){
    const top=tip+j*20, span=14+j*8.5;
    poly(c,[[2,top],[-span,top+41],[-span+5,top+41],[-span+1,top+47],[0,top+49],[span-3,top+45],[span-1,top+40],[span-5,top+37]],['#55745a','#4b6e55','#466851','#41644e','#42614d'][j]);
    poly(c,[[2,top],[-span,top+41],[-span+5,top+41],[-span+1,top+47],[0,top+49],[3,top+25]],['#769077','#729076','#688568','#648365','#5e795c'][j]);
  }
  for(let row=0;row<5;row++){
    const yy=-111+row*17, lo=18+row*5;
    c.beginPath();c.moveTo(-lo,yy-4);c.quadraticCurveTo(-3,yy+8,lo,yy+1);
    c.strokeStyle='#929568';c.lineWidth=1.1;c.stroke();
    const lit = Math.max(0, 1 - Math.abs((t + .3) % 2.4 - (4 - row) * .11) * 3) * .57;
    for(let i=0;i<5;i++){
      const lx=-lo+(i+.5)*(lo*2)/5+Math.sin(i+row*2)*1.4, ly=yy+4-Math.abs(i-2)*1.45;
      const red=(i+row)%3===0;
      dot(c,lx,ly,1.65+lit*.72,red?'#ad7f6b':'#c4b37d');
      if(lit>.17&&(i+row)%4!==0)dot(c,lx,ly,.87,red?'#d69578':'#e6cb93');
    }
  }
  star(c, 2, -150, 9, '#d0b36d');
  star(c, 2, -151, 4.4, '#ddd094');
  present(c,11,-18,26,18,1,5);
  present(c,27,-10,23,11,2,4);
  present(c,-42,-14,22,16,0,4);
  present(c,-29,-24,16,13,2,3);
  c.restore();
}
// Snow hugs the surface, with round, overlapping crowns and one cool shadow at
// the bottom where the snow touches the rail or floor.
function snow(c, x, y, w, h, direction = 1) {
  c.save();
  c.translate(x, y);
  c.scale(direction * w / 100, h / 26);
  oval(c, 0, 0, 49, 1.65, '#74857940');
  const shade = gradient(c, -24, 1, '#f7f8ee', '#d4e0d9');
  shade.addColorStop(.67, '#edf2e8');
  c.fillStyle = shade;
  c.beginPath();
  c.moveTo(-49, 0);
  c.bezierCurveTo(-48, -3, -44, -4, -39, -5);
  c.bezierCurveTo(-38, -12, -31, -16, -24, -16);
  c.bezierCurveTo(-20, -23, -12, -26, -4, -26);
  c.bezierCurveTo(6, -26, 13, -21, 16, -15);
  c.bezierCurveTo(24, -18, 34, -14, 37, -7);
  c.quadraticCurveTo(46, -7, 49, 0);
  c.quadraticCurveTo(23, 1.8, 0, 1.6);
  c.quadraticCurveTo(-28, 1.9, -49, 0);
  c.closePath();
  c.fill();
  c.restore();
}
const railSnow = [
  [37, 68, 15], [76, 61, 11, -1], [175, 86, 14, -1], [239, 47, 9], [352, 68, 13],
  [535, 72, 12, -1], [635, 53, 10], [692, 94, 16], [807, 52, 9], [862, 73, 15, -1]
];

function trimRail(c, from, to) {
  c.save();
  c.beginPath();
  c.rect(from, 0, to - from, standsBottom);
  c.clip();
  standTrim(c, from, to);
  for (const [x, w, h, direction] of railSnow) {
    if (x + w / 2 > from && x - w / 2 < to) snow(c, x, 153, w, h, direction);
  }
  c.restore();
}

function court(c, p, from, to) {
  const { court: colour, floor: ground } = christmasPalette;
  rect(c, from, standsBottom, to - from, p.floor - standsBottom,
    gradient(c, standsBottom, 275, '#d4dec6', colour));
  rect(c, from, p.floor, to - from, height - p.floor, ground);
  rect(c, from, p.floor + 10, to - from, 1.5, '#d7cc9c');
}

function snowmanEyes(c, y, dx, dy) {
  const distance = Math.max(16, Math.hypot(dx, dy));
  for (const x of [-3.9, 3.9]) {
    oval(c, x, y, 2.5, 2.7, '#d4ddd0');
    dot(c, x + dx / distance * 1.15, y + dy / distance * 1.15, 1.45, '#516052');
  }
}

// The end hangs from under the wrap: it is drawn first, so the wrap covers the join.
function snowScarf(c, scarf, fold) {
  c.beginPath();
  c.moveTo(2, 1);
  c.quadraticCurveTo(10, 7, 10.5, 15);
  c.lineTo(4.5, 16);
  c.quadraticCurveTo(4, 9, 0, 4);
  c.closePath();
  c.fillStyle = fold;
  c.fill();
  for (const x of [5.2, 7.5, 9.8]) stroke(c, [[x, 15.5], [x + .4, 18.3]], fold, 1.2);
  c.beginPath();
  c.moveTo(-10.5, -4.5);
  c.quadraticCurveTo(0, 1.5, 10.5, -4.5);
  c.quadraticCurveTo(13, -1.5, 11, 1.5);
  c.quadraticCurveTo(0, 8, -11, 1.5);
  c.quadraticCurveTo(-13, -1.5, -10.5, -4.5);
  c.fillStyle = scarf;
  c.fill();
}

function seatedSnowman(c, p, gaze) {
  const { x, y, s, row } = p;
  const coal = '#516052';
  const [scarf, fold] = row % 2 ? ['#786f8b', '#665e78'] : ['#a06b60', '#8a594f'];
  c.translate(x, y);
  c.scale(s, s);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  stroke(c, [[-13, 12], [-23, 3]], '#88745d', 1.8);
  stroke(c, [[-19, 7], [-24, 8]], '#88745d', 1.3);
  stroke(c, [[13, 12], [23, 3]], '#88745d', 1.8);
  stroke(c, [[19, 7], [24, 8]], '#88745d', 1.3);
  // Two balls: a wide body and a round head, with a soft shadow where the head sits.
  oval(c, 0, 17, 18, 17, '#e2e7d8');
  oval(c, 0, 1.5, 9.5, 3.4, '#c9d2c0');
  oval(c, 0, -12, 12.2, 12.2, '#eef0e2');
  snowmanEyes(c, -15, gaze ? gaze.x - x : 0, gaze ? gaze.y - (y - 15 * s) : 0);
  poly(c, [[-0.5, -12.2], [8, -9.6], [-0.5, -8.6]], '#c08a55');
  for (const [dx, dy] of [[-4.5, -6.6], [-1.6, -5.2], [1.6, -5.2], [4.5, -6.6]]) dot(c, dx, dy, .85, coal);
  snowScarf(c, scarf, fold);
  dot(c, -1, 12, 1.4, coal);
  dot(c, -1, 20, 1.4, coal);
  // A knitted hat.
  c.beginPath();
  c.moveTo(-10.5, -20.5);
  c.bezierCurveTo(-10, -32, 10, -32, 10.5, -20.5);
  c.closePath();
  c.fillStyle = scarf;
  c.fill();
  rect(c, -11.5, -22.8, 23, 3.8, fold);
  dot(c, 0, -30.5, 3.2, '#eef0e2');
}

function snowman(c, x, y, direction, size, gaze) {
  c.save();
  c.translate(x, y);
  c.scale(direction * size, size);
  const coal = '#516052', scarf = '#985f54';
  c.lineCap = 'round';
  stroke(c, [[-9, -23], [-23, -32], [-27, -40]], '#8b785f', 1.9);
  stroke(c, [[10, -23], [24, -33], [26, -39]], '#8b785f', 1.9);
  const snowColour = gradient(c, -64, -5, '#faf8ea', '#dce5d9');
  oval(c, 0, -12, 15, 13.5, snowColour);
  oval(c, 0, -30, 11.5, 11.5, snowColour);
  dot(c, 0, -49, 10.2, '#f6f6e9');
  c.save();
  c.translate(0, -40);
  c.scale(.9, .9);
  snowScarf(c, scarf, '#82544d');
  c.restore();
  rect(c, -7, -65, 14, 10, coal);
  rect(c, -12, -57, 24, 3, coal);
  rect(c, -7, -59, 14, 2, scarf);
  snowmanEyes(c, -49.5, gaze ? (gaze.x - x) * direction : 0, gaze ? gaze.y - (y - 49.5 * size) : 0);
  poly(c, [[0, -47], [9, -45.5], [1, -44.5]], '#bc8a57');
  dot(c, 0, -32, 1.35, coal);
  dot(c, 0, -25, 1.35, coal);
  c.restore();
}

function corner(c, p, left, tree) {
  const { x0, x1 } = p.area;
  const x = left ? Math.min(49, x0 + 51) : Math.max(width - 49, x1 - 51);
  const direction = left ? 1 : -1;
  const y = p.floor + 38;
  // The tree's corner is drawn smaller and tucked against the screen's edge so it stays clear of the court's baseline.
  if (tree) {
    const edgeX = left ? x0 : x1;
    c.save();
    c.translate(edgeX - direction * 16, y);
    c.scale(.75, .75);
    c.translate(-edgeX, -y);
  }
  snow(c, x - direction * 8, y + 3, 97, 23, direction);
  snow(c, x + direction * 36, y + 6, 68, 14, -direction);
  snow(c, x + direction * 86, y + 1, 34, 9, direction);
  if (p.split || !left) {
    const gaze = p.gaze && { x: p.mirrored ? width - p.gaze.x : p.gaze.x, y: p.gaze.y };
    snowman(c, x + direction * (tree ? 94 : 73), y + 4, direction, 1.45, gaze);
  }
  if (tree) {
    pine(c, x, y, p.reduced ? 0 : p.t);
  } else {
    // The presents sit on the court side of the snowman: the screen's corner holds the app's icon column (touch speed, sound).
    const px = x + direction * 150;
    snow(c, px, y + 5, 58, 11, -direction);
    present(c, px - 22, y - 19, 32, 20, 0, 5);
    present(c, px + 4, y - 12, 21, 14, 1, 4);
    present(c, px - 14, y - 26, 18, 10, 2, 3);
  }
  snow(c, x - direction * 20, y + 7, 49, 9, -direction);
  if (tree) c.restore();
}

const giftGravity = 960;
const giftBounceTime = .32;
const giftBoxScale = 1.65;

export function launchChristmasGifts(side, now, random = Math.random) {
  const from = side === 'left' ? 0 : center;
  const small = Array.from({ length: 18 }, (_, i) => ({
    start: i * .07 + random() * .035,
    x: from + 36 + random() * (center - 72),
    size: 8 + random() * 7,
    lean: (random() - .5) * 1.35,
    drift: (random() - .5) * 33
  }));
  const finale = { start: 1.64, x: from + center * .55, size: 25, lean: .38, drift: -12 };
  return { start: now, gifts: [...small, finale] };
}

export function christmasGiftsAt(show, now) {
  const elapsed = (now - show.start) / 1000;
  const visible = [];
  for (const gift of show.gifts) {
    const age = elapsed - gift.start;
    if (age < 0) continue;
    const landing = floor - gift.size * giftBoxScale / 2;
    const fallTime = Math.sqrt(2 * (landing + gift.size) / giftGravity);
    const fall = Math.min(1, age / fallTime);
    const bounce = Math.min(1, Math.max(0, (age - fallTime) / giftBounceTime));
    visible.push({
      x: gift.x + gift.drift * fall,
      y: -gift.size + (landing + gift.size) * fall ** 2 - 4 * bounce * (1 - bounce) * gift.size * .5,
      angle: gift.lean * Math.sin(Math.PI * fall),
      size: gift.size
    });
  }
  return visible;
}

function drawChristmasGift(c, size) {
  const w = size * giftBoxScale;
  const top = -w / 2;
  const { box, ribbon } = ribbons[Math.round(size * 10) % ribbons.length];
  rect(c, -w / 2, top, w, w, box);
  rect(c, -w * .075, top, w * .15, w, ribbon);
  rect(c, -w / 2, -w * .13, w, w * .10, ribbon);
  c.fillStyle = ribbon;
  c.beginPath();
  c.moveTo(0, top + w * .04);
  c.bezierCurveTo(-w * .48, top + w * .04, -w * .26, top - w * .39, 0, top - w * .04);
  c.bezierCurveTo(w * .26, top - w * .39, w * .48, top + w * .04, 0, top + w * .04);
  c.fill();
}

export function drawChristmasGifts(c, show, now) {
  for (const gift of christmasGiftsAt(show, now)) {
    c.save();
    c.translate(gift.x, gift.y);
    c.rotate(gift.angle);
    drawChristmasGift(c, gift.size);
    c.restore();
  }
}

export const christmasBackdrop = {
  gamePalette: Object.freeze({ ...christmasPalette, page: '#253d33', pageHover: '#385447', courtHover: '#d3dfc5' }),
  scenery(c, p) {
    const [from, to] = p.span ?? [0, width];
    windowBank(c, from, to, p.reduced ? 0 : p.t);
  },
  court: (c, p) => court(c, p, ...p.span),
  trim(c, p) {
    if (p.trim?.kind === 'frame') trimRail(c, ...(p.span ?? [0, width]));
  },
  seat(c, _p, person, gaze) { seatedSnowman(c, person, gaze); },
  adorn(c, p, person, gaze, tones) {
    const role = p.cast?.get(person);
    const { x, y, s } = person;
    if (!role) return;
    c.translate(x, y);
    c.scale(s, s);
    if (role === 'santa') santa(c, person, tones?.lean ?? 0);
    else {
      c.rotate(tones?.lean ?? 0);
      reindeer(c, gaze ? gaze.x - x : 0, gaze ? gaze.y - (y - 15.5 * s) : 0);
    }
  },
  overlay(c, p) {
    const { x0, y0, x1, y1 } = p.area;
    for (const [from, to] of [[x0, Math.min(0, x1)], [Math.max(width, x0), x1]]) {
      if (from >= to) continue;
      c.save();
      c.beginPath(); c.rect(from, y0, to - from, y1 - y0); c.clip();
      windowBank(c, from, to, p.reduced ? 0 : p.t);
      trimRail(c, from, to);
      court(c, p, from, to);
      c.restore();
    }
    ceilingBand(c, x0, x1, y0, { base: roof, rail: '#a9aa83', lamp: '#f2d890' });
    rect(c, x0, height, x1 - x0, y1 - height, christmasPalette.floor);
    if (!p.edge) return;
    if (!p.split || p.edge === 'left') corner(c, p, true, true);
    if (!p.split || p.edge === 'right') corner(c, p, false, p.split);
  }
};
