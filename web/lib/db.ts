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
const globalDb = globalThis as unknown as { martwinPool?: Pool; martwinReady?: Promise<void> };
function db() {
  if (!process.env.DATABASE_URL) throw new Error('Almacenamiento no configurado.');
  return globalDb.martwinPool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
}
async function ready() {
  await (globalDb.martwinReady ??= db().query(`CREATE TABLE IF NOT EXISTS martwin_workspaces (owner TEXT PRIMARY KEY, data JSONB NOT NULL, revision INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS martwin_connections (owner TEXT NOT NULL, provider TEXT NOT NULL, secret TEXT NOT NULL, model TEXT NOT NULL, PRIMARY KEY(owner, provider));
    CREATE TABLE IF NOT EXISTS martwin_usage (owner TEXT NOT NULL, day DATE NOT NULL, calls INTEGER NOT NULL, PRIMARY KEY(owner, day));`).then(() => undefined).catch(e => { globalDb.martwinReady = undefined; throw e; }));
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
