import { randomBytes, createHash } from 'node:crypto';
import { encrypt, decrypt } from './crypto.ts';

export const OPENROUTER_COOKIE = 'martwin-openrouter-flow';
export function createOpenRouterFlow(owner: string, origin: string) {
  const verifier = randomBytes(32).toString('base64url');
  const state = randomBytes(32).toString('base64url');
  const authorization = new URL('https://openrouter.ai/auth');
  authorization.search = new URLSearchParams({
    callback_url: new URL('/api/openrouter/callback', origin).toString(),
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256', state, key_label: 'MarTwin · modelos gratuitos', expiration: '30-days'
  }).toString();
  return { url: authorization.toString(), cookie: encrypt(JSON.stringify({ owner, verifier, state, expires: Date.now() + 600_000 })) };
}
export function readOpenRouterFlow(cookie: string | undefined, owner: string | undefined, state: string | null) {
  if (!cookie || !owner || !state) throw new Error('Autorización incompleta.');
  const flow = JSON.parse(decrypt(cookie)) as { owner: string; state: string; verifier: string; expires: number };
  if (flow.owner !== owner || flow.state !== state || !Number.isFinite(flow.expires) || flow.expires <= Date.now() || !/^[a-zA-Z0-9_-]{43}$/.test(flow.verifier)) throw new Error('Autorización inválida o vencida.');
  return flow.verifier;
}
