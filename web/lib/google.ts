import { getConnection, saveConnection } from './db';
import { HttpError } from './http';
export async function googleAccess(owner: string) {
  const connection = await getConnection(owner, 'google');
  if (!connection) throw new HttpError(409, 'Conectá Google desde Conexiones.');
  const token = JSON.parse(connection.secret);
  if (token.expires * 1000 > Date.now() + 60000) return token.access as string;
  if (!token.refresh) throw new HttpError(409, 'Volvé a conectar Google para renovar el acceso.');
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, grant_type: 'refresh_token', refresh_token: token.refresh }), signal: AbortSignal.timeout(15000), cache: 'no-store' });
  if (!response.ok) throw new HttpError(409, 'Google requiere volver a conectar la cuenta.');
  const refreshed = await response.json();
  await saveConnection(owner, 'google', JSON.stringify({ ...token, access: refreshed.access_token, expires: Math.floor(Date.now() / 1000) + refreshed.expires_in }), 'oauth');
  return refreshed.access_token as string;
}
