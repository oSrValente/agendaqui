import "server-only"; // usa a chave secreta: nunca no navegador
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** cliente do Supabase com poder de servidor (grava o que o navegador não pode). Precisa de SUPABASE_SERVICE_ROLE_KEY. */
export function supaAdmin(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
