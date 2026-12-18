import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { contextPrompt, parseContextFile, parsePlainText, redactSecrets, toExtract, LIMITS } from '../lib/context-import.ts';
import { listZip, readZipText } from '../lib/zip.ts';

const chatgpt = [{
  title: 'Plan de lanzamiento', conversation_id: 'c-1', create_time: 1765000000, update_time: 1765100000, current_node: 'n4',
  mapping: {
    root: { parent: null, message: null },
    n1: { parent: 'root', message: { author: { role: 'system' }, content: { content_type: 'text', parts: ['sistema'] }, metadata: { is_visually_hidden_from_conversation: true } } },
    n2: { parent: 'n1', message: { author: { role: 'user' }, content: { content_type: 'text', parts: ['Armame el cronograma del lanzamiento de la tienda'] } } },
    n3: { parent: 'n2', message: { author: { role: 'assistant' }, content: { content_type: 'text', parts: ['Acá tenés el cronograma.'] } } },
    n3b: { parent: 'n2', message: { author: { role: 'assistant' }, content: { content_type: 'text', parts: ['Rama descartada'] } } },
    n4: { parent: 'n3', message: { author: { role: 'user' }, content: { content_type: 'multimodal_text', parts: [{ asset_pointer: 'file' }, 'Sumale la campaña de mail'] } } }
  }
}];
const claudeAi = [{
  uuid: 'u-1', name: 'Informe trimestral', created_at: '2026-11-01T10:00:00Z', updated_at: '2026-11-02T10:00:00Z',
  chat_messages: [
    { sender: 'human', text: '', content: [{ type: 'text', text: 'Ayudame con el informe del Q3 para el directorio' }] },
    { sender: 'assistant', text: 'Listo, armé la estructura.' }
  ]
}];
const claudeCode = [
  { type: 'custom-title', customTitle: 'Arreglar login' },
  { type: 'user', sessionId: 's-1', cwd: 'C:\\Users\\ana\\proyectos\\tienda', timestamp: '2026-12-01T09:00:00Z', message: { content: '<system-reminder>ignorar</system-reminder>El login falla con Google' } },
  { type: 'user', sessionId: 's-1', isMeta: true, timestamp: '2026-12-01T09:00:01Z', message: { content: 'meta interna' } },
  { type: 'assistant', sessionId: 's-1', timestamp: '2026-12-01T09:01:00Z', message: { content: [{ type: 'thinking', thinking: 'x' }, { type: 'tool_use', name: 'Read' }] } },
  { type: 'user', sessionId: 's-1', timestamp: '2026-12-01T09:01:01Z', message: { content: [{ type: 'tool_result', content: 'archivo entero' }] } },
  { type: 'assistant', sessionId: 's-1', timestamp: '2026-12-01T09:02:00Z', message: { content: [{ type: 'text', text: 'Corregí el callback.' }] } },
  { type: 'user', sessionId: 's-1', isSidechain: true, timestamp: '2026-12-01T09:03:00Z', message: { content: 'subagente' } }
].map(r => JSON.stringify(r)).join('\n') + '\n{cortado';
const codex = [
  { type: 'session_meta', timestamp: '2026-12-02T08:00:00Z', payload: { id: 'x-1', cwd: '/home/ana/facturador', timestamp: '2026-12-02T08:00:00Z' } },
  { type: 'response_item', timestamp: '2026-12-02T08:00:01Z', payload: { type: 'message', role: 'developer', content: [{ type: 'input_text', text: 'instrucciones' }] } },
  { type: 'response_item', timestamp: '2026-12-02T08:00:02Z', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>cwd</environment_context>' }] } },
  { type: 'response_item', timestamp: '2026-12-02T08:00:03Z', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Agregá el PDF de la factura B' }] } },
  { type: 'response_item', timestamp: '2026-12-02T08:05:00Z', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Listo el PDF.' }] } }
].map(r => JSON.stringify(r)).join('\n');

test('ChatGPT: sigue la rama activa y solo toma texto de la persona', () => {
  const [s] = parseContextFile('conversations.json', JSON.stringify(chatgpt));
  assert.equal(s.source, 'chatgpt'); assert.equal(s.title, 'Plan de lanzamiento');
  assert.deepEqual(s.userMessages, ['Armame el cronograma del lanzamiento de la tienda', 'Sumale la campaña de mail']);
  assert.equal(s.lastReply, 'Acá tenés el cronograma.'); assert.equal(s.date, new Date(1765100000 * 1000).toISOString());
});
test('claude.ai: lee chat_messages con texto en content', () => {
  const [s] = parseContextFile('conversations.json', JSON.stringify(claudeAi));
  assert.equal(s.source, 'claude'); assert.deepEqual(s.userMessages, ['Ayudame con el informe del Q3 para el directorio']); assert.equal(s.lastReply, 'Listo, armé la estructura.');
});
test('Claude Code: descarta herramientas, metadatos, subagentes y recordatorios inyectados', () => {
  const [s] = parseContextFile('s-1.jsonl', claudeCode);
  assert.equal(s.source, 'claude-code'); assert.equal(s.title, 'Arreglar login'); assert.equal(s.project, 'tienda');
  assert.deepEqual(s.userMessages, ['El login falla con Google']); assert.equal(s.lastReply, 'Corregí el callback.');
  assert.equal(s.originalId, 's-1');
});
test('Codex: toma el proyecto de session_meta y saltea el contexto de entorno', () => {
  const [s] = parseContextFile('rollout-1.jsonl', codex);
  assert.equal(s.source, 'codex'); assert.equal(s.project, 'facturador'); assert.equal(s.title, 'Agregá el PDF de la factura B');
  assert.deepEqual(s.userMessages, ['Agregá el PDF de la factura B']); assert.equal(s.date, '2026-12-02T08:05:00.000Z');
});
test('Archivo del script local y texto libre', () => {
  const bundle = { format: 'martwin-context', version: 1, sessions: [{ source: 'cursor', originalId: 'k1', title: 'Refactor', date: '2026-12-03T00:00:00Z', project: '', userMessages: ['Separá el módulo de pagos'], lastReply: '' }, { source: 'otro', originalId: 'k2', userMessages: ['x'] }] };
  const parsed = parseContextFile('martwin-contexto.json', JSON.stringify(bundle));
  assert.equal(parsed.length, 1); assert.equal(parsed[0].source, 'cursor');
  assert.equal(parseContextFile('notas.md', '# Obra\nPresupuesto del baño')[0].title, 'notas');
  assert.deepEqual(parseContextFile('foto.png', 'x'), []); assert.deepEqual(parseContextFile('roto.json', '{'), []);
  assert.deepEqual(parsePlainText('   '), []);
});
test('Las claves y contraseñas se tapan antes de enviar', () => {
  const sample = 'mi clave sk-ant-api03-abcdefghijklmnopqrstuv y AIzaSyA1234567890abcdefghijklmnopqrstu, password=hunter2hunter, Bearer abcdefghijklmnopqrstuvwxyz123, postgres://user:secreto@db.host/x, ghp_' + 'a'.repeat(36);
  const { text, count } = redactSecrets(sample);
  for (const secret of ['sk-ant-api03', 'AIzaSy', 'hunter2', 'abcdefghijklmnopqrstuvwxyz123', 'secreto', 'ghp_']) assert.ok(!text.includes(secret), secret);
  assert.ok(text.includes('password=[oculto]')); assert.ok(text.includes('Bearer [oculto]')); assert.ok(text.includes('postgres://[oculto]@db.host'));
  assert.equal(count, 6); assert.equal(redactSecrets('nada sensible por acá').count, 0);
});
test('El extracto respeta límites, conserva inicio y final y es idempotente por id', () => {
  const messages = Array.from({ length: 40 }, (_, i) => `pedido ${i} ` + 'x'.repeat(600));
  const { extract } = toExtract({ source: 'codex', originalId: 'abc', title: 't', date: '2026-12-01T00:00:00Z', project: 'p', userMessages: messages, lastReply: 'cierre' });
  assert.ok(extract.excerpt.length <= LIMITS.excerpt); assert.equal(extract.id, 'codex:abc'); assert.equal(extract.messages, 40);
  assert.ok(extract.excerpt.includes('pedido 0 ')); assert.ok(extract.excerpt.includes('pedido 39 ')); assert.ok(extract.excerpt.includes('pedidos intermedios'));
  assert.ok(extract.excerpt.endsWith('Último cierre del asistente: cierre'));
});
test('El contexto para el chat prioriza lo reciente y no pasa el máximo', () => {
  const item = (n: number) => ({ id: 'texto:' + n, source: 'texto' as const, title: 'Sesión ' + n, date: `2026-12-${String(n).padStart(2, '0')}T00:00:00Z`, project: '', messages: 1, excerpt: 'y'.repeat(900) });
  const prompt = contextPrompt([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(item), 3000);
  assert.ok(prompt.length <= 3000); assert.ok(prompt.startsWith('[Texto · 2026-12-10] Sesión 10')); assert.ok(!prompt.includes('Sesión 1\n'));
});

function makeZip(files: { name: string; text: string; store?: boolean }[]) {
  const locals: Buffer[] = []; const central: Buffer[] = []; let offset = 0;
  for (const f of files) {
    const raw = Buffer.from(f.text); const data = f.store ? raw : deflateRawSync(raw); const name = Buffer.from(f.name);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(f.store ? 0 : 8, 8);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(name.length, 26);
    const dir = Buffer.alloc(46); dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(f.store ? 0 : 8, 10);
    dir.writeUInt32LE(data.length, 20); dir.writeUInt32LE(raw.length, 24); dir.writeUInt16LE(name.length, 28); dir.writeUInt32LE(offset, 42);
    locals.push(local, name, data); central.push(dir, name); offset += 30 + name.length + data.length;
  }
  const cd = Buffer.concat(central); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return new Blob([Buffer.concat([...locals, cd, end])]);
}
test('El lector de zip encuentra y descomprime conversations.json sin leer el resto', async () => {
  const zip = makeZip([{ name: 'images/a.png', text: 'PNG', store: true }, { name: 'conversations.json', text: JSON.stringify(claudeAi) }, { name: 'users.json', text: '[]', store: true }]);
  const entries = await listZip(zip);
  assert.deepEqual(entries.map(e => e.name), ['images/a.png', 'conversations.json', 'users.json']);
  const text = await readZipText(zip, entries[1]);
  assert.equal(parseContextFile('conversations.json', text)[0].title, 'Informe trimestral');
  assert.equal(await readZipText(zip, entries[2]), '[]');
  await assert.rejects(listZip(new Blob(['no es zip'])));
});

test('lee la actividad de Gemini de Google Takeout y agrupa por día', async () => {
  const { parseContextFile } = await import('../lib/context-import.ts');
  const activity = [
    { header: 'Gemini Apps', title: 'Prompted armá el plan de la semana para MarTwin', time: '2026-12-17T18:00:00.000Z', products: ['Gemini Apps'], safeHtmlItem: [{ html: '<p>Listo: <b>tres</b> pasos &amp; un cierre.</p>' }] },
    { header: 'Gemini Apps', title: 'Prompted mi clave es sk-abcdefghijklmnopqrstuvwx1234', time: '2026-12-17T10:00:00.000Z', products: ['Gemini Apps'] },
    { header: 'Apps de Gemini', title: 'Instrucción: resumí el mail de Vocaturo', time: '2026-12-16T09:00:00.000Z', products: ['Apps de Gemini'] },
    { header: 'Gemini Apps', title: 'Used Gemini Apps', time: '2026-12-16T08:00:00.000Z', products: ['Gemini Apps'] },
    { header: 'Search', title: 'Searched for clima', time: '2026-12-16T07:00:00.000Z', products: ['Search'] }
  ];
  const sessions = parseContextFile('Takeout/Mi actividad/Apps de Gemini/MiActividad.json', JSON.stringify(activity));
  assert.equal(sessions.length, 2);
  const day = sessions.find(s => s.originalId === '2026-12-17')!;
  assert.equal(day.source, 'gemini');
  assert.equal(day.userMessages[0].startsWith('mi clave'), true);
  assert.equal(day.userMessages[1], 'armá el plan de la semana para MarTwin');
  assert.match(day.lastReply, /tres pasos & un cierre/);
  assert.deepEqual(sessions.find(s => s.originalId === '2026-12-16')!.userMessages, ['resumí el mail de Vocaturo']);
});
