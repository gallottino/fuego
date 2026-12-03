# Fuego, prototipo in locale

Serve solo **Node.js 18 o più recente** (https://nodejs.org). Non si installa nient'altro.

## Avvio
1. Apri un terminale nella cartella e scrivi:

   ```
   node server.js
   ```
   (su Windows puoi anche fare doppio clic su `avvia.bat`)
2. Il programma stampa gli indirizzi. Sul tuo computer apri `http://localhost:3000`.
3. Gli altri giocatori, collegati alla **stessa rete** (stesso Wi-Fi o stessa LAN), aprono l'indirizzo "Per gli altri" che trovi nel terminale, per esempio `http://192.168.1.20:3000`.
4. Ognuno scrive il suo nome. Uno crea la stanza e passa il codice di 4 lettere, gli altri entrano.

Per cambiare porta: `PORT=4000 node server.js`. Per spegnere: Ctrl+C.

## Su Mac
1. Installa Node: scarica la versione "LTS" da https://nodejs.org e apri il pacchetto, oppure `brew install node` se usi Homebrew.
2. Decomprimi lo zip. Apri **Terminale** (Cmd+Spazio, scrivi "Terminale"), scrivi `cd ` (con lo spazio), trascina dentro la cartella `fuego-local` e premi Invio.
3. Scrivi `node server.js` e premi Invio.
4. In alternativa, doppio clic su `avvia.command`. Se macOS lo blocca, fai clic destro, "Apri", poi conferma.
5. Alla prima accensione macOS può chiedere "Vuoi consentire a node di accettare connessioni di rete in entrata?": rispondi **Consenti**, altrimenti gli altri non riescono a collegarsi.
6. Il tuo indirizzo sulla rete lo stampa il server. Se non lo vedi, nel Terminale: `ipconfig getifaddr en0`.

## Cose utili
- Le partite si salvano in `data.json`, accanto al programma. Se lo cancelli (a server spento) riparti da zero.
- Per provare da soli: apri due finestre del browser, una normale e una in incognito (ognuna è un giocatore diverso).
- Per giocare con persone fuori dalla tua rete senza aprire il router, puoi usare un tunnel (per esempio `cloudflared tunnel --url http://localhost:3000`) e dare loro l'indirizzo che stampa.
- Se il firewall chiede il permesso a Node di accettare connessioni, consentilo solo per le reti private.

## Limiti del prototipo
- Non c'è nessuna password: chiunque raggiunga l'indirizzo può entrare in una stanza se conosce il codice.
- Le mani non sono segrete per chi sa leggere i dati della pagina.
- I font si scaricano da Google Fonts: senza internet si usano quelli del sistema.

## Contenuto
- `server.js`: il server (archivio delle partite + aggiornamenti in tempo reale)
- `fuego.html`: la pagina di gioco con le regole del regolamento v0.3
