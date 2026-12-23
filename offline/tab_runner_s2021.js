'use strict';
// [S2021] 시즌2 여섯 탭 러너 — 시즌1 단기매매 카드(📈 MA 크로스 · 🧪 전략 조합 · 🐢 터틀 · 🎯 ICT · 🚦 슈퍼트렌드 · ⚓ 지지저항)의 엔진을 앱 파일째 불러
//   종목마다 '지금 들고 있는 것 · 요즘 끝난 거래 · 다음 봉에 살 것'을 적는다. PREREG_S2021_tabrunner.md
//   ★계산식을 옮겨 적지 않는다 — 매매 · 설정 · 단계 · 무효 가격 · 사유 글은 모두 앱 함수(_sxTab2One · _sxStgOf · _sxXgLbl · _sxTab2ChipLbl)가 낸 값.
//   설정 = 저장소가 빈 카드의 처음 값 = ↺ 리셋 세트(일봉 S2018 · 코인 4시간 S2019). 이 파일엔 설정 숫자가 없다.
//   쓰는 법: SNAP=봉.json OUT=결과.json [SRC=앱 폴더] [SX_NOW=ISO] node tab_runner_s2021.js kr|us|coin|coin4h
//   끝나는 값 0 = 됨 · 1 = 못 믿을 결과(파일 없음 · 종목 모자람 · 오류 많음) → 부르는 쪽은 보내지 않는다.
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');

const TABS = ['cross', 'strat', 'turtle', 'ict', 'st', 'sr'];
// 앱 파일 — sx_screener.html 이 싣는 것 가운데 여섯 탭 셈에 드는 것(차례: 셈 → 카드 → 카드가 부르는 셈)
const FILES = ['sx_analysis_engine.js', 'sx_cell_data.js', 'sx_recipe_core.js', 'sx_feature_library.js', 'sx_exec_core.js', 'sx_interpret.js',
  'sx_tvchart.js', 'sx_tvind_nolic.js', 'sx_tvind_ccbyncsa.js', 'sx_tvind_builtin.js', 'sx_tvind_mpl.js', 'sx_tvind_mit.js', 'sx_tvread.js', 'sx_tvind_bbset.js',
  'sx_render.js', 'sx_ict_flux.js', 'sx_sig_lab.js', 'sx_recipe_signal.js', 'sx_candle_knn.js', 'sx_candle_bt.js', 'sx_bt.js'];
const NEED = ['_sxTab2One', '_sxStgOf', '_sxXgLbl', '_sxTab2ChipLbl', '_sxTab2Cfg', '_trendCfg', '_trendFeeOf', '_trendTradeSrc', '_ttSrcOf', '_btIsValidCandle', '_sxTfAsDay',
  '_stratBt', '_trendBt', '_turtleBtFor', '_ictBtFor', '_stBtFor', '_srBtFor'];
const md5 = s => crypto.createHash('md5').update(s).digest('hex').slice(0, 12);

// ── 시장마다 다른 것: 엔진 시장 키 · 봉 · 봉이 끝나는 때 · 며칠 치 거래를 싣나
const HOUR = 3600000, MIN = 60000;
const MK = {
  kr: { eng: 'kr', tf: 'day', keep: 20, minStocks: 100,
    end: d => { const m = String(d).match(/^(\d{4})-?(\d{2})-?(\d{2})/); return m ? Date.parse(m[1] + '-' + m[2] + '-' + m[3] + 'T20:05:00+09:00') : NaN; } },   // 네이버 일봉 종가는 애프터마켓이 끝나는 20:00 까지 바뀐다(PREREG §0) → 그 뒤라야 끝난 봉
  us: { eng: 'us', tf: 'day', keep: 20, minStocks: 60, end: d => Date.parse(d) + 6.5 * HOUR + 15 * MIN },   // 날짜 = 개장 시각(ISO)
  coin: { eng: 'coin', tf: 'day', keep: 20, minStocks: 80, end: d => Date.parse(String(d).slice(0, 19) + '+09:00') + 24 * HOUR },   // 날짜 = 봉 시작(KST 표기)
  coin4h: { eng: 'coin', tf: '240m', keep: 42, minStocks: 80, end: d => Date.parse(String(d).slice(0, 19) + '+09:00') + 4 * HOUR } };

// ── 앱을 화면 없이 띄운다 — 화면 · 저장소 · 네트워크는 빈 껍데기(네트워크를 부르면 바로 오류)
function bootApp(src, mk) {
  const M = MK[mk]; if (!M) throw new Error('모르는 시장 ' + mk);
  const el = () => ({ innerHTML: '', textContent: '', value: '', style: {}, dataset: {}, classList: { add() { }, remove() { }, toggle() { } }, appendChild() { }, addEventListener() { }, querySelector: () => null, querySelectorAll: () => [], getAttribute: () => null, setAttribute() { }, insertAdjacentHTML() { }, remove() { }, focus() { }, click() { } });
  const store = {}, quiet = () => { };
  const ctx = { console: { log: quiet, warn: quiet, error: quiet, info: quiet, debug: quiet }, setTimeout: f => setImmediate(f), clearTimeout: quiet, setInterval: quiet, clearInterval: quiet,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; }, key: i => Object.keys(store)[i], get length() { return Object.keys(store).length; } },
    document: { getElementById: () => null, createElement: el, querySelector: () => null, querySelectorAll: () => [], body: el(), head: el(), addEventListener: quiet, fullscreenElement: null },
    navigator: { userAgent: 'node' }, location: { href: 'https://x.invalid/', search: '' }, fetch: () => { throw new Error('[S2021] 러너는 네트워크를 쓰지 않는다'); }, alert: quiet, confirm: () => false };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx; vm.createContext(ctx);
  vm.runInContext("var WORKER_BASE='';var currentMarket='" + M.eng + "';var _lastScanTime=null;var _macroCtx=null;var _analTF='" + M.tf + "';function fmtTime(){ return ''; }function _esc(s){ return String(s); }", ctx);
  const eng = {};
  for (const f of FILES) { const s = fs.readFileSync(path.join(src, f), 'utf8'); eng[f] = md5(s); vm.runInContext(s, ctx, { filename: f }); }   // 없거나 터지면 그대로 멈춘다(조용히 넘어가지 않음)
  const miss = vm.runInContext('[' + NEED.map(n => "typeof " + n + "==='function'?'':'" + n + "'").join(',') + '].filter(Boolean)', ctx);
  if (miss.length) throw new Error('앱 함수 없음: ' + Array.from(miss).join(' · '));
  // 그 탭 BT 가 낸 객체를 잡아 둔다 — 바깥 부름 하나(안쪽에서 다시 부른 것은 안 잡음)
  vm.runInContext("var __cap=null, __dep=0; ['_stratBt','_trendBt','_turtleBtFor','_ictBtFor','_stBtFor','_srBtFor'].forEach(function(n){ var f=globalThis[n]; globalThis[n]=function(){ __dep++; var r; try{ r=f.apply(this,arguments); } finally { __dep--; } if(__dep===0 && !__cap) __cap=r||null; return r; }; });", ctx);
  if (M.tf !== 'day') vm.runInContext('_sxTfAsDay=function(fn){ return fn(); };', ctx);   // ⚔️ 조건검색용 함수는 일봉 설정을 쓰게 감싸 둠 → 4시간은 4시간 설정 그대로
  vm.runInContext("window._sxTrendCtx={ market:'" + M.eng + "' };", ctx);   // 카드가 보고 있는 시장 — 판 사유 글(🐢 'N봉컷' 등)이 이 시장 설정 숫자를 읽는다(없으면 국내로 읽음)
  ctx.__store = store; return { ctx, eng, mk, M };
}
const call = (A, name, ...a) => A.ctx[name](...a);
const inVm = (A, s) => vm.runInContext(s, A.ctx);

// ── 봉: 앱이 라이브로 받을 때와 같은 거름(_btIsValidCandle · 거래정지 0 봉 등) → 안 끝난 봉 버림
function cleanRows(A, raw, now) {
  const ok = A.ctx._btIsValidCandle, out = [];
  for (const r of raw) { const x = { date: r[0], open: +r[1] || 0, high: +r[2] || 0, low: +r[3] || 0, close: +r[4] || 0, volume: +r[5] || 0 };
    if (ok({ t: x.date, o: x.open, h: x.high, l: x.low, c: x.close, v: x.volume })) out.push(x); }
  let cut = 0; while (out.length) { const e = A.M.end(out[out.length - 1].date); if (!(e > now)) { if (e !== e) throw new Error('봉 날짜를 못 읽음 ' + out[out.length - 1].date); break; } out.pop(); cut++; }
  return { rows: out, cut };
}
const num = v => (v == null || !isFinite(+v)) ? null : +(+v).toPrecision(12);
function srcOf(A, tab, t) { return tab === 'cross' ? call(A, '_trendTradeSrc', t) : tab === 'turtle' ? call(A, '_ttSrcOf', t) : tab === 'strat' ? (t.src || '') : (t.kind || ''); }   // _sxTab2One 의 srcOpen 과 같은 갈래
function halfOf(rows, t) { return (t.tp1Idx != null && t.tp1Px != null) ? { h: [rows[t.tp1Idx].date, num(t.tp1Px)] } : {}; }   // 🎯 · 🚦 절반 먼저 판 것(봉 날짜 · 값)

// ── 종목 하나 · 탭 하나 → 적을 것(없으면 null)
async function oneTab(A, tab, code, rows) {
  A.ctx.__rows = rows; inVm(A, '__cap=null;__dep=0;');
  const r = await call(A, '_sxTab2One', tab, A.M.eng, code, rows), bt = A.ctx.__cap;
  if (!r.ok) return { err: r.why + (r.err ? (' ' + r.err) : '') };
  if (!bt) return { err: 'no_cap' };
  const n = rows.length, from = n - A.M.keep, lb = s => call(A, '_sxTab2ChipLbl', tab, s), out = {};
  const S = call(A, '_sxStgOf', tab, A.M.eng, rows, bt); if (!S) return { err: 'no_stage' };
  if (bt.open) { const o = bt.open, s = srcOf(A, tab, o); if (o.us) return { err: 'units' };   // 🧱 피라미딩 · 💼 수량은 장부가 아직 못 받는 꼴
    out.o = Object.assign({ e: rows[o.entryIdx].date, p: num(o.entry), s, sl: lb(s), n: o.bars, inv: S.inv.length ? { v: num(S.inv[0].v), l: S.inv[0].lb } : null }, o.tpPx != null ? { tp: num(o.tpPx) } : {}, o.tpAPx != null ? { tp: num(o.tpAPx) } : {}, o.tpFPx != null ? { tp: num(o.tpFPx) } : {}, halfOf(rows, o)); }
  const T = (bt.trades || []).filter(t => t.exitIdx >= from).map(t => { const s = srcOf(A, tab, t); return Object.assign({ e: rows[t.entryIdx].date, p: num(t.entry), x: rows[t.exitIdx].date, q: num(t.exit), s, sl: lb(s), w: call(A, '_sxXgLbl', tab, t) || '', g: num(t.pnl), n: t.bars }, halfOf(rows, t)); });
  if (T.length) out.t = T;
  if (S.stage === 'sig') out.next = { k: 'open', s: r.src, sl: lb(r.src) };   // 다음 봉 시가에 살 것
  else if (S.stage === 'lim') { const L = S.lim; out.next = Object.assign({ k: 'lim', s: r.src, sl: lb(r.src) }, L.k === 'ict' ? { P: num(L.p.P), left: L.p.left } : { P: num(L.k === 'cm' ? L.lv : L.z.lv) }); }   // 값에 닿으면 살 것
  return Object.keys(out).length ? out : null;
}

function cfgOf(A) {   // 탭마다 설정 지문(지금 쓴 설정이 무엇이었나 · 바뀌면 장부가 안다)
  const o = {}; for (const tab of TABS) { const c = call(A, '_sxTab2Cfg', tab, A.M.eng), two = (tab === 'cross' || tab === 'strat') ? call(A, '_trendCfg', A.M.eng) : null;
    o[tab] = md5(JSON.stringify([c, two, call(A, '_trendFeeOf', A.M.eng)])); } return o; }

async function run(mk, snap, opt) {
  opt = opt || {}; const now = opt.now || Date.now(), A = opt.app || bootApp(opt.src || '.', mk), M = A.M, t0 = Date.now();
  const L = { schema: 'sx_tab_ledger_v1', build: 'S2021', mkt: mk, tf: M.tf, asof: '', made: new Date(now).toISOString(), fee: call(A, '_trendFeeOf', M.eng), keep: M.keep, eng: A.eng['sx_render.js'], cfg: cfgOf(A), n: 0, short: [], errs: [], cut: 0, px: {}, rows: [], sum: {} };
  for (const t of TABS) L.sum[t] = { hold: 0, inNow: 0, outNow: 0, next: 0, err: 0 };
  const codes = Object.keys(snap.stocks || {}), last = {};
  for (const c of codes) { const st = snap.stocks[c], K = cleanRows(A, st.rows || [], now), rows = K.rows; L.cut += K.cut ? 1 : 0;
    if (rows.length < 260) { L.short.push(c); continue; }   // 앱 2단계와 같은 하한
    L.n++; const d = rows[rows.length - 1].date; last[c] = d; if (d > L.asof) L.asof = d;
    L.px[c] = Object.assign({ n: st.name || c, b: rows.slice(-M.keep).map(r => [r.date, r.open, r.close]) }, st.univ === 'ext' ? { u: 'ext' } : {}, st.tv30 != null ? { tv: st.tv30 } : {});
    for (const tab of TABS) { let r = null; try { r = await oneTab(A, tab, c, rows); } catch (e) { r = { err: String(e && e.message || e).slice(0, 160) }; }
      if (r && r.err) { L.sum[tab].err++; if (L.errs.length < 20) L.errs.push([c, tab, r.err]); continue; }
      if (r) L.rows.push(Object.assign({ c, tab }, r)); } }
  for (const r of L.rows) { const S = L.sum[r.tab], d = last[r.c]; if (d !== L.asof) continue; if (r.o) { S.hold++; if (r.o.e === d) S.inNow++; } if (r.next) S.next++; (r.t || []).forEach(t => { if (t.x === d) S.outNow++; if (t.e === d) S.inNow++; }); }
  L.late = Object.keys(last).filter(c => last[c] !== L.asof);   // 마지막 봉이 뒤처진 종목(거래정지 등)
  L.sec = Math.round((Date.now() - t0) / 1000); return L;
}
// ── 믿을 만한가 — 하나라도 어긋나면 보내지 않는다
function judge(L) { const M = MK[L.mkt], why = [], e = TABS.reduce((a, t) => Math.max(a, L.sum[t].err), 0);
  if (L.n < M.minStocks) why.push('종목 ' + L.n + ' < ' + M.minStocks); if (e > L.n * 0.1) why.push('오류 종목 ' + e + ' > 10%'); if (L.late.length > L.n * 0.3) why.push('뒤처진 종목 ' + L.late.length + ' > 30%'); return why; }
const LBL = { cross: '📈 MA 크로스', strat: '🧪 전략 조합', turtle: '🐢 터틀', ict: '🎯 ICT', st: '🚦 슈퍼트렌드', sr: '⚓ 지지저항' };
function report(L) { const nm = c => (L.px[c] && L.px[c].n) || c, a = ['### ' + L.mkt + ' · 기준 봉 ' + L.asof + ' · ' + L.n + '종목 · ' + L.sec + '초', '', '| 탭 | 보유 | 오늘 삼 | 오늘 팖 | 다음 봉 | 오류 |', '|---|---|---|---|---|---|'];
  TABS.forEach(t => { const s = L.sum[t]; a.push('| ' + LBL[t] + ' | ' + s.hold + ' | ' + s.inNow + ' | ' + s.outNow + ' | ' + s.next + ' | ' + s.err + ' |'); });
  TABS.forEach(t => { const I = [], O = []; L.rows.forEach(r => { if (r.tab !== t) return; if (r.o && r.o.e === L.asof) I.push(nm(r.c)); (r.t || []).forEach(x => { if (x.e === L.asof) I.push(nm(r.c)); if (x.x === L.asof) O.push(nm(r.c) + '(' + x.w + ')'); }); });
    if (I.length || O.length) a.push('', LBL[t] + (I.length ? ' · 삼: ' + I.slice(0, 15).join(', ') + (I.length > 15 ? ' 외 ' + (I.length - 15) : '') : '') + (O.length ? ' · 팖: ' + O.slice(0, 15).join(', ') + (O.length > 15 ? ' 외 ' + (O.length - 15) : '') : '')); });
  if (L.errs.length) a.push('', '오류: ' + L.errs.slice(0, 5).map(x => x.join(' ')).join(' / ')); return a.join('\n') + '\n'; }

module.exports = { TABS, FILES, NEED, MK, bootApp, cleanRows, oneTab, run, judge, report, cfgOf };
if (require.main === module) (async () => {
  const mk = process.argv[2]; if (!MK[mk]) { console.error('쓰는 법: node tab_runner_s2021.js kr|us|coin|coin4h'); process.exit(1); }
  const snap = JSON.parse(fs.readFileSync(process.env.SNAP, 'utf8')), now = process.env.SX_NOW ? Date.parse(process.env.SX_NOW) : Date.now();
  const L = await run(mk, snap, { src: process.env.SRC || '.', now }), why = judge(L), rep = report(L); console.log(rep);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, rep + '\n');
  if (why.length) { console.error('[S2021] ' + mk + ' 못 믿을 결과라 멈춤 — ' + why.join(' · ')); process.exit(1); }
  fs.writeFileSync(process.env.OUT || ('/tmp/tabs_' + mk + '.json'), JSON.stringify(L));
})().catch(e => { console.error('[S2021] 멈춤 — ' + (e && e.stack || e)); process.exit(1); });
