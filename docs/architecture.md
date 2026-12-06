# Everest Hosting architecture

Standalone managed-compute product operated by Everest AI. Initial workload: customer Discord bots using Node.js and Python.

## Components
- Next.js control plane for accounts, dashboards, billing and deployment requests.
- Supabase Auth (email/password), PostgreSQL and RLS.
- Append-only wallet ledger. Payment requests never credit a wallet by themselves; only verified privileged server-side operations may do so.
- Outbound host agents on phones poll for authorized commands and report heartbeat and resource telemetry; no inbound public IP is required for agent control.
- Customer workloads must run under isolated unprivileged identities or stronger container/VM boundaries with CPU, memory, filesystem and network limits. If the phones cannot provide adequate isolation, restrict onboarding to trusted workloads.
- Hourly charges are based on server-verified usage intervals, not client clocks, with idempotent ledger entries.
- Public status must come from real monitor checks.

## Security invariants
1. Never expose Supabase secret keys in browser code.
2. Never trust user-editable metadata for admin authorization.
3. Enable RLS on every exposed table and scope access by owner.
4. Wallet credits, refunds, pricing, deployments and admin actions are server-only.
5. Agent credentials are unique, scoped, rotatable and revocable.
6. Treat uploads, repository content, environment variables and logs as untrusted.
7. Verify payment webhook signatures and idempotency before crediting funds.

Initial UI and auth scaffold only; live payment processing and host agents are not enabled.


## Database foundation
The dedicated Supabase project has three ordered migrations. The schema contains profiles, multi-currency wallets, compute plans/nodes, instances/deployments, wallet transactions, usage sessions, payment requests, billing tickets, audit logs, agent heartbeats and agent commands. All 13 public application tables have RLS enabled.

Ownership is enforced in RLS and with composite foreign keys so deployment and usage rows cannot claim another customer's instance, and ledger rows cannot reference a wallet belonging to another user or currency. Updated timestamps are maintained by database triggers. Auth profile contact/display fields are synchronized from Auth updates.

The admin helper lives in the non-exposed `private` schema. Privileged writes remain server-only. The platform-managed `public.rls_auto_enable()` event-trigger function is not callable by anon/authenticated API roles.

## Current launch status
The schema is applied and security-advisor clean at the time of the last verification. This does not mean the service is ready to sell compute: the UI still has disabled deployment and ticket actions, no live payment processor/manual payment approval workflow, no deployed host-agent protocol, no metering/charge worker, and no production monitoring. Do not enable customer workloads or collect hosting payments until those launch gates are implemented and tested.
