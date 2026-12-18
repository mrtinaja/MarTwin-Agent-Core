// Lectores de sesiones de otros asistentes. Corren en el navegador (y en las pruebas):
// los archivos originales nunca salen del equipo; solo se envía el extracto que arma `toExtract`.

export const contextSources = ['chatgpt', 'claude', 'claude-code', 'codex', 'cursor', 'gemini', 'texto'] as const;
export type ContextSource = typeof contextSources[number];
export const sourceLabel: Record<ContextSource, string> = {
  chatgpt: 'ChatGPT', claude: 'Claude', 'claude-code': 'Claude Code', codex: 'Codex', cursor: 'Cursor', gemini: 'Gemini', texto: 'Texto'
};

/** Sesión tal como se leyó: solo los pedidos de la persona y, como mucho, el último cierre del asistente. */
export type RawSession = {
  source: ContextSource;
  originalId: string;
  title: string;
  date: string; // ISO
  project: string;
  userMessages: string[];
  lastReply: string;
};

/** Lo único que se guarda en el servidor (cifrado). */
export type ContextExtract = {
  id: string;
  source: ContextSource;
  title: string;
  date: string;
  project: string;
  messages: number;
  excerpt: string;
};

export const LIMITS = { title: 160, project: 160, excerpt: 3000, message: 400, reply: 300, sessions: 300 } as const;

const SECRET_PATTERNS: RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\bsk-(?:ant-|proj-|or-v1-)?[A-Za-z0-9_-]{16,}/g,
  /\bAIza[0-9A-Za-z_-]{30,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{30,}/g,
  /\bxox[abposr]-[A-Za-z0-9-]{10,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
  /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{20,}/gi,
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:[^\s@/]+@/gi,
  /((?:api[_-]?key|secret|token|password|passwd|contrase(?:ñ|n)a|clave)["']?\s*[:=]\s*["']?)[^\s"',;]{6,}/gi
];

/** Tapa claves, tokens y contraseñas antes de que el texto salga del navegador. */
export function redactSecrets(text: string) {
  let count = 0;
  let out = text;
  for (const pattern of SECRET_PATTERNS) {
    out = out.replace(pattern, (match, prefix?: string) => {
      count++;
      if (typeof prefix === 'string' && match.startsWith(prefix) && prefix.length < match.length) return prefix + '[oculto]';
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(match)) return match.replace(/\/\/[^@]+@/, '//[oculto]@');
      return '[oculto]';
    });
  }
  return { text: out, count };
}

// Bloques que los asistentes agregan solos al mensaje de la persona (instrucciones, entorno, recordatorios).
const INJECTED_OPEN = /<([a-z][a-z0-9]*(?:[_-][a-z0-9]+)+)(?:\s[^<>]*)?>/gi;
const INJECTED_PREFIX = /^\s*(?:<[a-z_-]+>|# AGENTS\.md|Caveat: The messages below|\[Request interrupted|The following is the Codex agent history)/i;
const MAX_SCAN = 30000;

/** Quita bloques <algo_inyectado>…</algo_inyectado> en tiempo lineal y normaliza espacios. */
export function cleanMessage(input: string) {
  const text = input.length > MAX_SCAN ? input.slice(0, MAX_SCAN) : input;
  let out = ''; let from = 0;
  INJECTED_OPEN.lastIndex = 0;
  for (let m = INJECTED_OPEN.exec(text); m; m = INJECTED_OPEN.exec(text)) {
    if (m.index < from) continue;
    const close = text.indexOf('</' + m[1] + '>', m.index + m[0].length);
    if (close < 0) continue;
    out += text.slice(from, m.index) + ' ';
    from = close + m[1].length + 3;
    INJECTED_OPEN.lastIndex = from;
  }
  return (out + text.slice(from)).replace(/\s+/g, ' ').trim();
}

const clip = (text: string, max: number) => text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text;
const textOf = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join('\n');
  if (value && typeof value === 'object') {
    const v = value as { type?: string; text?: unknown; content?: unknown };
    if (v.type && !['text', 'input_text', 'output_text'].includes(v.type)) return '';
    if (typeof v.text === 'string') return v.text;
  }
  return '';
};
const toIso = (value: unknown) => {
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value < 1e12 ? value * 1000 : value).toISOString();
  if (typeof value === 'string' && value) { const d = new Date(value); if (!Number.isNaN(d.getTime())) return d.toISOString(); }
  return '';
};
const keepUser = (text: string) => {
  const cleaned = cleanMessage(text);
  return cleaned && !INJECTED_PREFIX.test(cleaned) ? cleaned : '';
};
const firstLine = (text: string) => clip(text.split(/(?<=[.?!])\s|\n/)[0] || text, 90);
const projectName = (path: string) => {
  const parts = path.replace(/[\\/]+$/, '').split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] || '';
};

function finish(s: RawSession): RawSession | null {
  const userMessages = s.userMessages.filter(Boolean);
  if (!userMessages.length) return null;
  return { ...s, userMessages, lastReply: cleanMessage(s.lastReply.slice(-4000)), title: s.title.trim() || firstLine(userMessages[0]), date: s.date || new Date(0).toISOString() };
}

/** ChatGPT · conversations.json (o conversations-000.json) del export oficial. */
export function parseChatGPT(data: unknown): RawSession[] {
  if (!Array.isArray(data)) return [];
  const out: RawSession[] = [];
  for (const conv of data as Record<string, unknown>[]) {
    const mapping = conv?.mapping as Record<string, { parent?: string | null; message?: { author?: { role?: string }; content?: { content_type?: string; parts?: unknown[] }; create_time?: number; metadata?: { is_visually_hidden_from_conversation?: boolean } } }> | undefined;
    if (!mapping || typeof mapping !== 'object') continue;
    // Rama activa: desde current_node hacia la raíz. Sin current_node, el último nodo con mensaje.
    let nodeId = typeof conv.current_node === 'string' ? conv.current_node : Object.keys(mapping).pop();
    const chain: NonNullable<(typeof mapping)[string]['message']>[] = [];
    const seen = new Set<string>();
    while (nodeId && mapping[nodeId] && !seen.has(nodeId)) {
      seen.add(nodeId);
      const message = mapping[nodeId].message;
      if (message) chain.push(message);
      nodeId = mapping[nodeId].parent || undefined;
    }
    chain.reverse();
    const userMessages: string[] = []; let lastReply = '';
    for (const m of chain) {
      if (m.metadata?.is_visually_hidden_from_conversation) continue;
      const type = m.content?.content_type;
      if (type && !['text', 'multimodal_text'].includes(type)) continue;
      const text = (m.content?.parts || []).filter(p => typeof p === 'string').join('\n');
      if (m.author?.role === 'user') userMessages.push(keepUser(text));
      else if (m.author?.role === 'assistant' && text.trim()) lastReply = text;
    }
    const session = finish({ source: 'chatgpt', originalId: String(conv.conversation_id || conv.id || conv.title || out.length), title: String(conv.title || ''), date: toIso(conv.update_time) || toIso(conv.create_time), project: '', userMessages, lastReply });
    if (session) out.push(session);
  }
  return out;
}

/** claude.ai · conversations.json del export oficial. */
export function parseClaudeAi(data: unknown): RawSession[] {
  if (!Array.isArray(data)) return [];
  const out: RawSession[] = [];
  for (const conv of data as Record<string, unknown>[]) {
    const messages = conv?.chat_messages;
    if (!Array.isArray(messages)) continue;
    const userMessages: string[] = []; let lastReply = '';
    for (const m of messages as { sender?: string; text?: string; content?: unknown }[]) {
      const text = m.text || textOf(m.content);
      if (m.sender === 'human') userMessages.push(keepUser(text));
      else if (m.sender === 'assistant' && text.trim()) lastReply = text;
    }
    const project = conv.project && typeof conv.project === 'object' ? String((conv.project as { name?: string }).name || '') : '';
    const session = finish({ source: 'claude', originalId: String(conv.uuid || conv.name || out.length), title: String(conv.name || ''), date: toIso(conv.updated_at) || toIso(conv.created_at), project, userMessages, lastReply });
    if (session) out.push(session);
  }
  return out;
}

function jsonLines(text: string) {
  const rows: Record<string, unknown>[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { const row = JSON.parse(line); if (row && typeof row === 'object') rows.push(row); } catch { /* línea cortada */ }
  }
  return rows;
}

/** Claude Code · ~/.claude/projects/<carpeta>/<sesión>.jsonl */
export function parseClaudeCode(text: string, fileName = ''): RawSession[] {
  const rows = jsonLines(text);
  if (!rows.some(r => (r.type === 'user' || r.type === 'assistant') && r.message && typeof r.sessionId === 'string')) return [];
  const userMessages: string[] = []; let lastReply = ''; let title = ''; let date = ''; let cwd = ''; let id = '';
  for (const r of rows) {
    if (r.type === 'custom-title' && typeof r.customTitle === 'string') title = r.customTitle;
    if (r.type === 'summary' && typeof r.summary === 'string' && !title) title = r.summary;
    if (r.type !== 'user' && r.type !== 'assistant') continue;
    if (r.isSidechain || r.isMeta) continue;
    id ||= String(r.sessionId || '');
    if (typeof r.cwd === 'string') cwd = r.cwd;
    date = toIso(r.timestamp) || date;
    const content = (r.message as { content?: unknown }).content;
    if (r.type === 'user') {
      if (Array.isArray(content) && content.some(c => (c as { type?: string }).type === 'tool_result')) continue;
      userMessages.push(keepUser(textOf(content)));
    } else {
      const reply = textOf(content);
      if (reply.trim()) lastReply = reply;
    }
  }
  const session = finish({ source: 'claude-code', originalId: id || fileName, title, date, project: projectName(cwd), userMessages, lastReply });
  return session ? [session] : [];
}

/** Codex · ~/.codex/sessions/AAAA/MM/DD/rollout-*.jsonl */
export function parseCodex(text: string, fileName = ''): RawSession[] {
  const rows = jsonLines(text);
  const meta = rows.find(r => r.type === 'session_meta')?.payload as { id?: string; session_id?: string; cwd?: string; timestamp?: string } | undefined;
  if (!meta) return [];
  const userMessages: string[] = []; let lastReply = ''; let date = toIso(meta.timestamp);
  for (const r of rows) {
    date = toIso(r.timestamp) || date;
    const p = r.payload as { type?: string; role?: string; content?: unknown } | undefined;
    if (r.type !== 'response_item' || p?.type !== 'message') continue;
    const value = textOf(p.content);
    if (p.role === 'user') userMessages.push(keepUser(value));
    else if (p.role === 'assistant' && value.trim()) lastReply = value;
  }
  const session = finish({ source: 'codex', originalId: String(meta.id || meta.session_id || fileName), title: '', date, project: projectName(meta.cwd || ''), userMessages, lastReply });
  return session ? [session] : [];
}

/** Archivo que genera el script local (martwin-contexto.mjs): ya trae solo pedidos de la persona. */
export function parseBundle(data: unknown): RawSession[] {
  const bundle = data as { format?: string; sessions?: unknown[] } | null;
  if (bundle?.format !== 'martwin-context' || !Array.isArray(bundle.sessions)) return [];
  return bundle.sessions.flatMap(item => {
    const s = item as Partial<RawSession> & { source?: string };
    if (!s || !contextSources.includes(s.source as ContextSource) || !Array.isArray(s.userMessages)) return [];
    const session = finish({
      source: s.source as ContextSource, originalId: String(s.originalId || ''), title: String(s.title || ''), date: toIso(s.date),
      project: String(s.project || ''), userMessages: s.userMessages.filter((m): m is string => typeof m === 'string').map(keepUser), lastReply: typeof s.lastReply === 'string' ? cleanMessage(s.lastReply) : ''
    });
    return session && session.originalId ? [session] : [];
  });
}

/** Cualquier otra cosa: texto pegado, un chat exportado a Markdown, notas. */
export function parsePlainText(text: string, name = 'Texto pegado', date = new Date().toISOString()): RawSession[] {
  const body = text.trim();
  if (!body) return [];
  const title = name.replace(/\.(md|txt|markdown)$/i, '');
  return [{ source: 'texto', originalId: title + ':' + hash(body), title: clip(title, LIMITS.title), date, project: '', userMessages: [body.replace(/\s+\n/g, '\n')], lastReply: '' }];
}

/** Detecta el formato por nombre y contenido. Devuelve [] si no reconoce nada. */
const GEMINI_PREFIX = /^(prompted|you asked|le preguntaste a gemini|preguntaste|instrucci[oó]n(es)?|se us[oó] la instrucci[oó]n|escribiste)\s*:?\s*/i;
const stripHtml = (html: string) => html.replace(/<(br|\/p|\/li|\/h\d)\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** Gemini · Google Takeout → Mi actividad → Apps de Gemini, en formato JSON. Sin ids de chat: se agrupa por día. */
export function parseGemini(data: unknown): RawSession[] {
  if (!Array.isArray(data)) return [];
  const days = new Map<string, { at: string; prompts: string[]; reply: string }>();
  for (const item of data as Record<string, unknown>[]) {
    if (!item || typeof item !== 'object') continue;
    const tag = [item.header, ...(Array.isArray(item.products) ? item.products : [])].join(' ');
    if (!/gemini|bard/i.test(tag) || typeof item.title !== 'string' || !GEMINI_PREFIX.test(item.title)) continue;
    const prompt = keepUser(item.title.replace(GEMINI_PREFIX, ''));
    const at = toIso(item.time);
    if (!prompt || !at) continue;
    const day = at.slice(0, 10);
    const entry = days.get(day) || { at, prompts: [], reply: '' };
    const html = Array.isArray(item.safeHtmlItem) ? (item.safeHtmlItem[0] as { html?: unknown } | undefined)?.html : undefined;
    // Takeout lista de más nuevo a más viejo: el primero que aparece por día es el último.
    if (!entry.prompts.length && typeof html === 'string') entry.reply = stripHtml(html);
    if (at > entry.at) entry.at = at;
    entry.prompts.unshift(prompt);
    days.set(day, entry);
  }
  return [...days].flatMap(([day, e]) => {
    const s = finish({ source: 'gemini', originalId: day, title: '', date: e.at, project: 'Gemini', userMessages: e.prompts, lastReply: e.reply });
    return s ? [s] : [];
  });
}

export function parseContextFile(name: string, text: string, modified?: number): RawSession[] {
  const lower = name.toLowerCase();
  if (lower.endsWith('.jsonl')) return parseClaudeCode(text, name).length ? parseClaudeCode(text, name) : parseCodex(text, name);
  if (lower.endsWith('.json')) {
    let data: unknown;
    try { data = JSON.parse(text); } catch { return []; }
    const bundle = parseBundle(data); if (bundle.length) return bundle;
    if (Array.isArray(data) && data.some(c => c && typeof c === 'object' && 'mapping' in c)) return parseChatGPT(data);
    if (Array.isArray(data) && data.some(c => c && typeof c === 'object' && 'chat_messages' in c)) return parseClaudeAi(data);
    if (Array.isArray(data) && data.some(c => c && typeof c === 'object' && 'header' in c && 'title' in c)) return parseGemini(data);
    return [];
  }
  if (/\.(md|txt|markdown)$/.test(lower)) return parsePlainText(text, name.split(/[\\/]/).pop() || name, modified ? new Date(modified).toISOString() : undefined);
  return [];
}

export function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

/**
 * Arma lo que se guarda: pedidos recortados (los primeros muestran el objetivo, los últimos el estado)
 * y un cierre breve del asistente. Tapa claves en todo el texto.
 */
export function toExtract(s: RawSession) {
  const messages = s.userMessages.map(m => clip(m, LIMITS.message));
  const reply = s.lastReply ? 'Último cierre del asistente: ' + clip(s.lastReply, LIMITS.reply) : '';
  const budget = LIMITS.excerpt - reply.length - 4;
  const head = messages.slice(0, 3); const tail: string[] = [];
  let used = head.reduce((n, m) => n + m.length + 3, 0);
  for (let i = messages.length - 1; i >= head.length; i--) {
    if (used + messages[i].length + 3 > budget) break;
    tail.unshift(messages[i]); used += messages[i].length + 3;
  }
  const skipped = messages.length - head.length - tail.length;
  const lines = [...head.map(m => '• ' + m), ...(skipped > 0 ? [`(… ${skipped} pedidos intermedios)`] : []), ...tail.map(m => '• ' + m)];
  const redacted = redactSecrets(clip([lines.join('\n'), reply].filter(Boolean).join('\n'), LIMITS.excerpt));
  const title = redactSecrets(clip(s.title, LIMITS.title));
  const extract: ContextExtract = {
    id: clip(s.source + ':' + s.originalId, 160), source: s.source, title: title.text || 'Sin título', date: s.date,
    project: clip(s.project, LIMITS.project), messages: s.userMessages.length, excerpt: redacted.text
  };
  return { extract, redactions: redacted.count + title.count };
}

/** Bloque de contexto para el chat: lo más reciente primero, hasta `max` caracteres. */
export function contextPrompt(items: ContextExtract[], max = 8000) {
  const sorted = [...items].sort((a, b) => b.date.localeCompare(a.date));
  const parts: string[] = []; let used = 0;
  for (const item of sorted) {
    const head = `[${sourceLabel[item.source]} · ${item.date.slice(0, 10)}${item.project ? ' · ' + item.project : ''}] ${item.title}`;
    const block = head + '\n' + item.excerpt;
    if (used + block.length + 2 > max) {
      if (used + head.length + 2 <= max) { parts.push(head); used += head.length + 2; continue; }
      break;
    }
    parts.push(block); used += block.length + 2;
  }
  return parts.join('\n\n');
}
