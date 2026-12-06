# Everest Hosting

A standalone cloud hosting platform operated by Everest AI. Initial product focus: managed Discord bot hosting with Node.js and Python runtimes.

## Stack
- Next.js App Router + TypeScript
- Tailwind CSS
- Supabase Auth (email/password only) and PostgreSQL with RLS
- Secure host agents for instance lifecycle operations

## Development

1. Copy `.env.example` to `.env.local` and configure Supabase URL and publishable key.
2. Install dependencies with `npm install`.
3. Run `npm run dev`.

See `docs/architecture.md` and `supabase/migrations` before connecting production infrastructure.

**Security note:** customer code must only run in isolated host-agent environments. Never expose Supabase secret/service-role keys in browser code.
