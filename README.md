# Fuego

Prototipo giocabile online del gioco di carte Fuego (da 2 a 6 giocatori). Il regolamento v0.5 è in
[`docs/regolamento-fuego-v0.5.pdf`](docs/regolamento-fuego-v0.5.pdf).

La pagina di gioco è un solo file, `fuego.html`, e funziona in tre modi senza cambiare nulla:

| Modo | Dove gira | Come si usa |
|---|---|---|
| **Senza server (P2P)** | Qualsiasi hosting statico, per esempio GitHub Pages | Chi crea la stanza fa da "tavolo" e deve tenere la pagina aperta. Gli altri si collegano a lui con il codice. |
| **Server locale** | Il tuo computer, con `server.js` | Un solo programma tiene le partite. Va bene per giocare in casa o in ufficio sulla stessa rete. |
| **Dentro claude.ai** | Come artifact con database condiviso | Usato per le prime prove. |

## Bot

Chi ha creato la stanza può aggiungere fino a 5 bot dalla lobby ("Aggiungi un bot"), per arrivare a 6 giocatori in tutto
o per giocare anche da soli contro un bot. I bot giocano con le stesse mosse delle persone: le fa il browser di chi ha
creato la stanza, quindi la pagina deve restare aperta. Sono di un solo livello ("normale"): usano solo ciò che vedrebbe un
giocatore vero (la propria mano, le carte giocate e gli scarti) e deducono l'identità degli altri dalle carte che mostrano.

## Giocare senza server (GitHub Pages)

1. Su GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Ogni push su `main` esegue i test e pubblica il sito (workflow `.github/workflows/pages.yml`). L'indirizzo compare
   nella scheda **Actions** e in Settings → Pages.
3. Tutti aprono l'indirizzo e scrivono il proprio nome. Uno preme **Crea stanza** e manda il codice di 4 lettere, gli altri
   scrivono il codice in **Entra in una stanza**.

Come funziona: i browser si collegano direttamente tra loro (WebRTC). Per mettersi in contatto usano il servizio gratuito
pubblico di [PeerJS](https://peerjs.com), poi i dati di gioco passano solo tra i giocatori. I dati della stanza stanno nel
browser di chi l'ha creata e vengono salvati lì: se ricarica la pagina, la stanza riparte da dove era e gli altri si
ricollegano da soli.

Limiti da conoscere:
- Se chi ospita chiude la pagina, la partita è ferma finché non la riapre.
- Alcune reti aziendali o telefoniche molto restrittive bloccano le connessioni dirette; senza un servizio di relay
  (TURN) quei giocatori non riescono a entrare.
- I repository **privati** pubblicano su Pages solo con un piano GitHub a pagamento. Con un account gratuito la
  repository deve essere pubblica. Il sito pubblicato è comunque raggiungibile da chiunque conosca l'indirizzo.
- Per usare un servizio di segnalazione proprio: `?peerhost=...&peerport=...&peerpath=/&peersecure=1` nell'indirizzo.

## Server locale

Serve Node.js 18 o più recente. Non ci sono dipendenze da installare.

```
node server.js          # oppure: npm start
```

Poi apri `http://localhost:3000`. Gli altri sulla stessa rete aprono l'indirizzo "Per gli altri" che il programma stampa.
Su Windows: doppio clic su `avvia.bat`. Su Mac: doppio clic su `avvia.command` (se macOS lo blocca: clic destro,
Apri) oppure da Terminale con `node server.js`; alla prima accensione rispondi **Consenti** alla richiesta di
connessioni in entrata. Per cambiare porta: `PORT=4000 node server.js`.

Le partite si salvano in `data.json` (non finisce su git). Per ripartire da zero cancellalo a server spento.

## Sviluppo

```
npm test        # gioca partite casuali e di soli bot con il motore e verifica regole, bot e fine partita
npm run build   # crea dist/index.html, la cartella che va su GitHub Pages
```

- `fuego.html`: pagina di gioco. Il motore (regole, draft, aste, effetti, punteggio) sta tra i marcatori
  `ENGINE-START` e `ENGINE-END`: è deterministico, e dallo stesso seme e dalle stesse mosse ogni giocatore ottiene lo stesso stato.
- `server.js`, `lib/wrap.js`: server locale e avvolgimento della pagina in un documento HTML completo.
- `scripts/build-pages.js`: prepara la cartella da pubblicare.
- `img/`: illustrazioni delle carte (`r1.jpg`, `Fr1.jpg`, `Fb1.jpg`, `back.jpg`…), nome del file = id della carta; le carte senza file usano una grafica provvisoria con la stessa impaginazione. `img/hires/` ha le versioni grandi per la stampa. Per aggiungere una carta: metti il file in `img/` (e in `img/hires/`) e aggiungi l'id a `ART` (o a `FIGART` per le figure) in `fuego.html`.
- `test/engine.test.js`: test del motore.

## Limiti del prototipo
- Non ci sono password o account: chi conosce il codice di una stanza può entrare.
- Le mani non sono davvero segrete: la pagina nasconde le carte degli altri, ma sono ricostruibili dai dati.
- I font arrivano da Google Fonts; senza internet si usano quelli del sistema.
