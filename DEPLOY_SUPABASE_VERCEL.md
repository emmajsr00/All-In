# Guía de Despliegue: GitHub + Supabase + Vercel (ALL-IN)

## 1. Preparar la base de datos en Supabase
1. Ingresá a [supabase.com](https://supabase.com) y creá un proyecto nuevo (región recomendada: **US East**).
2. Abrí **SQL Editor → New Query**, copiá todo el contenido de `supabase/schema.sql` y hacé clic en **Run**.
3. En **Project Settings → API**, copiá:
   - `Project URL` (`VITE_SUPABASE_URL`)
   - `anon public key` (`VITE_SUPABASE_ANON_KEY`)
4. Para pruebas locales, creá un archivo `.env.local` (ignorado por Git) usando `.env.example` como plantilla.

## 2. Subir el código a GitHub
```bash
git add .
git commit -m "Preparar ALL-IN limpio para produccion con Supabase y Vercel"
git push
```

## 3. Desplegar en Vercel
1. Entrá a [vercel.com](https://vercel.com) → **Add New Project** → importá tu repositorio de GitHub.
2. Vercel detectará automáticamente `vercel.json` (`Vite`, comando `npm run build`, carpeta `dist`).
3. En **Environment Variables**, agregá:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Hacé clic en **Deploy**.

## 4. Primer acceso en limpio
- La app inicia completamente vacía (sin instituciones, docentes ni estudiantes de prueba) y sin botones de inicio rápido.
- Credenciales iniciales de Desarrollador:
  - **Correo:** `admin@allin.com`
  - **Contraseña:** `admin` (recordá cambiarla apenas entrés en el panel de Usuarios).
