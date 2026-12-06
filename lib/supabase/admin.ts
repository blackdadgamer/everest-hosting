import 'server-only';
import {createClient as createSupabaseClient} from '@supabase/supabase-js';

export function createAdminClient(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured on the server.');
  return createSupabaseClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
}
