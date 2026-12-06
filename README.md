# Everest Hosting

Standalone managed Discord bot hosting operated by Everest AI.

## Stack
- Next.js App Router + TypeScript + Tailwind CSS
- Supabase Auth (email/password only) and PostgreSQL with RLS
- Host-agent control plane for Node.js and Python instances

## Local setup
1. Copy `.env.example` to `.env.local`.
2. Add the Supabase project URL and publishable key.
3. Install dependencies with `npm install`.
4. Run `npm run dev`.

See `docs/architecture.md` and `supabase/migrations/0001_initial_schema.sql`.

Do not expose Supabase secret keys to browser code. Customer workloads must run in an isolated host-agent environment, never in the Next.js process.
