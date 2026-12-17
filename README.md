# Physcal

Track your muscle measures by month, see your evolution over the year and log blood pressure by day. Responsive (browser, tablet, phone).

## Features

- **Body**: pick a month, see the body figure with a callout per measure, update the values, and read the calculated info (BMI, healthy weight range, waist/hip, waist/height, BMR, lean mass, left/right symmetry).
- **Evolution**: a monthly line chart of the measures you pick, plus weight.
- **Pressure**: log blood-pressure readings, see the daily-average chart and the history with classification.
- **Sign-in** goes through [Garmr](https://github.com/raphaelmdcoelho/garmr), the single sign-on service for these apps. After the first sign-in you give your gender and birth date, which the body stats need.

## How it is built

One Node/TypeScript container serves the React app and a small JSON API, with data in SQLite.

- `src/`: the React app (Vite). `src/lib/calc.ts` holds the body and blood-pressure formulas.
- `server/`: the Hono server: sign-in against Garmr (`auth.ts`, `garmr.ts`), the API (`profile.ts`, `months.ts`, `readings.ts`), SQL migrations in `server/migrations/`, and the daily backup (`backup.ts`).
- `GLOSSARY.md` has the project's vocabulary; `docs/adr/` records the decisions.

## Development

```bash
npm install          # also installs the Husky git hooks
npm test
npm run build
```

Signing in needs a Garmr to talk to. Register Physcal there as a Client App with the redirect URL `http://localhost:5173/auth/callback`, grant yourself Access, and copy `.env.example` to `.env` with `PHYSCAL_PUBLIC_URL=http://localhost:5173` and the Garmr values. Then run the server (it reads `.env` itself) and the app in two terminals:

```bash
npm run dev:server    # the API on :3000
npm run dev           # the app on :5173, forwarding /api and /auth to the server
```

Open http://localhost:5173. To run it the way the VPS does, set `PHYSCAL_PUBLIC_URL=http://localhost:3000` (and register that redirect URL) and run `docker compose up`.

## Commits

Husky runs `commitlint` (`@commitlint/config-conventional`) on every commit message and `npm test` before each commit. Example: `feat(body): add symmetry card`.

## Deploy and backups

A push to `main` runs the tests and deploys to the VPS: see [docs/deploy.md](docs/deploy.md) for the setup and [docs/backup.md](docs/backup.md) for backups and restoring.
