import { z } from 'zod';
import { ownerId } from '../../../lib/auth';
import { listConnections, removeConnection, saveConnection } from '../../../lib/db';
import { api, body, HttpError, sameOrigin } from '../../../lib/http';
const connectionSchema = z.object({ provider: z.enum(['openai', 'gemini', 'anthropic']), secret: z.string().trim().min(15).max(500), model: z.string().trim().regex(/^[a-zA-Z0-9._-]{1,100}$/) });
export function GET() { return api(async () => { const owner = await ownerId(); if (!owner) throw new HttpError(401, 'Ingresá a tu cuenta.'); return Response.json(await listConnections(owner), { headers: { 'Cache-Control': 'no-store' } }); }); }
export function POST(req: Request) { return api(async () => { sameOrigin(req); const owner = await ownerId(); if (!owner) throw new HttpError(401, 'Ingresá a tu cuenta.'); const parsed = connectionSchema.safeParse(await body(req, 4000)); if (!parsed.success) throw new HttpError(400, 'Revisá proveedor, clave y modelo.'); const c = parsed.data; await saveConnection(owner, c.provider, c.secret, c.model); return Response.json({ saved: true }); }); }
export function DELETE(req: Request) { return api(async () => { sameOrigin(req); const owner = await ownerId(); if (!owner) throw new HttpError(401, 'Ingresá a tu cuenta.'); const data = await body(req, 1000); if (!['google','openai','gemini'].includes(data.provider)) throw new HttpError(400, 'Proveedor inválido.'); await removeConnection(owner, data.provider); return Response.json({ removed: true }); }); }
