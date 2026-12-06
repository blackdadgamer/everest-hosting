-- Cover composite ownership foreign keys for efficient deletes and joins.
create index if not exists deployments_instance_owner_idx on public.instance_deployments(instance_id,user_id);
create index if not exists usage_instance_owner_idx on public.usage_sessions(instance_id,user_id);
create index if not exists wallet_transactions_wallet_owner_currency_idx on public.wallet_transactions(wallet_id,user_id,currency);