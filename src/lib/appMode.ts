// Control centralizado de entorno: 'demo' vs 'production'
export const IS_DEMO_MODE: boolean =
  (import.meta.env.VITE_APP_MODE || '').trim().toLowerCase() === 'demo';
