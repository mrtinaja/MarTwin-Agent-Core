import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ownerId } from '../../../../lib/auth';
import { saveConnection } from '../../../../lib/db';
import { OPENROUTER_COOKIE, readOpenRouterFlow } from '../../../../lib/openrouter-flow';

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const origin = new URL(process.env.NEXTAUTH_URL || req.url).origin;
  const destination = new URL('/?openrouter=error#ajustes', origin);
  const store = await cookies();
  const cookie = store.get(OPENROUTER_COOKIE)?.value;
  store.delete(OPENROUTER_COOKIE);
  try {
    const owner = await ownerId();
    const verifier = readOpenRouterFlow(cookie, owner, params.get('state'));
    const code = params.get('code');
    if (!code || code.length > 2000 || !owner) throw new Error('Código faltante.');
    const response = await fetch('https://openrouter.ai/api/v1/auth/keys', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
      cache: 'no-store', signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) throw new Error('Autorización rechazada.');
    const data = await response.json() as { key?: string };
    if (typeof data.key !== 'string' || data.key.length < 15 || data.key.length > 500) throw new Error('Credencial inválida.');
    await saveConnection(owner, 'openrouter', data.key, 'openrouter/free');
    destination.searchParams.set('openrouter', 'connected');
  } catch { /* Do not expose authorization codes, credentials or provider responses. */ }
  return NextResponse.redirect(destination, { status: 303, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}
