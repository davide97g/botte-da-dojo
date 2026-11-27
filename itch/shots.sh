#!/usr/bin/env bash
# Copertina itch (630x500) + screenshot (960x720), audio muto. Usa agent-browser (sessione "dojo-shots") sulla build locale.
# Uscita: itch/cover.png, itch/out/screenshots/*.png
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$PWD/itch/out/screenshots"
mkdir -p "$OUT"
rm -f "$OUT"/*.png
bun run build >/dev/null
bunx serve dist -l 5198 >/dev/null 2>&1 &
SRV=$!
ab() { agent-browser --session dojo-shots "$@" >/dev/null; }
trap 'kill $SRV 2>/dev/null || true; agent-browser --session dojo-shots close >/dev/null 2>&1 || true' EXIT
until curl -s -o /dev/null localhost:5198/; do sleep 0.5; done
URL=http://localhost:5198/

# copertina: logo sopra una scena ferma (dojoCover in main.ts): i quattro contro briganti, kappa e il Darumone
ab set viewport 630 500
ab open $URL
ab eval 'localStorage.clear(); localStorage.setItem("botte-da-dojo-muted","1"); 1'
ab open $URL
sleep 3.5
ab eval 'dojoCover(); const s=document.createElement("style"); s.textContent="#hudbtns,.menu,#title-board{display:none!important} #title{background:linear-gradient(rgba(59,36,64,0.5),rgba(59,36,64,0) 42%)!important;justify-content:flex-start!important;padding-top:18px!important;gap:10px!important} .logo .a{font-size:30px!important} .logo .b{font-size:80px!important} .hanko{font-size:17px!important} .tag{font-size:12px!important} canvas#game{width:820px!important;height:615px!important;left:-95px!important;top:-88px!important}"; document.head.append(s); document.activeElement.blur(); 1'
sleep 0.8
ab screenshot "$PWD/itch/cover.png"

ab set viewport 960 720
ab open $URL
sleep 3
ab eval 'document.activeElement.blur(); 1'
ab screenshot "$OUT/01-titolo.png"

ab eval 'document.getElementById("go-sagra").click(); 1'
sleep 1
ab screenshot "$OUT/02-scelta.png"

# assedio con il pilota automatico (dojoAuto è un aggancio di test in main.ts)
ab eval 'document.querySelectorAll("#cards .card")[2].click(); document.getElementById("sel-go").click(); dojoAuto(true); 1'
sleep 6.5
ab screenshot "$OUT/03-assedio.png"

# avanti veloce fino al Darumone
ab eval '(()=>{const w=dojo(); let i=0; while(i<60*60*10 && !(w.bossRef && w.bossRef.x>w.camX+150 && w.bossRef.x<w.camX+340)){ w.step(f=>w.aiCtrl(f)); for (const p of w.fighters) if (p.pad>=0) { p.hp=p.maxHp; p.mp=p.maxMp; } i++; } const b=w.bossRef; b.hp=b.maxHp*0.45; b.bossAct="blast"; b.timer=22; b.spinA=0; const p=w.fighters.find(f=>f.pad>=0); p.x=b.x-130; p.z=b.z; p.face=1; return 1})()'
sleep 0.9
ab screenshot "$OUT/04-darumone.png"

# sfida 1 contro 1
ab open $URL
sleep 2
ab eval 'document.getElementById("go-sfida").click(); document.querySelectorAll("#cards .card")[1].click(); document.getElementById("sel-go").click(); document.querySelectorAll("#cards .card")[3].click(); document.getElementById("sel-go").click(); dojoAuto(true); 1'
sleep 6
ab screenshot "$OUT/05-sfida.png"
ab eval 'localStorage.clear(); 1'
ls -la itch/cover.png "$OUT"
