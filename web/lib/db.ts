import 'server-only';
import { isDeepStrictEqual } from 'node:util';
function privateWorkspace(data: Workspace): Workspace {
  return {
    documents: data.documents.filter(d => !seed.documents.some(example => isDeepStrictEqual(example,d))),
    tasks: data.tasks.filter(t => !seed.tasks.some(example => isDeepStrictEqual(example,t)))
  };
}
import { Pool } from 'pg';
import { seed, type Workspace } from './domain';
import { encrypt, decrypt } from './crypto';
import { LIMITS, type ContextExtract } from './context-import';
const globalDb = globalThis as unknown as { martwinPool?: Pool; martwinReady?: Promise<void> };
function db() {
  if (!process.env.DATABASE_URL) throw new Error('Almacenamiento no configurado.');
  return globalDb.martwinPool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
}
async function ready() {
  await (globalDb.martwinReady ??= db().query(`CREATE TABLE IF NOT EXISTS martwin_workspaces (owner TEXT PRIMARY KEY, data JSONB NOT NULL, revision INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS martwin_connections (owner TEXT NOT NULL, provider TEXT NOT NULL, secret TEXT NOT NULL, model TEXT NOT NULL, PRIMARY KEY(owner, provider));
    CREATE TABLE IF NOT EXISTS martwin_usage (owner TEXT NOT NULL, day DATE NOT NULL, calls INTEGER NOT NULL, PRIMARY KEY(owner, day));
    CREATE TABLE IF NOT EXISTS martwin_context (owner TEXT NOT NULL, id TEXT NOT NULL, source TEXT NOT NULL, at TIMESTAMPTZ NOT NULL, data TEXT NOT NULL, PRIMARY KEY(owner, id));`).then(() => undefined).catch(e => { globalDb.martwinReady = undefined; throw e; }));
}
export async function loadWorkspace(owner: string) {
  await ready();
  await db().query('INSERT INTO martwin_workspaces(owner,data) VALUES($1,$2) ON CONFLICT DO NOTHING', [owner, JSON.stringify({documents:[],tasks:[]})]);
  const { rows } = await db().query('SELECT data,revision FROM martwin_workspaces WHERE owner=$1', [owner]);
  return { workspace: privateWorkspace(rows[0].data), revision: rows[0].revision as number };
}
export async function saveWorkspace(owner: string, workspace: Workspace, revision: number) {
  await ready();
  const result = await db().query('UPDATE martwin_workspaces SET data=$2,revision=revision+1 WHERE owner=$1 AND revision=$3 RETURNING revision', [owner, JSON.stringify(workspace), revision]);
  return result.rows[0]?.revision as number | undefined;
}
export async function saveConnection(owner: string, provider: string, secret: string, model: string) {
  await ready();
  await db().query('INSERT INTO martwin_connections VALUES($1,$2,$3,$4) ON CONFLICT(owner,provider) DO UPDATE SET secret=$3,model=$4', [owner, provider, encrypt(secret), model]);
}
export async function getConnection(owner: string, provider: string) {
  await ready();
  const { rows } = await db().query('SELECT secret,model FROM martwin_connections WHERE owner=$1 AND provider=$2', [owner, provider]);
  return rows[0] ? { secret: decrypt(rows[0].secret), model: rows[0].model as string } : null;
}
export async function listConnections(owner: string) {
  await ready();
  return (await db().query('SELECT provider,model FROM martwin_connections WHERE owner=$1', [owner])).rows;
}
export async function removeConnection(owner: string, provider: string) {
  await ready();
  await db().query('DELETE FROM martwin_connections WHERE owner=$1 AND provider=$2', [owner, provider]);
}
export async function reserveCall(owner: string) {
  await ready();
  const result = await db().query(`INSERT INTO martwin_usage VALUES($1,CURRENT_DATE,1) ON CONFLICT(owner,day) DO UPDATE SET calls=martwin_usage.calls+1 WHERE martwin_usage.calls<20 RETURNING calls`, [owner]);
  return result.rowCount === 1;
}

// Contexto importado de otros asistentes: todo el contenido va cifrado; en claro solo la fuente y la fecha para ordenar.
export async function saveContext(owner: string, items: ContextExtract[]) {
  await ready();
  const client = await db().connect();
  try {
    await client.query('BEGIN');
    for (const item of items) {
      await client.query('INSERT INTO martwin_context VALUES($1,$2,$3,$4,$5) ON CONFLICT(owner,id) DO UPDATE SET source=$3,at=$4,data=$5', [owner, item.id, item.source, item.date, encrypt(JSON.stringify(item))]);
    }
    const total = Number((await client.query('SELECT count(*) FROM martwin_context WHERE owner=$1', [owner])).rows[0].count);
    if (total > LIMITS.sessions) { await client.query('ROLLBACK'); return { saved: false, total }; }
    await client.query('COMMIT');
    return { saved: true, total };
  } catch (e) { await client.query('ROLLBACK').catch(() => undefined); throw e; }
  finally { client.release(); }
}
export async function listContext(owner: string): Promise<ContextExtract[]> {
  await ready();
  const { rows } = await db().query('SELECT data FROM martwin_context WHERE owner=$1 ORDER BY at DESC', [owner]);
  return rows.map(r => JSON.parse(decrypt(r.data)) as ContextExtract);
}
export async function removeContext(owner: string, ids?: string[]) {
  await ready();
  const result = ids ? await db().query('DELETE FROM martwin_context WHERE owner=$1 AND id = ANY($2::text[])', [owner, ids])
    : await db().query('DELETE FROM martwin_context WHERE owner=$1', [owner]);
  return result.rowCount ?? 0;
}
