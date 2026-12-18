import { z } from 'zod';
import { ownerId } from '../../../lib/auth';
import { listContext, removeContext, saveContext } from '../../../lib/db';
import { contextSources, LIMITS, redactSecrets } from '../../../lib/context-import';
import { api, body, HttpError, sameOrigin } from '../../../lib/http';
export const dynamic = 'force-dynamic';
const item = z.object({
  id: z.string().min(3).max(160), source: z.enum(contextSources), title: z.string().min(1).max(LIMITS.title),
  date: z.string().datetime({ offset: true }), project: z.string().max(LIMITS.project), messages: z.number().int().min(0).max(1_000_000),
  excerpt: z.string().min(1).max(LIMITS.excerpt)
});
const postSchema = z.object({ items: z.array(item).min(1).max(50) });
const deleteSchema = z.union([z.object({ all: z.literal(true) }), z.object({ ids: z.array(z.string().max(160)).min(1).max(LIMITS.sessions) })]);
const noStore = { headers: { 'Cache-Control': 'no-store' } };
async function owner() { const id = await ownerId(); if (!id) throw new HttpError(401, 'Ingresá a tu cuenta.'); return id; }
export function GET() { return api(async () => Response.json({ items: await listContext(await owner()), limit: LIMITS.sessions }, noStore)); }
export function POST(req: Request) { return api(async () => {
  sameOrigin(req); const id = await owner();
  const parsed = postSchema.safeParse(await body(req, 250000));
  if (!parsed.success) throw new HttpError(400, 'Las sesiones no tienen el formato esperado.');
  // Segunda pasada en el servidor por si el navegador no tapó alguna clave.
  const items = parsed.data.items.map(i => ({ ...i, title: redactSecrets(i.title).text, project: redactSecrets(i.project).text, excerpt: redactSecrets(i.excerpt).text }));
  const result = await saveContext(id, items);
  if (!result.saved) throw new HttpError(409, `Superarías el máximo de ${LIMITS.sessions} sesiones. Borrá algunas o importá menos.`);
  return Response.json({ saved: items.length, total: result.total }, noStore);
}); }
export function DELETE(req: Request) { return api(async () => {
  sameOrigin(req); const id = await owner();
  const parsed = deleteSchema.safeParse(await body(req, 60000));
  if (!parsed.success) throw new HttpError(400, 'Indicá qué sesiones borrar.');
  return Response.json({ removed: await removeContext(id, 'ids' in parsed.data ? parsed.data.ids : undefined) }, noStore);
}); }
