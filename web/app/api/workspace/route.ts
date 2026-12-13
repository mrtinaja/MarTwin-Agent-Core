import { ownerId } from '../../../lib/auth';
import { loadWorkspace, saveWorkspace } from '../../../lib/db';
import { workspaceSchema } from '../../../lib/domain';
import { api, body, HttpError, sameOrigin } from '../../../lib/http';
export const dynamic = 'force-dynamic';
export function GET() { return api(async () => { const owner = await ownerId(); if (!owner) throw new HttpError(401, 'Ingresá a tu cuenta.'); return Response.json(await loadWorkspace(owner), { headers: { 'Cache-Control': 'no-store' } }); }); }
export function PUT(req: Request) { return api(async () => {
  sameOrigin(req); const owner = await ownerId(); if (!owner) throw new HttpError(401, 'Ingresá a tu cuenta.');
  const data = await body(req); const parsed = workspaceSchema.safeParse(data.workspace);
  if (!parsed.success || !Number.isSafeInteger(data.revision) || data.revision < 0) throw new HttpError(400, 'Documentos o tareas inválidos.');
  const revision = await saveWorkspace(owner, parsed.data, data.revision);
  if (revision === undefined) throw new HttpError(409, 'Hay cambios desde otra pestaña. Recargá antes de guardar.');
  return Response.json({ revision });
}); }
