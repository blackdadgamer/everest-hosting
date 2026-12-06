# Everest Hosting: managed bot control plane

## Customer experience

1. Sign in to the customer console.
2. Open **Buy hosting**, choose a plan, configure the bot instance and complete checkout.
3. A verified/approved booking is materialized into an instances row by the database trigger. The customer sees the instance immediately with a **Provisioning** status.
4. Once an operator has staged the trusted workload directory and manifest on a healthy host, assigning the instance queues a deploy command. After the host agent confirms it is running, the instance console exposes Start, Stop and Restart.
5. Customers see the assigned host's reported health and the instance's actual lifecycle status. Host maintenance, node enrollment, capacity and deployment remain operator responsibilities.

Wallet payments are approved in the same database transaction as the wallet debit. Verified eSewa/Khalti settlements and staff-approved manual payments update the same booking status, so the materialization trigger is shared by all payment paths.

## Control-plane boundaries

- The Next.js app is the customer and operator control plane; it is not the workload runtime.
- Supabase stores customers, bookings, instance ownership, host inventory, command queue, heartbeat history and audit events.
- Each host receives a unique random bearer credential. Only its SHA-256 hash is stored in compute_nodes.agent_token_hash; the plaintext is shown once at enrollment.
- Agents make outbound HTTPS requests to /api/agent/v1/heartbeat and /api/agent/v1/commands. No inbound port forwarding or public phone IP is required.
- A host can only claim commands for its own node. Completion is scoped to the same node and command ID.
- Customer actions are owner-checked in the database and only queue allowlisted lifecycle commands.
- Host assignment is admin-only and checks a recent heartbeat, available RAM after the operator reserve, and configured CPU allocation.
- Never accept arbitrary shell commands, Docker arguments, executable uploads or unrestricted environment injection from a customer.

## Agent API contract

### Heartbeat

POST /api/agent/v1/heartbeat

Header: Authorization: Bearer EVEREST_AGENT_TOKEN

JSON body:
- agent_instance_id: stable local agent identifier
- agent_version: version string
- cpu_percent: 0–100
- memory_total_mb: positive integer
- memory_used_mb: integer between zero and total
- temperature_c: optional numeric value
- active_instances: non-negative integer

### Claim commands

POST /api/agent/v1/commands

Same bearer header. Returns only commands belonging to the authenticated node. The agent must process commands idempotently and persist its own local process state.

### Complete command

POST /api/agent/v1/commands/COMMAND_ID/complete

JSON body: { "success": true } or { "success": false, "error": "short safe diagnostic" }.

The API does not expose arbitrary command execution. The host-side runner must map instance IDs to operator-provisioned workload directories and fixed runtime commands.

## Host capacity and assignment

During node enrollment, an operator records a conservative CPU capacity and reserved RAM. Do not enter the phone's advertised hardware maximum as sellable capacity. Use measured sustained capacity after Android, Termux, monitoring, the agent, thermal limits and safety headroom.

A host must send a heartbeat within 90 seconds before it can receive new assignments or customer power commands. Customer consoles also disable power controls when the host heartbeat is stale. Assignment checks the plan's RAM and CPU requirements against remaining configured capacity. These are scheduling reservations, not proof of OS-enforced isolation.

## Samsung M11 deployment gate

The Samsung M11 is a candidate host, not yet a production VPS. Before enabling paid workloads:

1. Inspect the exact Android build, CPU ABI, available storage and Termux Node/Python architectures.
2. Measure usable RAM after Android and the host services are running; reserve headroom for the OS and thermal throttling.
3. Determine whether the environment can enforce per-workload CPU, memory, filesystem and network boundaries. Do not treat Termux process separation or proot as a security boundary.
4. Keep the agent outbound-only, use HTTPS, rotate/revoke its token on compromise, and never expose the Supabase service-role key to the phone.
5. Test restart recovery, device reboot recovery, command idempotency, offline behavior, log redaction, backups and alerting.
6. Only publish plans whose resource limits are actually enforced. If Android cannot provide adequate isolation, limit this host to trusted, Everest-managed bots rather than arbitrary customer code.

## Current implementation boundary

This repository now contains the customer instance console, admin host enrollment, capacity-aware instance assignment, authenticated heartbeat/command APIs, and a trusted-workload process-control prototype in host-agent/. It does not yet include a production-hardened host runner, artifact deployment pipeline, encrypted customer secrets, per-workload OS isolation, log streaming, metering/charging worker, automated backup/restore or real public uptime checks. The control plane must not be marketed as fully provisioned until those components are deployed and independently validated.

## Customer instance HTTP API

All customer routes use the signed-in Supabase session and enforce instance ownership with the authenticated user ID. The service-role key is never exposed to the browser.

### Read an instance and its available controls

GET /api/instances/{instance_id}

Returns the instance lifecycle state, assigned-host health and booleans indicating whether Start, Stop and Restart are currently available. A missing or unowned instance returns 404.

### Request a lifecycle action

POST /api/instances/{instance_id}

JSON body: { "action": "start" | "stop" | "restart" }

A successful request returns HTTP 202 with a command ID and queued status. This means the request was accepted into the host command queue; it does not mean the process has started or stopped yet. The host agent executes the allowlisted command and acknowledges it. The instance status changes only after successful host acknowledgement or subsequent host telemetry.

The route rejects cross-origin browser requests, validates the action allowlist, and delegates ownership, host availability, current-state and duplicate-command checks to the database RPC. The existing dashboard server action uses the same RPC, so both interfaces share the same authorization and lifecycle rules.
