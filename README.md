# MarTwin

Agente personal con chat de IA e integración con Gmail, Drive, Calendar y Google Docs (Next.js).

**En la web:** https://martwin.onrender.com (Render, plan gratis; se duerme tras 15 min sin visitas y tarda ~1 min en despertar).

## Cómo se usa

- Cualquiera puede entrar. En **Claves** (`/claves`) cada usuario conecta su IA:
  - **OpenRouter** con un clic (sin copiar claves): Claude, GPT, Gemini, Llama, etc.
  - O pega su clave de **Claude (Anthropic)**, **OpenAI** o **Gemini**, la prueba con "Probar" y elige el modelo.
  - Las claves se guardan solo en su navegador y viajan en cada pedido a `/api` (cabeceras `x-martwin-*`); el servidor no las guarda.
- **Gmail, Drive y Calendar**: "Entrar con Google". Cada usuario ve solo sus datos.
- Si alguien no carga claves, el chat usa las del servidor si las hay; si no, le pide que cargue una. El sitio no depende de créditos de IA del hosting.

## Volver a publicar

Render publica solo cada vez que se sube un commit a la rama `deploy/render` (está en `render.yaml`):

```powershell
git push origin deploy/render
```

Para forzar un deploy sin cambios: en el panel de Render, servicio `martwin` → **Manual Deploy → Deploy latest commit**.

La primera vez se crea desde Render: **New → Blueprint**, repo `mrtinaja/MarTwin-Agent-Core`, rama `deploy/render`.

## Variables de entorno (panel de Render)

| Variable | Para qué |
|---|---|
| `NEXTAUTH_URL` | `https://martwin.onrender.com` (ya viene en `render.yaml`) |
| `NEXTAUTH_SECRET` | Secreto interno de la sesión (Render lo genera solo) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | App OAuth de Google para "Entrar con Google" |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY` | Opcionales: respaldo del servidor para quien no cargue claves (lo gasta cualquiera; ponele tope en el proveedor) |
| `AI_PROVIDER` | Opcional: proveedor de respaldo (`openai`, `anthropic`, `gemini`, `openrouter`) |

En la app OAuth de Google (Google Cloud → Credenciales) tienen que figurar:
- Origen autorizado: `https://martwin.onrender.com`
- URIs de redireccionamiento: `https://martwin.onrender.com/api/auth/callback/google` y `https://martwin.onrender.com/api/google/oauth/callback`

Mientras la app de Google no esté verificada, solo pueden entrar los usuarios de prueba que se agreguen en la pantalla de consentimiento (hasta 100).

## Desarrollo local

```powershell
npm install
npm run dev
```

Abrí http://localhost:3000. Variables en `.env.local` (no se sube al repo).
