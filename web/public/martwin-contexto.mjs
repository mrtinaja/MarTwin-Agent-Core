#!/usr/bin/env node
// MarTwin · junta tus sesiones locales de Cursor, Claude Code y Codex en un archivo para subir a MarTwin (sección Contexto).
// No envía nada por internet: solo lee esas carpetas y escribe martwin-contexto.json donde lo corras.
// Uso: node martwin-contexto.mjs [--dias 90] [--solo cursor,claude-code,codex] [--salida archivo.json]
// Requiere Node 22.13 o más nuevo (para leer la base de Cursor).

import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, platform, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const days = Math.max(0, Number(option('dias', '90')) || 0);
const only = new Set(option('solo', 'cursor,claude-code,codex').split(',').map(s => s.trim()));
const output = resolve(option('salida', 'martwin-contexto.json'));
const since = days > 0 ? Date.now() - days * 86400_000 : 0;
const home = process.env.MARTWIN_HOME || homedir();
const MAX_MESSAGES = 60, MAX_CHARS = 2000;

const textOf = v => typeof v === 'string' ? v : Array.isArray(v) ? v.map(textOf).filter(Boolean).join('\n')
  : v && typeof v === 'object' && (!v.type || ['text', 'input_text', 'output_text'].includes(v.type)) && typeof v.text === 'string' ? v.text : '';
const iso = v => { if (typeof v === 'number') return new Date(v < 1e12 ? v * 1000 : v).toISOString(); const d = new Date(v || 0); return Number.isNaN(d.getTime()) ? new Date(0).toISOString() : d.toISOString(); };
const folder = p => (p || '').replace(/[\\/]+$/, '').split(/[\\/]/).filter(Boolean).pop() || '';
const trim = list => { const kept = list.filter(m => m && m.trim()).map(m => m.slice(0, MAX_CHARS)); return kept.length > MAX_MESSAGES ? [...kept.slice(0, 3), ...kept.slice(-(MAX_MESSAGES - 3))] : kept; };
const rows = text => text.split(/\r?\n/).flatMap(l => { try { return l.trim() ? [JSON.parse(l)] : []; } catch { return []; } });
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name); let s; try { s = statSync(p); } catch { continue; }
    if (s.isDirectory()) { if (name !== 'subagents') walk(p, out); }
    else if (name.endsWith('.jsonl') && s.mtimeMs >= since) out.push(p);
  }
  return out;
}

function claudeCode() {
  return walk(join(home, '.claude', 'projects')).flatMap(file => {
    const userMessages = []; let title = '', date = '', cwd = '', id = '', lastReply = '';
    for (const r of rows(readFileSync(file, 'utf8'))) {
      if (r.type === 'custom-title') title = r.customTitle || title;
      if ((r.type !== 'user' && r.type !== 'assistant') || r.isSidechain || r.isMeta || !r.message) continue;
      id ||= r.sessionId || ''; cwd = r.cwd || cwd; date = r.timestamp || date;
      const c = r.message.content;
      if (r.type === 'user') { if (!(Array.isArray(c) && c.some(x => x.type === 'tool_result'))) userMessages.push(textOf(c)); }
      else { const t = textOf(c); if (t.trim()) lastReply = t.slice(-MAX_CHARS); }
    }
    const kept = trim(userMessages);
    return kept.length ? [{ source: 'claude-code', originalId: id || basename(file), title, date: iso(date), project: folder(cwd), userMessages: kept, lastReply }] : [];
  });
}

function codex() {
  return [join(home, '.codex', 'sessions'), join(home, '.codex', 'archived_sessions')].flatMap(dir => walk(dir)).flatMap(file => {
    const all = rows(readFileSync(file, 'utf8'));
    const meta = all.find(r => r.type === 'session_meta')?.payload; if (!meta) return [];
    const userMessages = []; let lastReply = '', date = meta.timestamp;
    for (const r of all) {
      date = r.timestamp || date; const p = r.payload;
      if (r.type !== 'response_item' || p?.type !== 'message') continue;
      if (p.role === 'user') userMessages.push(textOf(p.content));
      else if (p.role === 'assistant') { const t = textOf(p.content); if (t.trim()) lastReply = t.slice(-MAX_CHARS); }
    }
    const kept = trim(userMessages);
    return kept.length ? [{ source: 'codex', originalId: meta.id || meta.session_id || basename(file), title: '', date: iso(date), project: folder(meta.cwd), userMessages: kept, lastReply }] : [];
  });
}

function cursorDir() {
  if (process.env.MARTWIN_CURSOR_DIR) return process.env.MARTWIN_CURSOR_DIR;
  if (platform() === 'win32') return join(process.env.APPDATA || join(home, 'AppData', 'Roaming'), 'Cursor', 'User');
  if (platform() === 'darwin') return join(home, 'Library', 'Application Support', 'Cursor', 'User');
  return join(process.env.XDG_CONFIG_HOME || join(home, '.config'), 'Cursor', 'User');
}

async function cursor() {
  const user = cursorDir(); const global = join(user, 'globalStorage', 'state.vscdb');
  if (!existsSync(global)) { console.log('· Cursor: no encontré', global); return []; }
  let DatabaseSync;
  try { ({ DatabaseSync } = await import('node:sqlite')); } catch { console.log('· Cursor: hace falta Node 22.13 o más nuevo para leer su base. Se saltea.'); return []; }
  const open = path => {
    try { return { db: new DatabaseSync(path, { readOnly: true }), cleanup: () => {} }; } catch {
      // Si Cursor tiene la base bloqueada, se lee una copia temporal que se borra al terminar.
      const dir = mkdtempSync(join(tmpdir(), 'martwin-')); const copy = join(dir, 'state.vscdb'); copyFileSync(path, copy);
      return { db: new DatabaseSync(copy, { readOnly: true }), cleanup: () => rmSync(dir, { recursive: true, force: true }) };
    }
  };
  const value = v => v == null ? null : typeof v === 'string' ? v : Buffer.from(v).toString('utf8');
  const json = v => { try { return JSON.parse(value(v)); } catch { return null; } };

  // Carpeta de proyecto de cada chat: cada workspace lista sus chats en ItemTable.
  const projects = new Map();
  const ws = join(user, 'workspaceStorage');
  if (existsSync(ws)) for (const name of readdirSync(ws)) {
    try {
      const meta = JSON.parse(readFileSync(join(ws, name, 'workspace.json'), 'utf8'));
      const path = decodeURIComponent(String(meta.folder || meta.workspace || '').replace(/^file:\/\//, ''));
      const { db, cleanup } = open(join(ws, name, 'state.vscdb'));
      try {
        const row = db.prepare("SELECT value FROM ItemTable WHERE key = 'composer.composerData'").get();
        for (const c of json(row?.value)?.allComposers || []) if (c.composerId) projects.set(c.composerId, folder(path));
      } finally { db.close(); cleanup(); }
    } catch { /* workspace sin chats o con otro formato */ }
  }

  const { db, cleanup } = open(global);
  try {
    const bubble = db.prepare('SELECT value FROM cursorDiskKV WHERE key = ?');
    const out = [];
    for (const row of db.prepare("SELECT key, value FROM cursorDiskKV WHERE key LIKE 'composerData:%'").iterate()) {
      const c = json(row.value); if (!c) continue;
      const id = c.composerId || String(row.key).slice('composerData:'.length);
      const updated = c.lastUpdatedAt || c.createdAt || 0;
      if (updated && updated < since) continue;
      // Formato viejo: la conversación viene adentro. Formato nuevo: solo encabezados y cada mensaje en su propia fila.
      const headers = Array.isArray(c.conversation) && c.conversation.length ? c.conversation : c.fullConversationHeadersOnly || [];
      const userMessages = []; let lastReply = '';
      for (const h of headers) {
        const b = h.text !== undefined ? h : json(bubble.get(`bubbleId:${id}:${h.bubbleId}`)?.value);
        if (!b) continue;
        const text = typeof b.text === 'string' ? b.text : '';
        if ((b.type ?? h.type) === 1) userMessages.push(text);
        else if (text.trim()) lastReply = text.slice(-MAX_CHARS);
      }
      const kept = trim(userMessages);
      if (kept.length) out.push({ source: 'cursor', originalId: id, title: c.name || '', date: iso(updated), project: projects.get(id) || '', userMessages: kept, lastReply });
    }
    return out;
  } finally { db.close(); cleanup(); }
}

const sessions = [];
for (const [name, read] of [['claude-code', claudeCode], ['codex', codex], ['cursor', cursor]]) {
  if (!only.has(name)) continue;
  try { const found = await read(); sessions.push(...found); console.log(`· ${name}: ${found.length} sesiones`); }
  catch (e) { console.log(`· ${name}: no se pudo leer (${e instanceof Error ? e.message : e})`); }
}
writeFileSync(output, JSON.stringify({ format: 'martwin-context', version: 1, created: new Date().toISOString(), days, sessions }));
console.log(`\nListo: ${sessions.length} sesiones en ${output}`);
console.log('Subilo en MarTwin → Contexto → Subir archivos. Antes de importar vas a ver qué se guarda de cada una.');
