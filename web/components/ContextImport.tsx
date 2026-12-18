'use client';
import { useMemo, useState } from 'react';
import { LIMITS, parseContextFile, parsePlainText, sourceLabel, toExtract, type ContextExtract, type ContextSource } from '../lib/context-import';
import { listZip, readZipText } from '../lib/zip';

type Pending = { extract: ContextExtract; redactions: number; selected: boolean };
type Props = {
  privateMode: boolean;
  items: ContextExtract[];
  onItems: (items: ContextExtract[]) => void;
  notify: (message: string) => void;
  request: <T>(url: string, init?: RequestInit) => Promise<T>;
};

const ZIP_ENTRY = /(^|\/)(conversations(-\d+)?|martwin-contexto)\.json$|(gemini|bard)[^/]*\/(my ?activity|mi ?actividad)[^/]*\.json$/i;
const MAX_FILE = 300 * 1024 * 1024;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const fmtDate = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) || d.getTime() <= 0 ? 'sin fecha' : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }); };

const guides: { source: ContextSource | 'cursor-script'; title: string; steps: string }[] = [
  { source: 'chatgpt', title: 'ChatGPT', steps: 'En chatgpt.com: Configuración → Controles de datos → Exportar datos. Te llega un correo con un .zip: subilo acá tal cual. Solo se lee conversations.json; imágenes y archivos se ignoran.' },
  { source: 'claude', title: 'Claude', steps: 'En claude.ai o la app de escritorio: Configuración → Privacidad → Exportar datos. Te llega un correo con un .zip: subilo acá tal cual.' },
  { source: 'claude-code', title: 'Claude Code', steps: 'Tocá «Elegir carpeta» y abrí .claude\\projects dentro de tu carpeta de usuario (en Windows podés pegar %USERPROFILE%\\.claude\\projects en la barra del diálogo; en Mac o Linux, ~/.claude/projects).' },
  { source: 'codex', title: 'Codex', steps: 'Tocá «Elegir carpeta» y abrí .codex\\sessions dentro de tu carpeta de usuario (%USERPROFILE%\\.codex\\sessions o ~/.codex/sessions).' },
  { source: 'gemini', title: 'Gemini', steps: 'En takeout.google.com: «Anular selección», marcá solo «Mi actividad», en «Varios formatos» elegí JSON y en «Todos los datos de actividad incluidos» dejá solo «Apps de Gemini». Te llega un correo con un .zip: subilo acá tal cual. Takeout guarda tus preguntas y respuestas pero no separa los chats: se arma una sesión por día.' },
  { source: 'cursor-script', title: 'Cursor', steps: 'Cursor guarda los chats en una base interna que la web no puede abrir. Descargá el script, corré «node martwin-contexto.mjs» en una terminal y subí el martwin-contexto.json que genera. El script no envía nada: solo escribe ese archivo, y también junta Claude Code y Codex.' },
  { source: 'texto', title: 'Cualquier otro', steps: 'Copiá el chat de otro asistente (Gemini, Copilot, Perplexity…) o tus notas y pegalo abajo, o subí un .md o .txt.' }
];

export default function ContextImport({ privateMode, items, onItems, notify, request }: Props) {
  const [pending, setPending] = useState<Pending[]>([]);
  const [days, setDays] = useState(90);
  const [scanning, setScanning] = useState('');
  const [saving, setSaving] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [filter, setFilter] = useState<ContextSource | 'todas'>('todas');

  const known = useMemo(() => new Set(items.map(i => i.id)), [items]);
  const room = LIMITS.sessions - items.length;
  const selected = pending.filter(p => p.selected);
  const newSelected = selected.filter(p => !known.has(p.extract.id)).length;
  const bySource = useMemo(() => items.reduce((acc, i) => ({ ...acc, [i.source]: (acc[i.source] || 0) + 1 }), {} as Record<string, number>), [items]);
  const visible = filter === 'todas' ? items : items.filter(i => i.source === filter);

  function addPending(found: Pending[]) {
    setPending(current => {
      const map = new Map(current.map(p => [p.extract.id, p]));
      for (const p of found) { const prev = map.get(p.extract.id); if (!prev || prev.extract.date < p.extract.date) map.set(p.extract.id, p); }
      const list = Array.from(map.values()).sort((a, b) => b.extract.date.localeCompare(a.extract.date));
      // Preselección: lo del período elegido, sin pasar el lugar libre (lo ya importado se actualiza y no ocupa lugar).
      const since = days ? Date.now() - days * 86400_000 : 0; let free = room;
      return list.map(p => {
        const fits = known.has(p.extract.id) || free > 0;
        const recent = new Date(p.extract.date).getTime() >= since;
        const pick = recent && fits; if (pick && !known.has(p.extract.id)) free--;
        return { ...p, selected: pick };
      });
    });
  }

  async function readFiles(list: FileList | null) {
    const files = Array.from(list || []).filter(f => !/[\\/]subagents[\\/]/.test(f.webkitRelativePath || ''));
    if (!files.length) return;
    const since = days ? Date.now() - days * 86400_000 : 0;
    const found: Pending[] = []; let skipped = 0, unknown = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const name = file.webkitRelativePath || file.name;
        setScanning(`Leyendo ${i + 1} de ${files.length}: ${file.name}`);
        if (file.name.toLowerCase().endsWith('.jsonl') && file.lastModified < since) { skipped++; continue; }
        if (file.size > MAX_FILE) { skipped++; continue; }
        let sessions = [] as ReturnType<typeof parseContextFile>;
        if (file.name.toLowerCase().endsWith('.zip')) {
          const entries = (await listZip(file)).filter(e => ZIP_ENTRY.test(e.name));
          for (const entry of entries) sessions = sessions.concat(parseContextFile(entry.name, await readZipText(file, entry)));
        } else if (/\.(jsonl?|md|markdown|txt)$/i.test(file.name)) {
          sessions = parseContextFile(name, await file.text(), file.lastModified);
        }
        if (!sessions.length) { unknown++; continue; }
        for (const s of sessions) { const { extract, redactions } = toExtract(s); found.push({ extract, redactions, selected: false }); }
        await new Promise(r => setTimeout(r, 0));
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : 'No se pudo leer el archivo.');
    } finally { setScanning(''); }
    addPending(found);
    const parts = [plural(found.length, 'sesión encontrada', 'sesiones encontradas')];
    if (skipped) parts.push(`${skipped} archivos fuera del período o muy grandes`);
    if (unknown && !found.length) parts.push('no reconocí el formato: probá con el .zip del export, la carpeta de sesiones o un .md/.txt');
    notify(parts.join(' · ') + '.');
  }

  function addPaste() {
    const sessions = parsePlainText(pasteText, pasteTitle.trim() || 'Texto pegado');
    if (!sessions.length) return;
    addPending(sessions.map(s => ({ ...toExtract(s), selected: true })));
    setPasteText(''); setPasteTitle('');
  }

  async function importSelected() {
    const chosen = selected.map(p => p.extract);
    if (!chosen.length) return;
    if (newSelected > room) { notify(`Quedan ${room} lugares de ${LIMITS.sessions}. Destildá algunas o borrá importadas.`); return; }
    if (!privateMode) {
      const map = new Map(items.map(i => [i.id, i])); chosen.forEach(c => map.set(c.id, c));
      onItems(Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date)));
      setPending([]); notify('En la demo el contexto queda solo en esta pestaña y se pierde al recargar.'); return;
    }
    setSaving(true);
    try {
      for (let i = 0; i < chosen.length; i += 40) {
        setScanning(`Guardando ${Math.min(i + 40, chosen.length)} de ${chosen.length}…`);
        await request('/api/context', { method: 'POST', body: JSON.stringify({ items: chosen.slice(i, i + 40) }) });
      }
      const data = await request<{ items: ContextExtract[] }>('/api/context');
      onItems(data.items); setPending([]); notify(`${plural(chosen.length, 'sesión importada y cifrada', 'sesiones importadas y cifradas')}.`);
    } catch (e) { notify(e instanceof Error ? e.message : 'No se pudo guardar.'); }
    finally { setSaving(false); setScanning(''); }
  }

  async function remove(ids?: string[]) {
    if (!ids && !confirm('¿Borrar todo el contexto importado? No se puede deshacer.')) return;
    if (!privateMode) { onItems(ids ? items.filter(i => !ids.includes(i.id)) : []); return; }
    setSaving(true);
    try {
      await request('/api/context', { method: 'DELETE', body: JSON.stringify(ids ? { ids } : { all: true }) });
      onItems(ids ? items.filter(i => !ids.includes(i.id)) : []);
      notify(ids ? 'Sesión borrada.' : 'Borramos todo el contexto importado.');
    } catch (e) { notify(e instanceof Error ? e.message : 'No se pudo borrar.'); }
    finally { setSaving(false); }
  }

  const togglePending = (id: string, value: boolean) => setPending(list => list.map(p => p.extract.id === id ? { ...p, selected: value } : p));
  const redactions = pending.reduce((n, p) => n + p.redactions, 0);

  return <div className="context-page">
    <section className="card set-card context-import">
      <h2>Traer sesiones</h2>
      <p>Subí el export de ChatGPT, Claude o Gemini, elegí la carpeta de sesiones de Claude Code o Codex, o pegá cualquier chat. Todo se lee en este navegador.</p>
      <div className="row-flex">
        <label className="btn primary file-label">Subir archivos<input type="file" multiple accept=".zip,.json,.jsonl,.md,.markdown,.txt" disabled={Boolean(scanning) || saving} onChange={e => { void readFiles(e.target.files); e.target.value = ''; }} /></label>
        <label className="btn file-label folder-pick">Elegir carpeta<input type="file" multiple disabled={Boolean(scanning) || saving} {...{ webkitdirectory: '' }} onChange={e => { void readFiles(e.target.files); e.target.value = ''; }} /></label>
        <label className="field context-days"><span>Período</span><select value={days} onChange={e => setDays(Number(e.target.value))}><option value={30}>Últimos 30 días</option><option value={90}>Últimos 90 días</option><option value={365}>Último año</option><option value={0}>Todo</option></select></label>
      </div>
      {scanning && <p className="muted context-progress" role="status"><span className="live-dot" />{scanning}</p>}
      <details className="context-paste">
        <summary>Pegar texto de otro asistente</summary>
        <label className="field"><span>Título</span><input value={pasteTitle} maxLength={120} onChange={e => setPasteTitle(e.target.value)} placeholder="Chat con Gemini sobre la mudanza" /></label>
        <label className="field"><span>Texto</span><textarea rows={5} value={pasteText} maxLength={60000} onChange={e => setPasteText(e.target.value)} placeholder="Pegá acá la conversación o tus notas" /></label>
        <button className="btn sm" disabled={!pasteText.trim()} onClick={addPaste}>Agregar a la vista previa</button>
      </details>
      <p className="hint context-privacy">🔒 Solo se envía lo que ves en «Qué se guarda»: tus pedidos recortados y un cierre breve. Las respuestas largas, el código y los adjuntos no salen de tu equipo. Las claves y contraseñas se tapan antes de enviar y todo se guarda cifrado.</p>
    </section>

    {pending.length > 0 && <section className="card context-preview">
      <div className="card-head"><h2>Vista previa</h2><span className="muted push">{pending.length} encontradas · {selected.length} elegidas{redactions ? ` · ${plural(redactions, 'clave tapada', 'claves tapadas')}` : ''}</span></div>
      <div className="context-preview-actions row-flex">
        <button className="link" onClick={() => setPending(list => list.map(p => ({ ...p, selected: true })))}>Elegir todas</button>
        <button className="link" onClick={() => setPending(list => list.map(p => ({ ...p, selected: false })))}>Ninguna</button>
        <button className="link" onClick={() => setPending([])}>Descartar</button>
        <button className="btn primary sm push" disabled={!selected.length || saving} onClick={() => void importSelected()}>{saving ? 'Guardando…' : `Importar ${selected.length}`}</button>
      </div>
      <ul className="context-list-rows">
        {pending.map(p => <li key={p.extract.id}>
          <label className="context-row"><input type="checkbox" checked={p.selected} onChange={e => togglePending(p.extract.id, e.target.checked)} />
            <span className="context-row-text"><b>{p.extract.title}</b><small>{[sourceLabel[p.extract.source], fmtDate(p.extract.date), p.extract.project, plural(p.extract.messages, 'pedido', 'pedidos'), known.has(p.extract.id) ? 'ya importada · se actualiza' : ''].filter(Boolean).join(' · ')}</small></span>
          </label>
          <details className="context-excerpt"><summary>Qué se guarda</summary><pre>{p.extract.excerpt}</pre></details>
        </li>)}
      </ul>
    </section>}

    <div className="context-grid">
      <section className="card context-saved">
        <div className="card-head"><h2>Importadas</h2><span className="muted push">{items.length} de {LIMITS.sessions}</span></div>
        {items.length ? <>
          <div className="context-filters row-flex">
            <button className={`chip ${filter === 'todas' ? 'on' : ''}`} onClick={() => setFilter('todas')}>Todas</button>
            {Object.entries(bySource).map(([source, count]) => <button key={source} className={`chip ${filter === source ? 'on' : ''}`} onClick={() => setFilter(source as ContextSource)}>{sourceLabel[source as ContextSource]} · {count}</button>)}
          </div>
          <ul className="context-list-rows">
            {visible.map(i => <li key={i.id}>
              <div className="context-row"><span className="context-row-text"><b>{i.title}</b><small>{[sourceLabel[i.source], fmtDate(i.date), i.project].filter(Boolean).join(' · ')}</small></span>
                <button className="icon-btn" aria-label={`Borrar ${i.title}`} title="Borrar" disabled={saving} onClick={() => void remove([i.id])}>×</button></div>
              <details className="context-excerpt"><summary>Qué se guardó</summary><pre>{i.excerpt}</pre></details>
            </li>)}
          </ul>
          <div className="row-flex context-danger"><span className="hint">{privateMode ? 'Guardado cifrado en tu espacio. El asistente lo usa solo si lo activás en el chat.' : 'Demo: queda solo en esta pestaña.'}</span><button className="btn sm danger-btn push" disabled={saving} onClick={() => void remove()}>Borrar todo</button></div>
        </> : <div className="empty-mini"><p>Todavía no importaste sesiones. Cuando lo hagas, el asistente va a poder responder sabiendo en qué estás trabajando.</p></div>}
      </section>

      <section className="card context-guides">
        <div className="card-head"><h2>Cómo traer cada una</h2></div>
        {guides.map(g => <details key={g.title} className="context-guide">
          <summary>{g.title}</summary>
          <p>{g.steps}</p>
          {g.source === 'cursor-script' && <a className="btn sm" href="/martwin-contexto.mjs" download>Descargar script ↓</a>}
        </details>)}
        <p className="hint pad-hint">ChatGPT, Claude, Gemini y Cursor no ofrecen una API para que otra app lea tus chats: por eso se usa el export oficial o el script local.</p>
      </section>
    </div>
  </div>;
}
