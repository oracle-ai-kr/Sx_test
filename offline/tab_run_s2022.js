'use strict';
// [S2022] 여섯 탭 장부 자료 만들기 — S2021 러너(tab_runner_s2021.js · 카드 엔진 그대로)를 부르는 껍데기. 셈은 하나도 안 바꾼다.
//   더하는 것 셋: ① 국내 봉 = 카드와 같은 주소(워커 /naver/sise · 정규장 값으로 고친 봉) ② 이미 장부에 있는 봉이면 셈을 건너뜀 ③ 자리가 모자랄 때 쓸 거래대금(최근 20봉 평균)
//   쓰는 법: OUT=결과.json [SNAP=봉.json] [WORKER_BASE · POOL(국내 명단)] [HAVE=장부 기준 봉] [SRC=앱 폴더] [SX_NOW=ISO] node tab_run_s2022.js kr|us|coin|coin4h
//   끝나는 값 0 = 만듦 · 3 = 새 봉 없음(보낼 것 없음) · 1 = 못 믿을 결과(보내지 않음)
const fs = require('fs'), path = require('path'), R = require(path.join(__dirname, 'tab_runner_s2021.js'));
const COUNT = 600;   // 카드가 받는 봉 수
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJson(url) { let e; for (let k = 0; k < 3; k++) { try { const r = await fetch(url, { signal: AbortSignal.timeout(25000) }); if (r.ok) return await r.json(); e = new Error('HTTP ' + r.status); } catch (x) { e = x; } await sleep(700 * (k + 1)); } throw e; }
const ymd = ms => new Date(ms + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, '');

// 정규장 값이 어디까지 찼나 — { upto: 그날까지 쓸 수 있음, left: 아직 빈 지난 날 }
async function regState(base) { const j = await getJson(base + '/krx/regular'); if (!j || j.v !== 1) throw new Error('워커의 /krx/regular 응답이 이상함'); return j; }
// 국내 봉 — 카드(_btFetchNaver)와 같은 창(600봉 × 1.8일)
async function krSnap(base, pool, now, upto) {
  const codes = Object.keys(pool.stocks), end = new Date(now).toISOString().slice(0, 10).replace(/-/g, ''), s = new Date(now); s.setDate(s.getDate() - Math.ceil(COUNT * 1.8));
  const start = s.toISOString().slice(0, 10).replace(/-/g, ''), stocks = {}, fail = []; let i = 0;
  const one = async () => { while (i < codes.length) { const c = codes[i++]; try { const j = await getJson(base + '/naver/sise?symbol=' + c + '&timeframe=day&start=' + start + '&end=' + end), n = v => parseFloat(String(v == null ? 0 : v).replace(/,/g, '')) || 0;
    const rows = (j.data || []).map(r => [String(r['날짜']), n(r['시가']), n(r['고가']), n(r['저가']), n(r['종가']), n(r['거래량'])]).filter(r => /^\d{8}$/.test(r[0])).slice(-COUNT); if (!rows.length) throw new Error('봉 없음'); stocks[c] = { name: pool.stocks[c].name || c, rows }; } catch (e) { fail.push(c + ' ' + e.message); } } };
  await Promise.all([one(), one(), one(), one()]);
  return { stocks: trimReg(stocks, upto), fail };
}
function trimReg(stocks, upto) { for (const c in stocks) { const r = stocks[c].rows; while (r.length && r[r.length - 1][0] > upto) r.pop(); } return stocks; }   // 정규장 값이 아직 없는 날의 봉은 안 씀
function addTv(snap) { for (const c in snap.stocks) { const st = snap.stocks[c]; if (st.tv30 != null || !st.rows) continue; const a = st.rows.slice(-20).map(r => (+r[4] || 0) * (+r[5] || 0)); st.tv30 = a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0; } return snap; }
function asofOf(A, snap, now) { let d = ''; for (const c in snap.stocks) { const K = R.cleanRows(A, (snap.stocks[c].rows || []).slice(-3), now).rows; if (K.length && K[K.length - 1].date > d) d = K[K.length - 1].date; } return d; }

async function main(mk, env) {
  if (!R.MK[mk]) throw new Error('모르는 시장 ' + mk);
  const now = env.SX_NOW ? Date.parse(env.SX_NOW) : Date.now(); let snap;
  if (mk === 'kr' && !env.SNAP) {
    const base = String(env.WORKER_BASE || '').replace(/\/+$/, ''), st = await regState(base);
    if (!st.upto || st.left > 0) { console.log('국내 정규장 값이 아직 ' + st.left + '날 비어 있음 → 이번엔 안 돌림' + (st.err ? ' · ' + (st.err.m || st.err) : '')); return 3; }
    if (env.HAVE && !(st.upto > env.HAVE)) { console.log('국내 새 봉 없음(장부 ' + env.HAVE + ')'); return 3; }
    snap = await krSnap(base, JSON.parse(fs.readFileSync(env.POOL, 'utf8')), now, st.upto); if (snap.fail.length) console.log('국내 봉 못 받은 종목 ' + snap.fail.length + ': ' + snap.fail.slice(0, 5).join(' / '));
    R.MK.kr.end = () => 0;   // 정규장 값이 있는 봉만 남겼으니 모두 끝난 봉(S2021 의 20:05 규칙 대신)
  } else snap = JSON.parse(fs.readFileSync(env.SNAP, 'utf8'));
  addTv(snap);
  const A = R.bootApp(env.SRC || '.', mk), d = asofOf(A, snap, now);
  if (env.HAVE && !(d > env.HAVE)) { console.log(mk + ' 새 봉 없음(장부 ' + env.HAVE + ' · 받은 봉 ' + d + ')'); return 3; }
  const L = await R.run(mk, snap, { app: A, now }), why = R.judge(L), rep = R.report(L); L.build = 'S2022'; console.log(rep);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, rep + '\n');
  if (why.length) { console.error('[S2022] ' + mk + ' 못 믿을 결과라 멈춤 — ' + why.join(' · ')); return 1; }
  fs.writeFileSync(env.OUT, JSON.stringify(L)); return 0;
}
module.exports = { main, krSnap, regState, trimReg, addTv, asofOf, COUNT };
if (require.main === module) main(process.argv[2], process.env).then(c => process.exit(c)).catch(e => { console.error('[S2022] 멈춤 — ' + (e && e.stack || e)); process.exit(1); });
