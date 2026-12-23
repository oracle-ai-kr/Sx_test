'use strict';
// [S2023] 여섯 탭 장부 자료 만들기 — 국내만 달라짐: ① 명단 500(offline/univ_kr.json) ② 신호마다 '주봉 후보 안/밖' 표시. 셈은 S2021 러너(시즌1 카드 엔진) · 봉은 S2022 껍데기 그대로 — 하나도 안 바꾼다.
//   미국 · 코인 · 코인 4시간은 S2022 껍데기로 그대로 넘긴다. PREREG_S2023_siglog.md
//   쓰는 법: OUT=결과.json WORKER_BASE= POOL=명단.json [HAVE=장부 기준 봉] [SRC=앱 폴더] [SNAP=시험용 봉] [SX_NOW=ISO] node tab_run_s2023.js kr|us|coin|coin4h
//   끝나는 값 0 = 만듦 · 3 = 새 봉 없음(보낼 것 없음) · 1 = 못 믿을 결과(보내지 않음)
const fs = require('fs'), path = require('path'), S = require(path.join(__dirname, 'tab_run_s2022.js')), R = require(path.join(__dirname, 'tab_runner_s2021.js'));
const KEEP = 0.8;   // 명단의 이만큼도 못 받았으면 못 믿을 결과

// ── 주봉 후보(듀엣 스크리너 조건 그대로 · 2026-12-23) — 일봉을 월~금 주로 묶고 진행 중인 주도 한 봉(종가 = 그날 종가) ──
const weekOf = d => { const s = String(d), t = Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)) / 864e5; return Math.floor((t + 3) / 7); };   // 1970-01-01 = 목요일
function weekCloses(rows, end) { const c = []; let k = null; for (let i = 0; i <= end; i++) { const w = weekOf(rows[i].date); if (w === k) c[c.length - 1] = rows[i].close; else { c.push(rows[i].close); k = w; } } return c; }
function weekState(c) {   // c = 주봉 종가(끝이 이번 주) → { in: 후보 1|0, tag: 'b' 주봉 20선 돌파 대기 | 'c' 주봉 수렴 | '' }
  const n = c.length; if (n < 20) return { in: 0, tag: '' };
  const ma = (p, ago) => { const e = n - (ago || 0); if (e < p) return null; let s = 0; for (let i = e - p; i < e; i++) s += c[i]; return s / p; };
  const x = c[n - 1], m5 = ma(5), m10 = ma(10), m20 = ma(20), gap = a => Math.max(...a) / Math.min(...a) - 1; let tag = '';
  // 주봉 수렴 ① 볼린저(20 · 2 · 모표준편차) 밴드폭이 최근 52주 중 하위 20%(52개가 안 되면 있는 만큼 · 26개부터) ② 5 · 10 · 20주선이 서로 5% 안
  const bw = ago => { const e = n - ago, m = ma(20, ago); let v = 0; for (let i = e - 20; i < e; i++) v += (c[i] - m) * (c[i] - m); return 4 * Math.sqrt(v / 20) / m; };
  const k = Math.min(52, n - 19); let low = false;
  if (k >= 26) { const now = bw(0); let r = 0; for (let i = 0; i < k; i++) if (bw(i) <= now) r++; low = r <= Math.floor(k * 0.2); }
  if (low || gap([m5, m10, m20]) <= 0.05) tag = 'c';
  // 주봉 20선 돌파 대기(셋 다 · 32봉부터) ① 20주선 4주 변화 > -2% 이고 8~12주 전 어느 때 < -5% ② 5 · 10주선이 2주 전 값 이상이고 서로 3% 안 ③ 종가가 20주선 ±5% 안
  if (n >= 32) { const ch = ago => { const a = ma(20, ago), b = ma(20, ago + 4); return a == null || b == null ? null : a / b - 1; }; let steep = false; for (let i = 8; i <= 12; i++) { const v = ch(i); if (v != null && v < -0.05) steep = true; }
    if (ch(0) > -0.02 && steep && m5 >= ma(5, 2) && m10 >= ma(10, 2) && gap([m5, m10]) <= 0.03 && Math.abs(x / m20 - 1) <= 0.05) tag = 'b'; }
  return { in: x >= m20 || (x >= m20 * 0.95 && tag !== '') ? 1 : 0, tag };
}
// 표시 붙이기 — 산 신호는 '산 봉 바로 앞 봉까지'(사기 전에 아는 것만) · 다음 봉에 살 것과 종목은 마지막 봉까지
function addWeek(L, snap, A, now) {
  const by = {}; for (const r of L.rows) (by[r.c] = by[r.c] || []).push(r);
  let inn = 0;
  for (const c in L.px) { const rows = R.cleanRows(A, snap.stocks[c].rows || [], now).rows, at = {}, st = i => at[i] || (at[i] = weekState(weekCloses(rows, i))), last = st(rows.length - 1), ix = {}; rows.forEach((r, i) => { ix[r.date] = i; });
    L.px[c].wk = last.in; if (last.tag) L.px[c].wt = last.tag; inn += last.in;
    for (const r of by[c] || []) { for (const z of (r.t || []).concat(r.o ? [r.o] : [])) { const i = ix[z.e]; if (!(i > 0)) continue; const s = st(i - 1); z.wk = s.in; if (s.tag) z.wt = s.tag; } if (r.next) { r.next.wk = last.in; if (last.tag) r.next.wt = last.tag; } } }
  return inn;
}

async function main(mk, env) {
  if (mk !== 'kr') return S.main(mk, env);
  const now = env.SX_NOW ? Date.parse(env.SX_NOW) : Date.now(), pool = JSON.parse(fs.readFileSync(env.POOL, 'utf8')); let snap;
  if (pool.kind !== 'sx_univ' || !pool.rev) throw new Error('국내 명단 파일이 아님');
  if (!env.SNAP) {
    const base = String(env.WORKER_BASE || '').replace(/\/+$/, ''), st = await S.regState(base);
    if (!st.upto || st.left > 0) { console.log('국내 정규장 값이 아직 ' + st.left + '날 비어 있음 → 이번엔 안 돌림' + (st.err ? ' · ' + (st.err.m || st.err) : '')); return 3; }
    if (env.HAVE && !(st.upto > env.HAVE)) { console.log('국내 새 봉 없음(장부 ' + env.HAVE + ')'); return 3; }
    snap = await S.krSnap(base, pool, now, st.upto); if (snap.fail.length) console.log('국내 봉 못 받은 종목 ' + snap.fail.length + ': ' + snap.fail.slice(0, 5).join(' / '));
  } else snap = JSON.parse(fs.readFileSync(env.SNAP, 'utf8'));
  R.MK.kr.end = () => 0;   // 정규장 값이 있는 봉만 남겼으니 모두 끝난 봉
  for (const c in snap.stocks) if (pool.stocks[c] && pool.stocks[c].univ === 'ext') snap.stocks[c].univ = 'ext';
  S.addTv(snap);
  const A = R.bootApp(env.SRC || '.', mk), d = S.asofOf(A, snap, now), got = Object.keys(snap.stocks).length, all = Object.keys(pool.stocks).length;
  if (got < all * KEEP) { console.error('[S2023] 봉을 받은 종목 ' + got + ' / ' + all + ' — 못 믿을 결과라 멈춤'); return 1; }
  if (env.HAVE && !(d > env.HAVE)) { console.log('국내 새 봉 없음(장부 ' + env.HAVE + ' · 받은 봉 ' + d + ')'); return 3; }
  const L = await R.run(mk, snap, { app: A, now }), why = R.judge(L); L.build = 'S2023'; L.uv = pool.rev; L.uvN = all; L.uvNew = Object.values(pool.stocks).filter(x => x.univ === 'ext').length; L.wkN = addWeek(L, snap, A, now);
  const rep = R.report(L) + '\n명단 ' + L.uv + ' · ' + all + '종목(새 종목 ' + L.uvNew + ') · 셈한 종목 ' + L.n + ' · 주봉 후보 ' + L.wkN + '\n'; console.log(rep);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, rep + '\n');
  if (why.length) { console.error('[S2023] 국내 못 믿을 결과라 멈춤 — ' + why.join(' · ')); return 1; }
  fs.writeFileSync(env.OUT, JSON.stringify(L)); return 0;
}
module.exports = { main, weekOf, weekCloses, weekState, addWeek };
if (require.main === module) main(process.argv[2], process.env).then(c => process.exit(c)).catch(e => { console.error('[S2023] 멈춤 — ' + (e && e.stack || e)); process.exit(1); });
