import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : null;

export async function testSupabaseConnection(): Promise<{ ok: boolean; message: string }> {
  if (!supabase) {
    return {
      ok: false,
      message: 'Supabase no está configurado todavía (faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY).'
    };
  }
  const { error } = await supabase.from('institutions').select('id').limit(1);
  if (error) {
    return { ok: false, message: `Error conectando con Supabase: ${error.message}` };
  }
  return { ok: true, message: 'Conexión exitosa con Supabase.' };
}
