// Prints play numbers from Workers Analytics Engine.
// Usage: CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... node scripts/stats.mjs [days]
// The token only needs "Account Analytics: Read".
import { pathToFileURL } from 'node:url';

// Visits and starts per place the game is played; events from before sources existed count as site.
function bySource(rows, count) {
  const sources = ['site', 'app', 'crazygames', 'itch', 'newgrounds', 'y8'];
  const of = (name, source) => rows.filter(row => row.name === name && (row.source || 'site') === source)
    .reduce((sum, row) => sum + Number(row.n), 0);
  const lines = [`출처별 방문: ${sources.map(source => `${source} ${of('page_view', source)}`).join(' · ')}`,
    `출처별 게임 시작: ${sources.map(source => `${source} ${of('game_start', source)}`).join(' · ')}`];
  // origin_rejected keeps the turned-away host in the mode column.
  const day = suffix => of('app_' + suffix, 'app');
  lines.push(`앱: 첫 실행 ${day('day0')} · 다음 날 ${day('day1')} · 2~6일 ${day('day2_6')} · 7일째 ${day('day7')} · 8일 이후 ${day('day8')}`);
  const rejected = rows.filter(row => row.name === 'origin_rejected');
  if (rejected.length) lines.push(`거절된 출처: ${rejected.map(row => `${row.mode} ${row.n}`).join(', ')}`);
  return lines;
}

export function summarize(rows) {
  const count = (filter) => rows.filter(row => Object.entries(filter).every(([key, value]) => row[key] === value))
    .reduce((sum, row) => sum + Number(row.n), 0);
  const rate = (part, whole) => whole ? Math.round(part / whole * 100) + '%' : '-';
  const visits = count({ name: 'page_view' });
  const returning = count({ name: 'page_view', returning: 'yes' });
  const cpuStarts = count({ name: 'game_start', mode: 'cpu' });
  const onlineStarts = count({ name: 'game_start', mode: 'online' });
  const cpuFinishes = count({ name: 'game_finish', mode: 'cpu' });
  const onlineFinishes = count({ name: 'game_finish', mode: 'online' });
  const levels = ['random', '1', '2', '3', '4', '5']
    .map(level => `${level === 'random' ? 'RANDOM' : 'Lv' + level} ${count({ name: 'game_start', mode: 'cpu', level })}`).join(' · ');
  return [
    `방문 ${visits} (재방문 ${returning}, ${rate(returning, visits)})`,
    `CPU 시작 ${cpuStarts}  [${levels}]`,
    `CPU 완주 ${cpuFinishes} (완주율 ${rate(cpuFinishes, cpuStarts)}), 승 ${count({ name: 'game_finish', mode: 'cpu', result: 'win' })}`,
    `CPU 한 판 더 ${count({ name: 'rematch', mode: 'cpu' })} (재경기율 ${rate(count({ name: 'rematch', mode: 'cpu' }), cpuFinishes)})`,
    `온라인 시작 ${onlineStarts} (방 만든 쪽 ${count({ name: 'game_start', via: 'create' })} · 코드 입장 ${count({ name: 'game_start', via: 'code' })} · 링크 입장 ${count({ name: 'game_start', via: 'link' })})`,
    `온라인 완주 ${onlineFinishes} (완주율 ${rate(onlineFinishes, onlineStarts)}), 한 판 더 ${count({ name: 'rematch', mode: 'online' })}`,
    `방 만들기 ${count({ name: 'room_create' })}, 링크 복사 ${count({ name: 'link_copy' })}`,
    `QUICK MATCH 누름 ${count({ name: 'quick_match_enter' })}, 매칭 ${count({ name: 'quick_match_found' })} (매칭 성사율 ${rate(count({ name: 'quick_match_found' }), count({ name: 'quick_match_enter' }))}), 시작 ${count({ name: 'quick_match_start' })}, 중간 이탈 ${count({ name: 'quick_match_abort' })}`,
    '(온라인 숫자는 두 사람 각자의 브라우저에서 한 번씩 세어짐)',
    ...bySource(rows, count)
  ].join('\n');
}

// How online matches went for the players, from the anonymous end-of-match summaries.
// rows: [{ ping, late, guess, fps, input, link, n }]
export function summarizeNet(rows) {
  const total = rows.reduce((sum, row) => sum + Number(row.n), 0);
  if (!total) return '네트워크 요약: 아직 데이터 없음';
  const spread = (list, key, labels) => labels.map(label => {
    const n = list.filter(row => row[key] === label).reduce((sum, row) => sum + Number(row.n), 0);
    const all = list.reduce((sum, row) => sum + Number(row.n), 0);
    return `${label} ${all ? Math.round(n / all * 100) : 0}%`;
  }).join(' · ');
  const block = (title, list) => {
    const n = list.reduce((sum, row) => sum + Number(row.n), 0);
    if (!n) return [];
    return [`  ${title} (${n}건)`,
      `    핑(ms) ${spread(list, 'ping', ['<50', '50-100', '100-200', '200+'])}`,
      `    패킷 늦음 p95(ms) ${spread(list, 'late', ['<30', '30-80', '80-150', '150+'])}`,
      `    추측으로 그린 프레임(%) ${spread(list, 'guess', ['<1', '1-3', '3-10', '10+'])}`,
      `    fps ${spread(list, 'fps', ['<25', '25-45', '45+'])}`];
  };
  const links = ['4g', '3g', '2g', 'slow-2g', 'unknown'].map(link => {
    const n = rows.filter(row => row.link === link).reduce((sum, row) => sum + Number(row.n), 0);
    return n ? `${link} ${n}` : undefined;
  }).filter(Boolean).join(' · ');
  return ['네트워크 요약 (경기 끝날 때 각자 한 번):',
    ...block('전체', rows),
    ...block('폰·태블릿(터치)', rows.filter(row => row.input === 'touch')),
    ...block('마우스', rows.filter(row => row.input === 'mouse')),
    `  회선 종류: ${links || '-'}`].join('\n');
}

// Heartbeats arrive once a minute per open game, so the count in a minute ~= people playing then.
// minutes: [{ minute: 'YYYY-MM-DD HH:MM:SS' (UTC), n }]
export function summarizeConcurrency(minutes, now = new Date()) {
  if (!minutes.length) return '동시접속: 아직 데이터 없음';
  const kst = minute => new Date(Date.parse(minute.replace(' ', 'T') + 'Z') + 9 * 3600e3).toISOString().slice(5, 16).replace('T', ' ');
  const counts = minutes.map(row => ({ minute: row.minute, n: Number(row.n) }));
  // The current minute is still filling up; "now" is the last finished minute.
  const lastFinished = new Date(now.getTime() - 60e3).toISOString().slice(0, 16).replace('T', ' ') + ':00';
  const current = counts.find(row => row.minute === lastFinished)?.n ?? 0;
  const peak = counts.reduce((best, row) => row.n > best.n ? row : best);
  const today = kst(new Date(now.getTime()).toISOString().slice(0, 19).replace('T', ' ')).slice(0, 5);
  const todays = counts.filter(row => kst(row.minute).startsWith(today));
  const todayPeak = todays.length ? todays.reduce((best, row) => row.n > best.n ? row : best) : undefined;
  return [
    `지금 동시접속 ${current}명 (방금 1분)`,
    todayPeak ? `오늘 최대 ${todayPeak.n}명 (${kst(todayPeak.minute).slice(6)} KST)` : '오늘 최대: 데이터 없음',
    `기간 최대 ${peak.n}명 (${kst(peak.minute)} KST)`
  ].join('\n');
}

async function query(account, token, sql) {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: sql
  });
  if (!response.ok) {
    console.error(`Query failed (${response.status}): ${await response.text()}`);
    process.exit(1);
  }
  return (await response.json()).data ?? [];
}

async function main() {
  const days = Math.max(1, Math.min(90, Number(process.argv[2] ?? 7) || 7));
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
  if (!account || !token) {
    console.error('CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required.');
    process.exit(1);
  }
  const data = await query(account, token, `SELECT blob1 AS name, blob2 AS mode, blob3 AS level, blob4 AS via,
    blob5 AS result, blob6 AS returning, blob7 AS source, SUM(_sample_interval) AS n FROM oddbirdle_events
    WHERE timestamp > NOW() - INTERVAL '${days}' DAY AND blob1 != 'heartbeat'
    GROUP BY name, mode, level, via, result, returning, source FORMAT JSON`);
  const minutes = await query(account, token, `SELECT toStartOfInterval(timestamp, INTERVAL '1' MINUTE) AS minute,
    SUM(_sample_interval) AS n FROM oddbirdle_events
    WHERE timestamp > NOW() - INTERVAL '${days}' DAY AND blob1 = 'heartbeat'
    GROUP BY minute ORDER BY minute FORMAT JSON`);
  const net = await query(account, token, `SELECT blob8 AS ping, blob9 AS late, blob10 AS guess, blob11 AS fps,
    blob12 AS input, blob13 AS link, SUM(_sample_interval) AS n FROM oddbirdle_events
    WHERE timestamp > NOW() - INTERVAL '${days}' DAY AND blob1 = 'net_quality'
    GROUP BY ping, late, guess, fps, input, link FORMAT JSON`);
  console.log(`최근 ${days}일\n` + summarize(data) + '\n' + summarizeNet(net) + '\n' + summarizeConcurrency(minutes));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
