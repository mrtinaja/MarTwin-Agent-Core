import { authConfigured } from '../../../lib/auth';
export const dynamic = 'force-dynamic';
export function GET() { return Response.json({ status: 'ok', authentication: authConfigured, storage: Boolean(process.env.DATABASE_URL), ai: 'user-managed' }, { headers: { 'Cache-Control': 'no-store' } }); }
