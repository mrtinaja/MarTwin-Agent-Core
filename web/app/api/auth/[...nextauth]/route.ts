import NextAuth from 'next-auth';
import { authConfigured, authOptions } from '../../../../lib/auth';
const handler = NextAuth(authOptions);
export function GET(req: Request, context: unknown) {
  if (!authConfigured) {
    const path = new URL(req.url).pathname;
    if (path.endsWith('/session')) return Response.json(null);
    if (path.endsWith('/providers')) return Response.json({});
    return Response.json({ error: 'Autenticación pendiente de configuración.' }, { status: 503 });
  }
  return handler(req, context);
}
export function POST(req: Request, context: unknown) { return authConfigured ? handler(req, context) : Response.json({ error: 'Autenticación pendiente de configuración.' }, { status: 503 }); }
