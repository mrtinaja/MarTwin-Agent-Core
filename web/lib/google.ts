import { getConnection, saveConnection } from './db';
import { HttpError } from './http';

type Token = { access?: string; refresh?: string; expires?: number; scope?: string };

export async function googleAccess(owner: string) {
  const connection = await getConnection(owner, 'google');
  if (!connection) throw new HttpError(409, 'Conectá Google desde Ajustes.');
  const token: Token = JSON.parse(connection.secret);
  if (token.expires && token.expires * 1000 > Date.now() + 60000) return token.access as string;
  if (!token.refresh) throw new HttpError(409, 'Volvé a conectar Google para renovar el acceso.');
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, grant_type: 'refresh_token', refresh_token: token.refresh }), signal: AbortSignal.timeout(15000), cache: 'no-store' });
  if (!response.ok) throw new HttpError(409, 'Google requiere volver a conectar la cuenta.');
  const refreshed = await response.json();
  await saveConnection(owner, 'google', JSON.stringify({ ...token, access: refreshed.access_token, expires: Math.floor(Date.now() / 1000) + refreshed.expires_in }), 'oauth');
  return refreshed.access_token as string;
}

function googleError(status: number, data: unknown) {
  const message = (data as { error?: { message?: string } } | null)?.error?.message || '';
  if (status === 403 && /has not been used|is disabled|accessNotConfigured|not enabled/i.test(message)) {
    return new HttpError(409, 'Falta habilitar una API de Google (Drive, Calendar o Gmail) en el proyecto.');
  }
  if (status === 403 && /insufficient|scope|permission/i.test(message)) {
    return new HttpError(409, 'Faltan permisos de Google. Volvé a conectar tu cuenta para autorizarlos.');
  }
  if (status === 401) return new HttpError(409, 'Google rechazó el acceso. Volvé a conectar tu cuenta.');
  if (status === 429) return new HttpError(429, 'Google alcanzó el límite de uso. Probá en un minuto.');
  return new HttpError(409, 'Google no respondió como se esperaba.');
}

export async function googleJson<T>(owner: string, url: string, init?: RequestInit): Promise<T> {
  const access = await googleAccess(owner);
  const response = await fetch(url, {
    ...init,
    headers: { ...(init?.headers || {}), Authorization: 'Bearer ' + access },
    cache: 'no-store',
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw googleError(response.status, await response.json().catch(() => null));
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
