-- Consolidate overlapping permissive policies into one scoped policy per action.
drop policy if exists tickets_read_owner on public.billing_tickets;
drop policy if exists tickets_read_staff on public.billing_tickets;
create policy billing_tickets_read_scoped on public.billing_tickets for select to authenticated
using (user_id=(select auth.uid()) or (select private.has_permission('tickets.read_all')));
drop policy if exists instances_read_owner_admin on public.instances;
drop policy if exists instances_read_staff on public.instances;
create policy instances_read_scoped on public.instances for select to authenticated
using (user_id=(select auth.uid()) or (select private.has_permission('instances.read_all')));
drop policy if exists payment_intents_read_owner on public.payment_intents;
drop policy if exists payment_intents_read_finance on public.payment_intents;
create policy payment_intents_read_scoped on public.payment_intents for select to authenticated
using (user_id=(select auth.uid()) or (select private.has_permission('payments.read_all')));
drop policy if exists subscriptions_read_owner on public.subscriptions;
drop policy if exists subscriptions_read_finance on public.subscriptions;
create policy subscriptions_read_scoped on public.subscriptions for select to authenticated
using (user_id=(select auth.uid()) or (select private.has_permission('subscriptions.manage_all')));
drop policy if exists invoices_read_owner on public.subscription_invoices;
drop policy if exists invoices_read_finance on public.subscription_invoices;
create policy invoices_read_scoped on public.subscription_invoices for select to authenticated
using (user_id=(select auth.uid()) or (select private.has_permission('subscriptions.manage_all')));
drop policy if exists support_tickets_read_owner on public.support_tickets;
drop policy if exists support_tickets_read_staff on public.support_tickets;
create policy support_tickets_read_scoped on public.support_tickets for select to authenticated
using (user_id=(select auth.uid()) or (select private.has_permission('tickets.read_all')));
drop policy if exists support_messages_read_customer on public.support_ticket_messages;
drop policy if exists support_messages_read_staff on public.support_ticket_messages;
create policy support_messages_read_scoped on public.support_ticket_messages for select to authenticated
using ((staff_only=false and exists (select 1 from public.support_tickets t where t.id=ticket_id and t.user_id=(select auth.uid()))) or (select private.has_permission('tickets.read_all')));
drop policy if exists support_messages_insert_customer on public.support_ticket_messages;
drop policy if exists support_messages_insert_staff on public.support_ticket_messages;
create policy support_messages_insert_scoped on public.support_ticket_messages for insert to authenticated
with check (author_id=(select auth.uid()) and ((staff_only=false and exists (select 1 from public.support_tickets t where t.id=ticket_id and t.user_id=(select auth.uid()) and t.status not in ('resolved','closed'))) or (select private.has_permission('tickets.manage'))));
