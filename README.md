# Rissa al Mercatino

Un giorno di "Videogiochi della mia infanzia" (dicembre 2026). Picchiaduro 2.5D in piazza, ispirato a Little Fighter 2
e alla mod Reinforced LF2, ma con personaggi, mosse e mondo originali: il mercatino di Natale invaso dai Babbi Natale
abusivi.

- **Combattenti**: Befana, Zampognaro, Nonna Pina, Gino il pasticcere. Tre speciali ciascuno, alla Little Fighter:
  Difesa, direzione, tasto (D → A, D ↑ A, D ↓ A, D → S…). Il buffer degli ultimi tasti è visibile a schermo.
- **Sagra della Rissa**: ondate infinite (Babbi abusivi, elfi precari, monelli con le palle di neve, ultrà della renna),
  ogni 5 il Gonfiabilone, Babbo Natale gonfiabile che si sgonfia a ogni colpo. Classifica online.
- **Sfida 1 contro 1**: al meglio dei tre round, contro la CPU o contro un amico sulla stessa tastiera.
- **La tombola** (la novità): ogni colpo a segno estrae un numero della tua cartella con il suo significato nella Smorfia.
  Cinquina = energia piena, tombola = Difesa + Salto insieme per la Tombolata (botti su tutti i nemici).
- **Oggetti**: panettone (si mangia), torrone (si lancia e si riprende), petardo (scoppia anche in mano), pallina di vetro.

Tutto disegnato nel codice: i personaggi sono pupazzi in pixel art con uno scheletro ad angoli (`src/puppet.ts`), la
piazza è a strati con parallasse (`src/stage.ts`). Musica (tarantella in 6/8 con bordone di zampogna, pastorale nei menu)
ed effetti in Web Audio (`src/audio.ts`). Nessun asset esterno tranne il font Press Start 2P di Google Fonts.

## Comandi

| | Tastiera (1 giocatore) | G1 (a due) | G2 (a due) |
| --- | --- | --- | --- |
| Muovi | frecce o WASD (doppio tocco = corsa) | WASD | frecce |
| Attacca (A) | J o Z | F | J (o 1 del tastierino) |
| Salta (S) | K, X o Spazio | G | K (o 2) |
| Difendi (D) | L o C | H | L (o 3) |

M audio (resta spento tra una partita e l'altra), P o Esc pausa. Da telefono: croce analogica e tasti A, S, D a schermo.

## Sviluppo

```sh
bun install
bun run build   # dist/
bun run dev     # build + http://localhost:5197
bun run check   # tsc
./itch/shots.sh # copertina 630x500 e screenshot 960x720 per itch (agent-browser, porta 5198)
```

File: `src/game.ts` (mondo, colpi, IA, ondate, boss, tombola), `src/roster.ts` (personaggi e mosse), `src/input.ts`
(tastiera, buffer delle speciali), `src/render.ts` (disegno e HUD), `src/main.ts` (menu, tocco, ciclo a 60 fps fissi),
`src/scores.ts` (classifica condivisa della sfida). Pubblicazione su itch: `itch/itch.json`, testi in `itch/page.md`.
Cronologia delle versioni in `VERSIONI.md`.
