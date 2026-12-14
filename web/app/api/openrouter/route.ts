import { NextResponse } from 'next/server';
import { ownerId } from '../../../lib/auth';
import { api, HttpError, sameOrigin } from '../../../lib/http';
import { createOpenRouterFlow, OPENROUTER_COOKIE } from '../../../lib/openrouter-flow';

export function POST(req: Request) { return api(async () => {
  sameOrigin(req);
  const owner = await ownerId();
  if (!owner) throw new HttpError(401, 'Ingresá a tu espacio antes de conectar OpenRouter.');
  const origin = new URL(process.env.NEXTAUTH_URL || req.url).origin;
  const flow = createOpenRouterFlow(owner, origin);
  const response = NextResponse.json({ url: flow.url }, { headers: { 'Cache-Control': 'no-store' } });
  response.cookies.set(OPENROUTER_COOKIE, flow.cookie, { httpOnly: true, secure: origin.startsWith('https:'), sameSite: 'lax', maxAge: 600, path: '/api/openrouter' });
  return response;
}); }
