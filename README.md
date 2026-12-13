**English** · [Italiano](README.it.md) &nbsp; / &nbsp; [Quick start](#quick-start) · [Screenshots](#a-weekly-shop) · [Security](SECURITY.md)

![Quota — split the bills and share a grocery list on your own server](docs/images/quota-en.jpg)

# Quota · Shared household expenses

**One grocery list, one running balance.** Quota is a self-hosted web app for couples, families and flatmates. Everyone in the household can add items, split bills and see who owes whom. The interface is in Italian.

`React`  `TypeScript`  `Node.js ≥ 22.12`  `SQLite`  `PWA`

## A weekly shop

Ada ticks off the last items and pays **€84** at the market. She records one expense and splits it equally with Teo and Mia. Each person’s share is **€28**. Quota combines this bill with earlier payments before suggesting who should settle up.

![Three steps in Quota, from shopping list to €84 split to running balances](docs/images/tour.gif)

[Shopping list](docs/images/shopping.jpg) · [Expense breakdown](docs/images/split.jpg) · [Running balances](docs/images/overview.jpg) · All names and amounts are fictional.

## What you can do

- **Shop together.** Add quantities and categories, paste several items at once and check off purchases.
- **Split a bill four ways.** Use equal parts, exact amounts, percentages or weighted shares. Quota stores money in whole cents and allocates any remainder consistently.
- **Settle up.** Review suggested repayments, record a reimbursement and export expenses as CSV. Quota keeps a record of payments and never moves money.
- **Use it on your phone.** Add the app to your home screen, open `/quick` for a new expense or opt in to Web Push reminders. [iPhone instructions in Italian](README.it.md#spesa-rapida-dalla-home-ios).

### How it compares with Splitwise

| | Quota | [Splitwise](https://www.splitwise.com/) |
|---|---|---|
| Hosting | Your own Node.js server and SQLite database | [Hosted service](https://www.splitwise.com/terms) |
| Groups | One household and currency per installation | Multiple groups, including trips |
| On a phone | Installable web app with an Italian interface | Web, iPhone and Android apps |

Quota is an independent personal project. Running your own instance means looking after access, updates and backups.

## Quick start

> [!IMPORTANT]
> Keep the instance private. The first visitor can create the initial account. The Node server listens on all interfaces and provides plain HTTP. Restrict network access before starting it.

With Node.js 22.12 or later and npm, run these commands from the repository root.

```bash
npm ci
npm run build
npm start
```

1. Open [localhost:8787](http://localhost:8787), create the first account and select the currency before recording an expense.
2. Choose **Profilo → Invita qualcuno** and share the single-use invitation privately. It expires after seven days. Other devices need a secure connection to the same instance.
3. Add a grocery item or record a bill. Check [the health endpoint](http://localhost:8787/api/health) if the app does not load.

<details>
<summary>Alternative with Docker Compose (experimental)</summary>

```bash
docker compose up -d --build
docker compose ps
```

Open [127.0.0.1:8787](http://127.0.0.1:8787). The [Compose file](compose.yaml) publishes the port on loopback only. The `quota-data` volume persists the database under `/data`. Use `docker compose down` to stop the app. Adding `-v` would delete the volume. This configuration has not been run with Docker for this release.

</details>

## Operating a private instance

Use a private network and an HTTPS proxy for access from other devices. Keep the application port off the public internet. Set environment variables before starting the server.

| Setting | Default | Purpose |
|---|---|---|
| `PORT` | `8787` | HTTP port |
| `DATA_DIR` | `server/data` | Directory containing `quota.db`, or `/data` in Compose |
| `COOKIE_SECURE` | `false` | Set to `true` when serving over HTTPS |
| `TRUST_PROXY` | `loopback` | Trust only your actual proxy addresses |
| `MAX_MEMBERS` | `20` | Household member limit |
| `SESSION_DAYS` | `30` | Session lifetime |
| `QUOTA_TIMEZONE` | `Europe/Rome` | Day boundaries and monthly reminders |
| `VAPID_SUBJECT` | Example address | Configure a valid HTTPS URL or `mailto:` contact for Web Push |

Back up SQLite with its `.backup` command, especially when write-ahead logging is active. Store backups outside the repository. Treat the database, invitation links, API tokens and push keys as private. Optional notifications use browser push services.

[Full configuration in Italian](README.it.md#configurazione) · [Backup and restore](README.it.md#backup-e-ripristino) · [Private vulnerability reports](SECURITY.md)

## Development

```bash
npm run dev         # Vite on port 5173, Express on 8787
npm run typecheck   # both workspaces
npm test            # server, API and web tests
```

The [React client](web/src) and [Express server](server/src) share [types and split calculations](shared). The production build serves the web app and API from one Node process.

## Rights

Quota is a public project for personal use. The source is available for review. Existing rights are retained and no open-source license is granted.
