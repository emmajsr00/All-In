import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { IS_DEMO_MODE } from './appMode';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

// Doble blindaje: en MODO DEMO nunca se conecta a la base de datos de producción
export const isSupabaseConfigured = !IS_DEMO_MODE && Boolean(supabaseUrl && supabaseAnonKey);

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
