import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parseContextFile } from '../lib/context-import.ts';

test('El script local junta Cursor (formato viejo y nuevo), Claude Code y Codex sin subir nada', () => {
  const home = mkdtempSync(join(tmpdir(), 'martwin-home-'));
  try {
    const now = new Date().toISOString();
    mkdirSync(join(home, '.claude', 'projects', 'p', 'subagents'), { recursive: true });
    writeFileSync(join(home, '.claude', 'projects', 'p', 's.jsonl'), JSON.stringify({ type: 'user', sessionId: 'cc', cwd: '/x/tienda', timestamp: now, message: { content: 'Armá el carrito' } }));
    writeFileSync(join(home, '.claude', 'projects', 'p', 'subagents', 'a.jsonl'), JSON.stringify({ type: 'user', sessionId: 'sub', timestamp: now, message: { content: 'subagente' } }));
    mkdirSync(join(home, '.codex', 'sessions', '2026', '12', '01'), { recursive: true });
    writeFileSync(join(home, '.codex', 'sessions', '2026', '12', '01', 'r.jsonl'), [{ type: 'session_meta', payload: { id: 'cx', cwd: '/y/facturas', timestamp: now } }, { type: 'response_item', timestamp: now, payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Sumá el IVA' }] } }].map(r => JSON.stringify(r)).join('\n'));
    const cursor = join(home, 'cursor'); mkdirSync(join(cursor, 'globalStorage'), { recursive: true }); mkdirSync(join(cursor, 'workspaceStorage', 'w1'), { recursive: true });
    const db = new DatabaseSync(join(cursor, 'globalStorage', 'state.vscdb'));
    db.exec('CREATE TABLE cursorDiskKV (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)');
    const put = db.prepare('INSERT INTO cursorDiskKV VALUES (?, ?)');
    put.run('composerData:new', JSON.stringify({ composerId: 'new', name: 'Pagos', lastUpdatedAt: Date.now(), fullConversationHeadersOnly: [{ bubbleId: 'b1', type: 1 }, { bubbleId: 'b2', type: 2 }] }));
    put.run('bubbleId:new:b1', Buffer.from(JSON.stringify({ type: 1, text: 'Separá el módulo de pagos' })));
    put.run('bubbleId:new:b2', JSON.stringify({ type: 2, text: 'Hecho' }));
    put.run('composerData:old', JSON.stringify({ composerId: 'old', name: 'Viejo', lastUpdatedAt: Date.now(), conversation: [{ type: 1, text: 'Migrá a TypeScript' }] }));
    put.run('composerData:antiguo', JSON.stringify({ composerId: 'antiguo', lastUpdatedAt: Date.now() - 400 * 86400_000, conversation: [{ type: 1, text: 'fuera de período' }] }));
    db.close();
    writeFileSync(join(cursor, 'workspaceStorage', 'w1', 'workspace.json'), JSON.stringify({ folder: 'file:///c%3A/proyectos/billetera' }));
    const ws = new DatabaseSync(join(cursor, 'workspaceStorage', 'w1', 'state.vscdb'));
    ws.exec('CREATE TABLE ItemTable (key TEXT UNIQUE, value BLOB)');
    ws.prepare('INSERT INTO ItemTable VALUES (?, ?)').run('composer.composerData', JSON.stringify({ allComposers: [{ composerId: 'new' }] }));
    ws.close();
    const out = join(home, 'salida.json');
    execFileSync(process.execPath, ['public/martwin-contexto.mjs', '--salida', out], { env: { ...process.env, MARTWIN_HOME: home, MARTWIN_CURSOR_DIR: cursor }, stdio: 'pipe' });
    const sessions = parseContextFile('martwin-contexto.json', readFileSync(out, 'utf8'));
    const by = Object.fromEntries(sessions.map(s => [s.originalId, s]));
    assert.deepEqual(Object.keys(by).sort(), ['cc', 'cx', 'new', 'old']);
    assert.equal(by.new.project, 'billetera'); assert.deepEqual(by.new.userMessages, ['Separá el módulo de pagos']); assert.equal(by.new.lastReply, 'Hecho');
    assert.equal(by.old.title, 'Viejo'); assert.equal(by.cc.project, 'tienda'); assert.equal(by.cx.project, 'facturas');
  } finally { rmSync(home, { recursive: true, force: true }); }
});
