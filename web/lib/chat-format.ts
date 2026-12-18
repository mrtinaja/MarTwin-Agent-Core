// Markdown mínimo para las respuestas del asistente. Devuelve bloques y fragmentos
// planos: el componente los dibuja con React, sin HTML crudo.

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'b'; v: string }
  | { t: 'i'; v: string }
  | { t: 'code'; v: string }
  | { t: 'link'; v: string; href: string };

export type Block =
  | { t: 'p'; lines: Inline[][] }
  | { t: 'h'; v: Inline[] }
  | { t: 'ul'; items: Inline[][] }
  | { t: 'ol'; items: Inline[][]; start: number }
  | { t: 'pre'; v: string }
  | { t: 'hr' };

const INLINE = /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|(?<![\w*])\*(?=\S)[^*\n]*\S\*(?![\w*])|(?<!\w)_[^_\n]+_(?!\w))/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    const s = m[0];
    if (m.index! > last) out.push({ t: 'text', v: text.slice(last, m.index) });
    if (s.startsWith('**') || s.startsWith('__')) out.push({ t: 'b', v: s.slice(2, -2) });
    else if (s.startsWith('`')) out.push({ t: 'code', v: s.slice(1, -1) });
    else if (s.startsWith('[')) {
      const cut = s.indexOf('](');
      out.push({ t: 'link', v: s.slice(1, cut), href: s.slice(cut + 2, -1) });
    } else out.push({ t: 'i', v: s.slice(1, -1) });
    last = m.index! + s.length;
  }
  if (last < text.length) out.push({ t: 'text', v: text.slice(last) });
  return out;
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBER = /^\s*(\d+)[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;

export function parseChat(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let para: Inline[][] = [];
  const flush = () => { if (para.length) blocks.push({ t: 'p', lines: para }); para = []; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      flush();
      const body: string[] = [];
      while (++i < lines.length && !/^\s*```/.test(lines[i])) body.push(lines[i]);
      blocks.push({ t: 'pre', v: body.join('\n') });
      continue;
    }
    if (!line.trim()) { flush(); continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); blocks.push({ t: 'hr' }); continue; }
    let m = HEADING.exec(line);
    if (m) { flush(); blocks.push({ t: 'h', v: parseInline(m[1].replace(/\s*#+\s*$/, '')) }); continue; }
    m = BULLET.exec(line);
    if (m) {
      flush();
      const prev = blocks[blocks.length - 1];
      if (prev?.t === 'ul') prev.items.push(parseInline(m[1]));
      else blocks.push({ t: 'ul', items: [parseInline(m[1])] });
      continue;
    }
    m = NUMBER.exec(line);
    if (m) {
      flush();
      const prev = blocks[blocks.length - 1];
      if (prev?.t === 'ol') prev.items.push(parseInline(m[2]));
      else blocks.push({ t: 'ol', items: [parseInline(m[2])], start: Number(m[1]) || 1 });
      continue;
    }
    para.push(parseInline(line.trim()));
  }
  flush();
  return blocks;
}
