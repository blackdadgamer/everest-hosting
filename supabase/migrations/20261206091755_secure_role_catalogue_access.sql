-- Remove exposed SECURITY DEFINER RPC and expose only non-sensitive role metadata through invoker RLS.
drop function if exists public.current_user_access();
create policy platform_roles_read_authenticated on public.platform_roles
for select to authenticated using (true);
create policy platform_permissions_read_authenticated on public.platform_permissions
for select to authenticated using (true);
create policy role_permissions_read_authenticated on public.role_permissions
for select to authenticated using (true);
create policy user_roles_read_self on public.user_roles
for select to authenticated using (user_id=(select auth.uid()));
grant select on public.platform_roles,public.platform_permissions,public.role_permissions,public.user_roles to authenticated;
create or replace function public.current_user_access()
returns jsonb language sql stable security invoker set search_path=''
as $$
 select jsonb_build_object(
  'roles',coalesce((select jsonb_agg(r.slug order by r.slug) from public.user_roles ur join public.platform_roles r on r.id=ur.role_id where ur.user_id=(select auth.uid())),'[]'::jsonb),
  'permissions',coalesce((select jsonb_agg(distinct p.permission_key order by p.permission_key) from public.user_roles ur join public.role_permissions rp on rp.role_id=ur.role_id join public.platform_permissions p on p.id=rp.permission_id where ur.user_id=(select auth.uid())),'[]'::jsonb)
 );
$$;
revoke all on function public.current_user_access() from public,anon;
grant execute on function public.current_user_access() to authenticated;
