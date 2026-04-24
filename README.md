# True North

Dental insurance verification and billing assistant (Lyra chat, plans, reports) with Supabase backend.

## Prerequisites

- **Node.js** 18+ and npm
- **Supabase** account ([supabase.com](https://supabase.com))
- **Supabase CLI** (optional, for local migrations and Edge Function deploy):  
  `npm install -g supabase` or use `npx supabase` in the steps below

## Install

```sh
git clone <repo-url>
cd true-north-ui
npm install
```

## Environment

The app talks to Supabase for auth, database, and storage. Point it at your project by either:

- **Option A – Env file**  
  Create a `.env` in the project root (and ensure it’s not committed). If the app is wired to use env, set:
  - `VITE_SUPABASE_URL` – your project URL (e.g. `https://xxxx.supabase.co`)
  - `VITE_SUPABASE_ANON_KEY` – your project’s anon/public key  

  Then use these in `src/integrations/supabase/client.ts` instead of hardcoded values.

- **Option B – Hardcoded**  
  Edit `src/integrations/supabase/client.ts` and set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` to your project’s URL and anon key.

You can find both in the Supabase dashboard: **Project Settings → API** (Project URL and anon public key).

## Supabase migrations

Migrations live in `supabase/migrations/`. They define tables, RLS, functions, and storage.

### Apply migrations to your remote project

1. **Log in and link the project** (one-time):

   ```sh
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   ```

   `<your-project-ref>` is the ID in your project URL (e.g. `https://abcdefgh.supabase.co` → `abcdefgh`). You can copy it from **Project Settings → General**.

2. **Push migrations** (creates/updates schema and policies on the linked project):

   ```sh
   npx supabase db push
   ```

   This runs any new migrations that haven’t been applied yet. Resolve any conflicts or errors (e.g. missing dependencies, RLS) before re-running.

### Optional: run migrations locally

With Docker installed you can run Supabase locally and apply the same migrations:

```sh
npx supabase start
npx supabase db reset   # applies all migrations from scratch
```

Use **Supabase Dashboard → SQL** or the CLI to inspect or run migrations manually if needed.

## Run the app locally

```sh
npm run dev
```

Open the URL shown (e.g. `http://localhost:5173`). Sign in with a user that has a profile and (for clinic features) a `clinic_id` in the `profiles` table.

## Edge Functions (e.g. Lyra chat)

The **chat-ai** Edge Function is used for AI replies. To deploy it after changes:

```sh
npx supabase login   # if not already
npx supabase link --project-ref <your-project-ref>
npx supabase functions deploy chat-ai
```

Set the function’s env in the dashboard (**Edge Functions → chat-ai → Settings**), e.g.:

- `WEBHOOK_URL` – URL of your AI/backend service that the function calls
- `SUPABASE_SERVICE_ROLE_KEY` – from **Project Settings → API** (keep secret)

## Other commands

| Command            | Description                |
|--------------------|----------------------------|
| `npm run build`    | Production build           |
| `npm run preview`  | Preview production build   |
| `npm run lint`     | Run ESLint                 |
| `npm run test`     | Run tests                  |

## Tech stack

- **Vite** – build and dev server
- **TypeScript** – type checking
- **React** – UI
- **React Router** – routing
- **shadcn/ui** – components
- **Tailwind CSS** – styling
- **Supabase** – auth, Postgres, storage, Edge Functions
- **TanStack Query** – server state (where used)


uvicorn main:app --reload --port 8000