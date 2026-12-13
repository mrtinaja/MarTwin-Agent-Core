export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export async function body(req: Request, limit = 500000) {
  if (!req.headers.get('content-type')?.includes('application/json')) throw new HttpError(415, 'Se requiere JSON.');
  const reader = req.body?.getReader();
  if (!reader) throw new HttpError(400, 'Solicitud vacía.');
  let size = 0; const parts: Uint8Array[] = [];
  while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > limit) { await reader.cancel(); throw new HttpError(413, 'Contenido demasiado grande.'); } parts.push(value); }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { throw new HttpError(400, 'JSON inválido.'); }
}
export function sameOrigin(req: Request) {
  const origin = req.headers.get('origin');
  const expected = process.env.NEXTAUTH_URL || new URL(req.url).protocol + '//' + req.headers.get('host');
  if (!origin || origin !== new URL(expected).origin) throw new HttpError(403, 'Origen no permitido.');
}
export async function api(action: () => Promise<Response>) {
  try { return await action(); } catch (e) {
    const status = e instanceof HttpError ? e.status : 503;
    return Response.json({ error: e instanceof HttpError ? e.message : 'El servicio no está disponible. Revisá su configuración o reintentá.' }, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}
