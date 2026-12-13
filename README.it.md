[English](README.md) · **Italiano** &nbsp; / &nbsp; [Avvio](#avvio-in-locale) · [Funzionalità](#funzionalità) · [Sicurezza](SECURITY.md)

![Quota — dividete le spese e condividete la lista della spesa sul vostro server](docs/images/quota-it.jpg)

# Quota · Le spese di casa

**Una lista per fare la spesa, un conto per dividerla.** Quota è un progetto personale per coppie, famiglie e coinquilini. Funziona sul vostro server e ha l’interfaccia in italiano. Ogni installazione gestisce un solo gruppo.

`React`  `TypeScript`  `Node.js ≥ 22.12`  `SQLite`  `PWA`

## Dal supermercato al saldo

Ada spunta gli ultimi prodotti e paga **84 €**. Registra la spesa e sceglie la divisione in parti uguali con Teo e Mia. La quota è di **28 € a testa**. Il saldo tiene conto anche dei movimenti precedenti, così a fine mese basta guardare chi deve rimborsare chi.

| Lista condivisa | Divisione della spesa | Saldi del mese |
|:---:|:---:|:---:|
| [![Prodotti e quantità](docs/images/shopping.jpg)](docs/images/shopping.jpg) | [![Scontrino da 84 € diviso per tre](docs/images/split.jpg)](docs/images/split.jpg) | [![Saldi cumulativi e rimborsi suggeriti](docs/images/overview.jpg)](docs/images/overview.jpg) |

Nomi e importi sono inventati. [Guarda il tour animato in inglese](docs/images/tour.gif).

## Avvio in locale

**Prima di iniziare**, limita l’accesso al tuo computer o a una rete privata. Chi apre l’app per primo può creare l’account iniziale. Il server ascolta su tutte le interfacce e non include TLS.

Dalla cartella principale, con Node.js 22.12 o successivo e npm, esegui

```bash
npm ci
npm run build
npm start
```

Apri [Quota](http://localhost:8787), scegli la valuta e crea il primo account. Per aggiungere gli altri membri usa **Profilo → Invita qualcuno**. Condividi il link in privato.

<details>
<summary>Alternativa con Docker Compose (sperimentale)</summary>

```bash
docker compose up -d --build
docker compose ps
```

Apri [Quota in locale](http://127.0.0.1:8787). Compose pubblica la porta solo su `127.0.0.1`. Il database rimane nel volume `quota-data`, montato in `/data`. Per fermare l’app usa `docker compose down`. Aggiungere `-v` eliminerebbe il volume. Questa configurazione non è stata provata con Docker per la prima release.

</details>

## Quota e Splitwise

[Splitwise](https://www.splitwise.com/) offre un servizio online per gestire più gruppi e viaggi, con app web, iOS e Android. Quota è pensata per chi vuole ospitare un unico gruppo sul proprio server e tenere nello stesso posto gli acquisti da fare e le spese già sostenute. Chi gestisce il server si occupa di aggiornamenti e backup. Quota registra i rimborsi senza trasferire denaro.

## Funzionalità

- **Uno spazio condiviso** con valuta configurabile prima del primo movimento (EUR di default).
- **Spese** con quattro modalità di divisione:
  - `equal` — in parti uguali
  - `exact` — importi esatti per persona
  - `percent` — percentuali
  - `shares` — quote/pesi
- **Saldi** dello spazio, con **semplificazione dei debiti** (greedy: il debitore più grande paga il creditore più grande).
- **Saldature** registrate tra due persone.
- **Commenti** sulle spese e **log attività**.
- **Lista della spesa** condivisa: prodotti con quantità e categoria, spunta degli acquisti, aggiunta rapida in blocco e pulizia degli spuntati. Se due persone aggiungono lo stesso prodotto, viene riattivato invece di duplicarlo.
- **Inviti** via link (validi 7 giorni, un invito attivo per utente).
- **Notifiche push** per dispositivo (Web Push/VAPID): avvisi su nuove spese, saldature, commenti e aggiunte alla lista della spesa, più un **promemoria di fine mese** con i debiti ancora aperti. Si attivano da **Profilo → Notifiche**; su iOS richiedono l'app aggiunta alla schermata Home.
- **Token API** per integrazioni esterne (es. widget iOS con Comandi rapidi), revocabili da **Profilo → Token API**.
- **Export CSV** delle spese.
- **Interfaccia in italiano**, mobile-first, con stati di caricamento, vuoto ed errore.
- **Installabile sulla home** (manifest, icona Apple touch, tema scuro), senza dipendenze da store.

Gli importi sono salvati in **centesimi interi**; la ripartizione dei centesimi residui è deterministica, così i totali tornano sempre.

---

## Requisiti

- **Node.js >= 22.12** (le dipendenze native attuali richiedono almeno la 22.12)
- npm (testato con npm 11)

---

## Installazione

Dalla radice del progetto esegui

```bash
npm ci
```

Alcune dipendenze native (`better-sqlite3`, `esbuild`, `fsevents`) hanno script di installazione. Il progetto dichiara già `allowScripts` in `package.json`; se npm li blocca, approva esplicitamente e ricompila:

```bash
npm install-scripts approve better-sqlite3 esbuild fsevents
npm rebuild
```

---

## Sviluppo

```bash
npm run dev
```

Avvia in parallelo:

- API su `http://localhost:8787`
- Frontend Vite su `http://localhost:5173` (con proxy `/api` verso il backend)

Altri comandi utili:

```bash
npm run typecheck   # TypeScript su server e web
npm test            # test unitari + integrazione (backend) e test web
npm run dev:server  # solo API
npm run dev:web     # solo frontend
```

---

## Build e avvio in produzione

```bash
npm run build
npm start
```

`npm run build` compila il frontend in `web/dist` e il backend in `server/dist/index.js`. `npm start` avvia il server, che:

- ascolta su `0.0.0.0:8787`;
- serve l'API sotto `/api`;
- serve il frontend compilato da `web/dist` con fallback SPA (le rotte come `/spazio` funzionano anche con refresh diretto).

Apri `http://localhost:8787` per il primo avvio.

---

## Configurazione

Variabili d'ambiente lette dal server:

| Variabile | Default | Descrizione |
| --- | --- | --- |
| `PORT` | `8787` | Porta HTTP di ascolto. |
| `DATA_DIR` | `server/data` | Cartella del database SQLite. |
| `WEB_DIST` | `web/dist` | Cartella del frontend compilato. |
| `COOKIE_SECURE` | `false` | Metti `true` se accedi via HTTPS (es. dietro `tailscale serve`). |
| `SESSION_DAYS` | `30` | Durata della sessione in giorni. |
| `MAX_MEMBERS` | `20` | Numero massimo di utenti. |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | generati al primo utilizzo | Chiavi VAPID per le notifiche push. Se assenti vengono generate e salvate nella tabella `settings` del database. |
| `VAPID_SUBJECT` | `mailto:quota@example.com` | Contatto VAPID (`mailto:` o URL `https:`). Apple rifiuta `localhost`: in produzione usa l'URL HTTPS dell'app o un'email reale. |
| `TRUST_PROXY` | `loopback` | Quanto fidarsi di `X-Forwarded-For`. `loopback` è sicuro sia in accesso diretto sia dietro `tailscale serve`; usa un IP/CIDR se il proxy non è su localhost. |
| `QUOTA_TIMEZONE` | `Europe/Rome` | Fuso orario IANA usato per la data civile di «oggi» (spesa rapida) e per i confini di mese dei promemoria. Non dipende dal fuso del processo: con il server in UTC la data scelta dall'utente resta stabile. |
| `NODE_ENV` | — | `production` in produzione. |

Esempio:

```bash
PORT=8787 DATA_DIR=/var/lib/quota COOKIE_SECURE=true NODE_ENV=production npm start
```

Il database viene creato automaticamente al primo avvio in `DATA_DIR/quota.db` (con WAL).

---

## Notifiche push

Le notifiche usano **Web Push** con chiavi **VAPID**. La consegna passa dai servizi push dei browser. Il server genera le chiavi al primo utilizzo e le conserva nella tabella `settings`, quindi restano valide anche dopo un ripristino da backup. Se preferisci gestirle tu, imposta `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT`.

> **Importante per Apple (Safari/iOS):** il `VAPID_SUBJECT` deve essere un contatto valido. Un valore come `mailto:quota@localhost` viene rifiutato con `403 BadJwtToken`; usa l'URL HTTPS dell'app (es. `https://quota.example.com`) o un indirizzo email reale.

- Ogni dispositivo/browser si iscrive da **Profilo → Notifiche**; l'iscrizione è legata all'utente autenticato.
- Le notifiche arrivano agli altri membri dello spazio, mai a chi ha compiuto l'azione.
- Eventi notificati: nuova spesa, nuovo commento, saldatura, aggiunta alla lista della spesa, nuovo membro.
- **Promemoria di fine mese:** l'ultimo giorno del mese dalle 18:00 nel fuso `QUOTA_TIMEZONE` (default `Europe/Rome`) ogni utente con un debito aperto riceve una notifica con quanto deve e a chi, oppure chi gli deve quanto. Se il server era spento, il promemoria viene recuperato la mattina del primo giorno del mese successivo. Non viene inviato se non ci sono debiti aperti.
- È richiesto un contesto sicuro (**HTTPS** o `localhost`). Con `tailscale serve` funziona già.
- Su **iOS/iPadOS 16.4+** le notifiche push funzionano solo con l'app aggiunta alla schermata Home (PWA installata).
- Al logout l'iscrizione viene rimossa dal server; al login successivo, se il permesso è ancora concesso, viene riallineata all'utente corrente.

Per verificare che il server abbia generato le chiavi:

```bash
sqlite3 server/data/quota.db "SELECT key FROM settings;"
```

---

## Spesa rapida dalla Home (iOS)

Quota è una PWA: iOS non permette a una web app di aggiungere un widget nativo alla Home. Il modo più semplice per registrare una spesa dalla Home è un'**icona dedicata** che apre una pagina essenziale: la tocchi, scrivi che spesa è e quanto hai speso, salvi. Nessun Comando rapido da configurare.

### 1. Apri la pagina

Apri in **Safari** l'indirizzo:

```
https://<il-tuo-host-quota>/quick
```

Puoi copiarlo da **Profilo → Spesa rapida → Come installarlo**.

### 2. Aggiungi alla Home

In Safari tocca **Condividi** (il quadrato con la freccia) → **Aggiungi alla schermata Home** → **Aggiungi**.

### 3. Usala

Tocca l'icona **Spesa**, scrivi la spesa e l'importo, poi **Salva spesa**. La spesa finisce nel tuo **spazio condiviso**, pagata da te, divisa in parti uguali e con la data di oggi.

### 4. Notifica di conferma (opzionale)

Nella pagina rapida tocca **Attiva notifica di conferma**: dopo ogni salvataggio ricevi una notifica di sistema con spesa e importo, così hai un riscontro anche se chiudi subito la pagina. Richiede le notifiche abilitate per l'app (iOS 16.4+ con l'icona aggiunta alla Home).

La pagina usa la sessione del browser: al primo avvio dall'icona potrebbe chiederti di accedere una volta; dopo, la sessione resta memorizzata sul dispositivo.

### Per sviluppatori: endpoint e token

La pagina rapida usa la sessione, ma l'endpoint è disponibile anche per integrazioni esterne con un **token API** (`Profilo → Token API`):

```bash
curl -X POST https://<il-tuo-host-quota>/api/quick-expense \
  -H "Authorization: Bearer qta_..." \
  -H "Content-Type: application/json" \
  -d '{"description":"Pane","amount":3.5}'
```

Per indicare la categoria puoi aggiungere `"category": "food"`. Il token vale come una password: non esporlo in repository o chat e revocalo da **Profilo → Token API**.

---

## Primo utilizzo

1. Apri l'app: se non esiste ancora un account vieni portato alla **configurazione iniziale**.
2. Crea il tuo account e scegli la valuta dello spazio.
3. Vai su **Profilo → Invita qualcuno**, genera il link e invialo alla persona con cui condividi le spese.
4. La persona apre il link nella tailnet, crea il proprio account e accede allo spazio condiviso.
5. Inizia ad aggiungere spese. I saldi si aggiornano da soli.

---

## Deploy sulla tailnet (Tailscale)

L'app non include TLS: è pensata per essere raggiunta solo attraverso la tua tailnet. Due opzioni.

### Opzione A — accesso diretto via IP/hostname Tailscale

Sul computer che ospita Quota:

```bash
tailscale up
npm run build
npm start
```

Dagli altri dispositivi della tailnet apri:

```
http://<nome-tailscale-o-IP-tailnet>:8787
```

In questo caso lascia `COOKIE_SECURE=false`, perché il browser usa HTTP.

### Opzione B — HTTPS con `tailscale serve` (consigliata)

Se nella tailnet sono abilitati MagicDNS e i certificati HTTPS:

```bash
npm run build
COOKIE_SECURE=true NODE_ENV=production npm start
# in un altro terminale
tailscale serve --bg 8787
```

L'app sarà raggiungibile su:

```
https://<nome-macchina>.<tailnet>.ts.net
```

Comandi utili:

```bash
tailscale serve status
tailscale serve reset   # rimuove la configurazione
```

Con `tailscale serve` il TLS è terminato da Tailscale e il traffico verso Quota resta su localhost. Imposta `COOKIE_SECURE=true` così il cookie di sessione viaggia solo su HTTPS.

> Non esporre la porta 8787 su Internet. Quota non è pensata per essere pubblica: usa la tailnet o un reverse proxy con TLS.

---

## Deploy su un server privato

Adatta i percorsi e l'utente di servizio nei file in `deploy/` al tuo ambiente. Completa la configurazione iniziale su una rete fidata prima di permettere l'accesso agli altri utenti. Mantieni il database e i backup fuori dalla cartella del repository.

Lo script `deploy/deploy.sh` verifica il codice, sincronizza i sorgenti, compila il progetto sul server e riavvia il servizio. Imposta un alias SSH per il tuo server con utente `deploy`. Lo script richiede un host esplicito. Usa una cartella dedicata perché la sincronizzazione può eliminare file dalla destinazione.

Per vedere quali file verrebbero trasferiti, senza contattare il server, esegui dalla radice del progetto

```bash
QUOTA_DEPLOY_LOCAL_DIR="$(mktemp -d)" QUOTA_DEPLOY_DRY_RUN=1 bash deploy/deploy.sh
```

Dopo aver configurato SSH e installato l'unità systemd, sostituisci l'alias di esempio e avvia il deploy con

```bash
QUOTA_DEPLOY_HOST=server-esempio QUOTA_DEPLOY_DIR=/opt/quota npm run deploy
```

I file `deploy/backup.sh`, `deploy/quota-backup.service` e `deploy/quota-backup.timer` consentono di configurare i backup periodici. Controlla i percorsi e le autorizzazioni prima di abilitare il timer.

### Rilascio in directory separata (`deploy/release.sh`)

`deploy/deploy.sh` aggiorna i sorgenti in `/opt/quota` e riavvia il servizio. Per un rilascio con rollback immediato, `deploy/release.sh` prepara ogni versione in `releases/<id>`, la compila e la verifica **prima** di renderla attiva:

- la release attiva resta utilizzabile se installazione, build o verifica falliscono;
- la promozione del symlink `current` è atomica (`mv -T` su Linux, `os.replace` su macOS);
- `--rollback` torna alla release precedente valida;
- `--status` mostra la release attiva;
- `--check-db <percorso>` verifica in sola lettura `PRAGMA integrity_check` e le tabelle attese, senza modificare il database;
- le release più vecchie vengono ruotate solo dopo una promozione riuscita.

Variabili: `QUOTA_RELEASE_ROOT` (default `/opt/quota`), `QUOTA_RELEASE_SOURCE` (default: radice del repo), `QUOTA_RELEASE_BUILD_CMD` (default `npm ci && npm run build`), `QUOTA_RELEASE_KEEP` (default 5), `QUOTA_RELEASE_SKIP_BUILD=1` (solo prove locali).

Prova locale completa, senza accesso remoto:

```bash
QUOTA_RELEASE_ROOT=/tmp/quota-releases bash deploy/release.sh
QUOTA_RELEASE_ROOT=/tmp/quota-releases bash deploy/release.sh --status
QUOTA_RELEASE_ROOT=/tmp/quota-releases bash deploy/release.sh --rollback
QUOTA_RELEASE_ROOT=/tmp/quota-releases bash deploy/release.sh --check-db /tmp/quota-test.db
```

> Lo script non contatta la VPS: opera solo sulla directory indicata. Per usarlo in produzione, le unità systemd devono puntare a `current` (es. `WorkingDirectory=/opt/quota/current` e `ExecStart=/opt/node22/bin/node /opt/quota/current/server/dist/index.js`). Verifica i percorsi dell’unità prima di attivarla.

## Backup e ripristino

Il database si trova in `DATA_DIR/quota.db`. Con WAL attivo, per un backup a caldo usa il comando `.backup` di SQLite:

```bash
sqlite3 server/data/quota.db ".backup 'backup-quota-$(date +%F).db'"
```

In alternativa, ferma il server e copia `quota.db`, `quota.db-wal` e `quota.db-shm` insieme.

Per ripristinare: ferma il server, sostituisci `quota.db` con il backup (rimuovi eventuali `-wal`/`-shm` vecchi) e riavvia.

Con i percorsi di esempio trovi i backup automatici in `/var/backups/quota/quota-AAAAMMGG-HHMMSS.db`. Per ripristinarne uno:

```bash
sudo systemctl stop quota
sudo cp /var/backups/quota/quota-AAAAMMGG-HHMMSS.db /var/lib/quota/quota.db
sudo rm -f /var/lib/quota/quota.db-wal /var/lib/quota/quota.db-shm
sudo chown deploy:deploy /var/lib/quota/quota.db
sudo systemctl start quota
```

---

## Struttura del progetto

```
.
├── package.json          # workspace root (server + web)
├── server/
│   └── src/
│       ├── index.ts      # avvio server
│       ├── app.ts        # Express app, API e statici
│       ├── config.ts     # variabili d'ambiente
│       ├── db.ts         # SQLite + schema
│       ├── auth.ts       # sessioni, cookie, password
│       ├── lib/          # soldi, divisioni, debiti, validazione
│       ├── services/     # query, saldi, accessi, attività, notifiche push
│       └── routes/       # auth, spazio, spese, saldature, lista, overview, push
└── web/
    ├── public/           # manifest, favicon, icona Apple touch
    └── src/
        ├── App.tsx       # routing e provider
        ├── pages/        # Dashboard, Spazio, Spese, Lista, Attività, Profilo…
        ├── components/   # UI, form, lista saldi, editor divisioni…
        └── lib/          # API client, query, tipi, formattazione, shopping, push
```

---

## Note sulla sicurezza

- Sessioni tramite cookie `httpOnly` + `SameSite=Lax`; in DB è salvato solo l'hash SHA-256 del token.
- Password con hash bcrypt.
- Rate limit sul login (8 tentativi ogni 10 minuti per IP + nome utente).
- Header di sicurezza di base (`nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`).
- Il primo setup è consentito solo finché non esiste almeno un utente.
- Gli inviti scadono dopo 7 giorni e sono monouso.

---

## Licenza

Progetto pubblico per uso personale. Il codice è consultabile su GitHub. I diritti restano invariati e non viene concessa una licenza open source.
