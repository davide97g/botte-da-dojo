# Botte da Dojo

Un giorno di "Videogiochi della mia infanzia" (dicembre 2026). Picchiaduro 2.5D kawaii, ispirato a Little Fighter 2
per il sistema delle mosse speciali, ma con personaggi, mosse e mondo originali: un dojo tra bambù e ciliegi in fiore
assediato da briganti, kappa, tengu e oni.

- **Combattenti** chibi (testoni, occhioni, guance rosa), cinque speciali ciascuno:
  - **Nino**, il ninja tascabile: shuriken a raffica, passo d'ombra (sparisce e calcia alle spalle), calcio della
    luna, pioggia di kunai, bomba fumogena.
  - **Samu**, il samurai in miniatura: taglio lampo, fendente al cielo, onda di vento, pestone sismico, parata zen
    (se lo colpiscono, contrattacca).
  - **Momo**, la kunoichi dei ciliegi: tempesta di petali, ventaglio di kunai, tornado del ventaglio, scivolata,
    fioritura (si cura).
  - **Pancetta**, il tanuki monaco: fuoco fatuo, pancia rotolante, salto del sumo, tamburo del tuono, statua di
    pietra.
- **Assedio al dojo**: ondate infinite (briganti, kappetti, tenguini, onini), ogni 5 il Darumone, una daruma gigante
  che rotola, salta e sputa fuoco. Classifica online.
- **Sfida 1 contro 1**: al meglio dei tre round, contro la CPU o contro un amico sulla stessa tastiera.
- **Oggetti**: onigiri (vita), mochi (ki pieno), shuriken (tre lanci), bomba (scoppia anche in mano), vaso.

## Speciali alla Little Fighter

Ogni speciale è **Difesa, direzione, Attacco o Salto**: D → A, D ↑ A, D ↓ A, D → S, D ↓ S (→ vuol dire avanti, la
direzione decide anche dove guardi). Vanno bene in tutti e due i modi, entro mezzo secondo:

- **in fila**: tocca Ctrl, poi →, poi Spazio;
- **insieme**: tieni L (o Ctrl) e premi → e Spazio; oppure tieni la freccia e tocca Difesa e Attacco.

Le speciali costano **ki** (la barra azzurra), che si ricarica colpendo, parando e col tempo. Interrompono i colpi
normali, quindi pugno, pugno, speciale fa combo. A schermo restano il buffer degli ultimi tasti, la sequenza della
speciale appena fatta (sopra la testa) e, all'inizio e in pausa, la lista delle mosse.

**Attenzione al Ctrl tenuto**: su Mac Ctrl + frecce cambia scrivania (Mission Control) e Ctrl + Spazio cambia la
lingua della tastiera, e la pagina non può impedirlo: con Ctrl tenuto muoviti con WASD e attacca con J. Su Windows e
Linux è il contrario, Ctrl + W chiude la scheda: con Ctrl tenuto usa le frecce. In ogni caso la forma in fila funziona
sempre senza tenere Ctrl, e c'è **L** (o C) come Difesa alternativa da tenere premuta. Il suggerimento nel titolo e in
pausa cambia a seconda del sistema.

## Comandi

| | Tastiera (1 giocatore) | G1 (a due) | G2 (a due) |
| --- | --- | --- | --- |
| Muovi | frecce o WASD (doppio tocco = corsa) | WASD | frecce |
| Attacco (A) | Spazio, J o Z | Spazio o F | J (o 1 del tastierino) |
| Salto (S) | Shift, K o X | Shift sinistro o G | K o Shift destro (o 2) |
| Difesa (D) | Ctrl, L o C | Ctrl sinistro o H | L o Ctrl destro (o 3) |

M audio (resta spento tra una partita e l'altra), P o Esc pausa. Da telefono: croce analogica e tasti A, S, D a
schermo; le speciali si fanno in sequenza sui tasti, oppure **trascinando A o S verso una direzione** (scorciatoia per
D, direzione, tasto).

Tutto disegnato nel codice: i combattenti sono pupazzi chibi con uno scheletro ad angoli (`src/puppet.ts`), il cortile
del dojo è a strati con parallasse (`src/stage.ts`). Musica su scale pentatoniche giapponesi (koto, shamisen, flauto di
bambù, taiko) ed effetti in Web Audio (`src/audio.ts`). Nessun asset esterno tranne il font Mochiy Pop One di Google
Fonts.

## Sviluppo

```sh
bun install
bun run build   # dist/
bun run dev     # build + http://localhost:5197
bun run check   # tsc
./itch/shots.sh # copertina 630x500 e screenshot 960x720 per itch (agent-browser, porta 5198)
```

File: `src/game.ts` (mondo, colpi, speciali, IA, ondate, Darumone), `src/roster.ts` (personaggi e mosse),
`src/input.ts` (tastiera, buffer delle speciali), `src/render.ts` (disegno, effetti e HUD), `src/main.ts` (menu,
tocco, ciclo a 60 fps fissi), `src/scores.ts` (classifica condivisa). Pubblicazione su itch: `itch/itch.json`, testi
in `itch/page.md`. Cronologia delle versioni in `VERSIONI.md` (fino alla v04 il gioco era "Rissa al Mercatino").
