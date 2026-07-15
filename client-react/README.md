# KODBANK — React/TS client

A multi-view dashboard SPA (Vite + React 18 + TypeScript + react-router-dom +
recharts) that talks to the existing KODBANK Express backend.

## Run (development)

1. Start the backend (from the repo root):

   ```bash
   npm start        # Express on http://localhost:5000
   ```

2. Start this client in a second terminal:

   ```bash
   cd client-react
   npm install
   npm run dev      # Vite on http://localhost:5173
   ```

Open **http://localhost:5173**. Vite proxies all API routes (`/login`,
`/transfer`, `/transactions`, `/api`, …) to the backend on `:5000`, so cookies
and the JWT session work across both.

> First run: register an account at `/register`, then sign in. (The local
> File-DB fallback starts empty.)

## Build (production)

```bash
npm run build      # type-checks, then outputs static files to dist/
```

To serve the built SPA from Express, point `express.static` at
`client-react/dist` and add an SPA fallback so deep links resolve:

```js
app.use(express.static(path.join(__dirname, '../client-react/dist')))
app.get('*', (req, res) =>
  res.sendFile(path.join(__dirname, '../client-react/dist/index.html')),
)
```

## Structure

| Path | What |
|---|---|
| `src/layout/` | AppShell (TopBar + SidebarNav desktop / BottomTabBar mobile + `<Outlet/>`) |
| `src/features/dashboard/` | Balance hero, stat cards, recharts cash-flow chart, recent txns |
| `src/features/transfer/` | Send-money form, recipient chips, confirmation modal |
| `src/features/statement/` | Transaction table with date-range filter + search |
| `src/features/cards/` | Card visual + pay-bills section |
| `src/features/settings/` | Profile / preferences / security |
| `src/features/auth/` | Login + Register |
| `src/components/kai/` | Floating KAI chatbot (FAB + panel + typing indicator) |
| `src/api/` | `client.ts` fetch wrapper, `banking.ts`, `kai.ts` (stub) |
| `src/context/AuthContext.tsx` | Session state via `/check-balance` |

## Notes / TODOs

- **KAI is stubbed.** `src/api/kai.ts` returns canned replies. Wire it to the
  Anthropic API (via the backend) where the `// TODO` comment is — the
  `(message, history)` signature is already in place.
- **Stat cards & chart are derived** from `/transactions` (see
  `src/lib/stats.ts`) because the backend has no dedicated monthly-stats or
  chart endpoint. Swap in a real endpoint when available.
- **Pay-bills** is a UI stub (no billing endpoint exists yet).
- Palette (navy `#292075` / cerulean `#00b5ef`) is ported verbatim from
  `frontend/css/bank.css` into `src/styles/tokens.css`.
