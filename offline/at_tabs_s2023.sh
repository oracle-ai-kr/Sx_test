#!/bin/bash
# [S2023] 여섯 탭 장부 자료 보내기 — 장부 기준 봉 묻기 → 봉 받기 → 시즌1 카드 엔진(tab_run_s2023.js → tab_run_s2022.js · tab_runner_s2021.js) → 워커 PUT /sx/autotrade/tabs?mkt=
#   국내 봉은 러너가 워커에서 받음(정규장 값) · 미국 · 코인은 snap_builder_s940.js. 옛 신호 흐름(at_signals_push.sh)과 따로 돈다. PREREG_S2023_siglog.md · 국내 명단 = offline/univ_kr.json(500종목 · [S2023])
#   env: WORKER_BASE · AT_KEY(필수) · MARKETS(쉼표) · SRC(앱 폴더) · OFF_DIR · TABS_SNAP_DIR(시험용 — 있으면 봉을 안 받고 그 폴더의 snap_<시장>.json 을 씀)
set -euo pipefail
SRC="${SRC:-.}"; OFF="${OFF_DIR:-offline}"; MARKETS="${MARKETS:-kr,us,coin,coin4h}"
: "${WORKER_BASE:?WORKER_BASE 필요}"
: "${AT_KEY:?AT_KEY 필요}"
TMP="$(mktemp -d)"; FAIL=0
echo "MARKETS=$MARKETS"
for mkt in kr us coin coin4h; do
  case ",$MARKETS," in *",$mkt,"*) ;; *) continue;; esac
  pool="$SRC/snap_$mkt.json"; [ "$mkt" = "coin4h" ] && pool="$SRC/snap_coin.json"; [ "$mkt" = "kr" ] && pool="$OFF/univ_kr.json"
  snap="$TMP/snap_$mkt.json"; out="$TMP/tabs_$mkt.json"
  code=$(curl -sS --max-time 30 -o "$TMP/asof.json" -w "%{http_code}" "$WORKER_BASE/sx/autotrade/tabs/asof?mkt=$mkt" -H "x-at-key: $AT_KEY") || code="000"
  if [ "$code" != "200" ]; then echo "  - $mkt 장부 기준 봉을 못 물음 HTTP $code → 이번엔 건너뜀"; FAIL=1; continue; fi
  have=$(node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(j.asof||"")' "$TMP/asof.json")
  if [ -n "${TABS_SNAP_DIR:-}" ]; then snap="$TABS_SNAP_DIR/snap_$mkt.json"
  elif [ "$mkt" = "kr" ]; then snap=""
  elif ! node "$OFF/snap_builder_s940.js" "$mkt" --pool "$pool" --out "$snap" --count 600; then echo "  - $mkt 봉 받기 실패 → 이번엔 건너뜀(옛 봉으로 대신하지 않음)"; FAIL=1; continue; fi
  rc=0; SRC="$SRC" SNAP="$snap" POOL="$pool" HAVE="$have" OUT="$out" WORKER_BASE="$WORKER_BASE" node "$OFF/tab_run_s2023.js" "$mkt" || rc=$?
  if [ "$rc" = "3" ]; then echo "  - $mkt 보낼 것 없음"; continue; fi
  if [ "$rc" != "0" ]; then echo "  - $mkt 러너가 멈춤 → 보내지 않음"; FAIL=1; continue; fi
  code=$(curl -sS --max-time 60 -o "$TMP/resp.json" -w "%{http_code}" -X PUT "$WORKER_BASE/sx/autotrade/tabs?mkt=$mkt" -H "Content-Type: application/json" -H "x-at-key: $AT_KEY" --data-binary "@$out") || code="000"
  if [ "$code" = "200" ]; then echo "  - $mkt 보냄 ✓ ($(wc -c < "$out") 바이트) $(head -c 200 "$TMP/resp.json")"
  else echo "  - $mkt 보내기 실패 HTTP $code $(head -c 300 "$TMP/resp.json" 2>/dev/null || true)"; FAIL=1; fi
done
rm -rf "${TMP:?}"
echo "끝(실패 $FAIL)"; exit $FAIL
