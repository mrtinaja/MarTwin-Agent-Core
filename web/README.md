# MarTwin Web

Interfaz Órbita con paleta Carbono (grafito + cian), logo Enlace animado, claro/oscuro, Docs por categorías, tablero de tareas y chat con selección documental. Proyecto ficticio sin acceso a la documentación histórica del repositorio.

## Ejecutar

Node 22. `npm ci`, `npm run build`, `npm start -- --port 3100`. Para desarrollo: `npm run dev -- --port 3100`.

La demo funciona sin claves ni base de datos. Conserva documentos y tareas ficticias en localStorage del navegador. Sus respuestas de chat están identificadas como ejemplos deterministas sin modelo IA. No ingreses datos sensibles en la demo.

## Render

El Blueprint raíz actualiza el servicio web Free existente `martwin`, con `rootDir: web`, sin contratar base de datos ni servicios IA. Desplegar la rama `deploy/render`. La implementación original está en `feat/render-web`. También se puede crear un servicio manual con raíz `web`, build `npm ci --no-audit --no-fund && npm run build`, start `npm start`, plan Free y health `/api/health`.

El dominio real lo asigna Render. Establecer `NEXTAUTH_URL` a su URL HTTPS definitiva antes de habilitar Google. No usar exportación estática: hay rutas API.

## Habilitar cuentas privadas

Configurar en Render (nunca en Git):

- `NEXTAUTH_URL`: URL HTTPS definitiva, sin ruta.
- `NEXTAUTH_SECRET`: secreto aleatorio estable. El Blueprint lo genera.
- `CREDENTIAL_ENCRYPTION_KEY`: al menos 32 caracteres aleatorios, estable. El Blueprint lo genera. Respaldarla por un canal seguro; cambiarla invalida conexiones guardadas.
- `DATABASE_URL`: conexión PostgreSQL persistente. Usar SSL verificado si el proveedor lo requiere; nunca desactivar verificación de certificados. No almacenar datos en el disco efímero del servicio Render.
- `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`: cliente OAuth web del propietario.

Google Cloud: crear un cliente OAuth web, configurar pantalla de consentimiento y habilitar Drive API y Calendar API. Callback `https://DOMINIO/api/auth/callback/google`. El ingreso pide solo identidad. El botón de Conexiones agrega `drive.file` y `calendar.readonly`. Google puede requerir usuarios de prueba o verificación para publicar permisos sensibles. Ningún usuario necesita modificar variables del servidor: vincula Google por OAuth desde MarTwin.

Sin cualquiera de las configuraciones requeridas, el acceso privado permanece deshabilitado y la demo sigue disponible. Las tablas se crean con `CREATE TABLE IF NOT EXISTS` al primer acceso privado; usar un rol de base de datos autorizado a crearlas. Antes de usar datos reales, verificar login, guardado tras reinicio y acceso con dos cuentas distintas contra la base definitiva. Respaldar PostgreSQL según el proveedor. La modalidad gratuita de Render Postgres expira y no constituye almacenamiento permanente para producción; no se aprovisiona automáticamente.

## Conexiones IA

Cada usuario guarda su propia clave OpenAI o Gemini y el ID de un modelo habilitado. Puede importar un `.env` desde el formulario: solo se reconocen `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `OPENAI_MODEL` y `GEMINI_MODEL`. El archivo se analiza en el navegador; solo se envía la conexión elegida al guardar. No se aceptan variables de configuración global desde usuarios.

Credenciales cifradas con AES-256-GCM y nonce único; tokens OAuth no se envían a la sesión del navegador. No se retornan claves desde la API. El chat envía únicamente la pregunta actual y hasta 10 documentos seleccionados (18.000 caracteres de contexto), con límite de 1.200 tokens de salida y 20 intentos por usuario/día, sin reintentos automáticos. No incluye memoria de conversaciones anteriores. El usuario debe autorizar el envío y consumo antes de consultar. El contador limita solicitudes, no garantiza un tope monetario: configurar presupuesto y cuotas también en la cuenta del proveedor. No hay clave compartida del propietario ni fallbacks pagos.

Drive lista solo archivos autorizados para la aplicación; el alcance `drive.file` no permite explorar todo el Drive. Calendar muestra hasta ocho próximos eventos. Desconectar elimina las credenciales de MarTwin; para revocar acceso también usar la sección de permisos de la cuenta Google.

## Verificar

`npm test`, `npm run check`, `npm run build`. Con el servidor en puerto 3100: `node tests/http-smoke.mjs`. Para otro dominio establecer `TEST_BASE_URL`. Las pruebas no hacen llamadas a IA ni usan claves reales.

Pruebas manuales: agregar/mover tareas, editar/importar/exportar documentos, recargar y conservar cambios de demo, chat guiado, modos claro/oscuro, reducir movimiento, pantallas móvil/escritorio. La autenticación y APIs reales requieren configuración externa; no afirmar que están verificadas sin una cuenta configurada.
