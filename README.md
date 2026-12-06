# Everest Hosting

Standalone managed Discord bot hosting operated by Everest AI. Customers purchase hosting and manage their bots through a simple instance console; Everest operates the compute hosts.

## Stack
- Next.js App Router + TypeScript + Tailwind CSS
- Supabase Auth (email/password only) and PostgreSQL with row-level security
- Host-agent control plane for Node.js and Python instances

## Managed hosting control plane

The customer dashboard, instance console, admin host enrollment, capacity-aware host assignment, and authenticated outbound host-agent API are implemented. Approved plan bookings are materialized into customer instance records. See [docs/MANAGED_HOSTING_CONTROL_PLANE.md](docs/MANAGED_HOSTING_CONTROL_PLANE.md) for the customer lifecycle, agent API contract, security boundaries and Samsung M11 readiness gates.

A trusted-workload host-agent process-control prototype is included, but production hardening, workload artifact pipeline, per-workload OS isolation, customer secret storage, log streaming, usage metering, backup/restore and production uptime monitoring are not complete. Do not accept live customer workloads or represent a paid order as a running bot until those launch gates are implemented and validated.

## Local setup
1. Copy `.env.example` to `.env.local`.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the dedicated Everest Hosting Supabase project.
3. Install dependencies with `npm install`.
4. Run `npm run typecheck`, `npm run build`, then `npm run dev`.

## Database
Apply migrations in order:
- `supabase/migrations/0001_initial_schema.sql`
- `supabase/migrations/0002_harden_ownership_indexes_and_triggers.sql`
- `supabase/migrations/0003_index_composite_ownership_foreign_keys.sql`
- all timestamped migrations in lexical order, including payment, booking and managed-hosting control-plane migrations

The initial schema creates 13 application tables. All exposed application tables have RLS enabled. Customer access is owner-scoped; wallet balances, ledger entries, pricing, compute state, agent commands and audit records are not customer-writable. New Auth users receive a profile and zero-balance NPR/USD/INR wallets.

Do not expose Supabase secret keys to browser code. Never grant admin role through client-controlled metadata or a customer-facing endpoint.

## Launch gates
The current repository is a control-plane and database foundation, not yet a production hosting service. Do not accept paid workloads until:
- a secure server-side API exists for deployments, wallet operations and payment review;
- host agents authenticate with unique, scoped, rotatable credentials;
- workload isolation and resource/network limits are independently tested;
- usage metering, idempotent charging, backup/restore and alerting are tested;
- manual payment evidence is reviewed by an authorized operator;
- a real status monitor replaces placeholder status data.

See `docs/architecture.md` for the security boundaries and operational model.
