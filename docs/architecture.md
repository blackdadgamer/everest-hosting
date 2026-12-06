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
