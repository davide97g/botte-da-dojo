#!/usr/bin/env bash
# Copertina itch (630x500) + screenshot (960x720), audio muto. Usa agent-browser (sessione "rissa") sulla build locale.
# Uscita: itch/cover.png, itch/out/screenshots/*.png
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$PWD/itch/out/screenshots"
mkdir -p "$OUT"
bun run build >/dev/null
bunx serve dist -l 5198 >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null || true' EXIT
until curl -s -o /dev/null localhost:5198/; do sleep 0.5; done

ab() { agent-browser --session rissa "$@" >/dev/null; }
URL=http://localhost:5198/

# copertina: logo sopra una scena ferma (rissaCover in main.ts): i quattro, i Babbi abusivi e il Gonfiabilone
ab set viewport 630 500
ab open $URL
ab eval 'localStorage.clear(); localStorage.setItem("rissa-muted","1"); 1'
ab open $URL
sleep 3.5
ab eval 'rissaCover(); const s=document.createElement("style"); s.textContent="#hudbtns,.menu,#title-board{display:none!important} #title{background:linear-gradient(rgba(10,8,30,0.55),rgba(10,8,30,0) 45%)!important;justify-content:flex-start!important;padding-top:26px!important;gap:10px!important} .logo .a{font-size:30px!important} .logo .b{font-size:62px!important} .tag{font-size:11px!important} canvas#game{width:667px!important;height:500px!important;left:-18px!important;top:0!important}"; document.head.append(s); document.activeElement.blur(); 1'
sleep 0.8
ab screenshot "$PWD/itch/cover.png"

ab set viewport 960 720
ab open $URL
sleep 3
ab eval 'document.activeElement.blur(); 1'
ab screenshot "$OUT/01-titolo.png"

# Sagra con il pilota automatico (rissaAuto è un aggancio di test in main.ts)
ab eval 'document.getElementById("go-sagra").click(); document.querySelectorAll("#cards .card")[2].click(); document.getElementById("sel-go").click(); rissaAuto(true); 1'
sleep 6.5
ab screenshot "$OUT/02-sagra.png"

# avanti veloce fino al Gonfiabilone
ab eval '(()=>{const w=rissa(); let i=0; while(i<60*60*10 && !(w.bossRef && w.bossRef.x>w.camX+120 && w.bossRef.x<w.camX+360)){ w.step(f=>w.aiCtrl(f)); for (const p of w.fighters) if (p.pad>=0) p.hp=p.maxHp; i++; } return 1})()'
sleep 2.2
ab screenshot "$OUT/03-gonfiabilone.png"

# sfida 1 contro 1
ab open $URL
sleep 2
ab eval 'document.getElementById("go-sfida").click(); document.querySelectorAll("#cards .card")[0].click(); document.getElementById("sel-go").click(); document.querySelectorAll("#cards .card")[1].click(); document.getElementById("sel-go").click(); rissaAuto(true); 1'
sleep 5
ab screenshot "$OUT/04-sfida.png"
ab eval 'localStorage.clear(); 1'
ls -la itch/cover.png "$OUT"
