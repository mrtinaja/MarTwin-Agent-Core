'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SessionProvider, signIn, signOut, useSession } from 'next-auth/react';
import { useAppearance } from './Appearance';
import Logo from './Logo';
import OrbitaDashboard from './OrbitaDashboard';
import ConnectionGuide from './ConnectionGuide';
import ContextImport from './ContextImport';
import ChatText from './ChatText';
import { contextPrompt, type ContextExtract } from '../lib/context-import';
import { demoReply, sections, seed, workspaceSchema, type Workspace } from '../lib/domain';
import { GOOGLE_SCOPES } from '../lib/scopes';
import { FREE_MODEL, isOpenRouterModel, openRouterLabel, openRouterModels } from '../lib/openrouter-models';

type View = 'inicio' | 'agenda' | 'bandeja' | 'archivos' | 'contexto' | 'equipo' | 'ajustes';
type Connection = { provider: string; model: string };
type DriveItem = { id: string; title: string; mime: string; modified: string; link: string; owner: string };
type EventItem = { id: string; title: string; start: string; end: string; allDay: boolean; location: string; join: string; description: string; attendees: { email: string; name: string }[] };
type MailItem = { id: string; threadId: string; from: string; fromName: string; subject: string; snippet: string; date: string; unread: boolean };

const cloneSeed = () => structuredClone(seed);
const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const fmtTime = (iso: string) => iso ? new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
const fmtClock = (time: number) => new Date(time).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
const fmtDuration = (ms: number) => {
  const minutes = Math.round(ms / 60000);
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
};
const fmtDayShort = (date: Date) => date.toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '');
const fmtDayLong = (date: Date) => date.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtRelative = (iso: string) => {
  if (!iso) return '';
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return '';
  const diff = Date.now() - d.getTime();
  if (diff < 0) return fmtTime(iso);
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return mins <= 1 ? 'ahora' : `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
};
const fileExt = (item: DriveItem) => {
  if (item.mime.includes('spreadsheet')) return 'XLS';
  if (item.mime.includes('document')) return 'DOC';
  if (item.mime.includes('presentation')) return 'PPT';
  if (item.mime.startsWith('image/')) return 'IMG';
  if (item.mime.includes('pdf')) return 'PDF';
  const dot = item.title.lastIndexOf('.');
  return dot > 0 ? item.title.slice(dot + 1, dot + 5).toUpperCase() : 'FILE';
};
const extClass = (ext: string) => ext === 'DOC' ? 'doc' : ext === 'XLS' ? 'xls' : ext === 'IMG' || ext === 'PPT' ? 'img' : '';
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() || '').join('') || '··';

function demoEvents(): EventItem[] {
  const at = (h: number, m = 0, dur = 45) => {
    const start = new Date(); start.setHours(h, m, 0, 0);
    const end = new Date(start); end.setMinutes(end.getMinutes() + dur);
    return { start: start.toISOString(), end: end.toISOString() };
  };
  return [
    { id: 'demo-1', title: 'Repaso del día', ...at(9, 0, 15), allDay: false, location: '', join: '', description: '', attendees: [] },
    { id: 'demo-2', title: 'Revisión de identidad visual', ...at(10, 30), allDay: false, location: 'Sala 2', join: 'https://meet.google.com/', description: '', attendees: [{ email: 'laura@ejemplo.com', name: 'Laura Méndez' }, { email: 'julian@ejemplo.com', name: 'Julián Rossi' }] },
    { id: 'demo-3', title: 'Llamada con proveedor', ...at(14, 0, 30), allDay: false, location: '', join: '', description: '', attendees: [{ email: 'estudio@ejemplo.com', name: 'Estudio Norte' }] },
    { id: 'demo-4', title: 'Cierre semanal', ...at(16, 30, 30), allDay: false, location: '', join: 'https://meet.google.com/', description: '', attendees: [{ email: 'julian@ejemplo.com', name: 'Julián Rossi' }] }
  ];
}
function demoMail(): MailItem[] {
  const now = Date.now();
  return [
    { id: 'd1', threadId: 'd1', from: 'laura@ejemplo.com', fromName: 'Laura Méndez', subject: 'Propuesta de identidad v3 lista para revisar', snippet: 'Te dejo la versión 3 con los ajustes de la reunión anterior. Si te parece bien, la presento a las 10:30.', date: new Date(now - 3600_000 * 2).toISOString(), unread: true },
    { id: 'd2', threadId: 'd2', from: 'estudio@ejemplo.com', fromName: 'Estudio Norte', subject: 'Factura 0042 adjunta', snippet: 'Adjuntamos la factura del mes. Vence el viernes 18.', date: new Date(now - 3600_000 * 3).toISOString(), unread: true },
    { id: 'd3', threadId: 'd3', from: 'julian@ejemplo.com', fromName: 'Julián Rossi', subject: 'Campaña de verano: falta tu aprobación', snippet: 'El brief está listo. Necesitamos tu OK para arrancar con producción.', date: new Date(now - 86400_000).toISOString(), unread: true },
    { id: 'd4', threadId: 'd4', from: 'soporte@ejemplo.com', fromName: 'Soporte', subject: 'Tu consulta fue resuelta', snippet: 'Podés cerrar el ticket cuando quieras.', date: new Date(now - 90000_000).toISOString(), unread: false }
  ];
}
function demoDrive(): DriveItem[] {
  const now = Date.now();
  return [
    { id: 'f1', title: 'Propuesta identidad · v3', mime: 'application/pdf', modified: new Date(now - 3600_000).toISOString(), link: '#', owner: 'vos' },
    { id: 'f2', title: 'Brief campaña de verano', mime: 'application/vnd.google-apps.document', modified: new Date(now - 86400_000).toISOString(), link: '#', owner: 'Laura' },
    { id: 'f3', title: 'Presupuesto 2026', mime: 'application/vnd.google-apps.spreadsheet', modified: new Date(now - 3 * 86400_000).toISOString(), link: '#', owner: 'Estudio Norte' },
    { id: 'f4', title: 'Moodboard', mime: 'image/png', modified: new Date(now - 4 * 86400_000).toISOString(), link: '#', owner: 'vos' }
  ];
}

function freeGap(events: EventItem[]) {
  if (!events.length) return null;
  const dayStart = new Date(); dayStart.setHours(9, 0, 0, 0);
  const dayEnd = new Date(); dayEnd.setHours(18, 0, 0, 0);
  let cursor = Math.max(dayStart.getTime(), Date.now());
  for (const event of events) {
    const start = Math.max(new Date(event.start).getTime(), dayStart.getTime());
    if (start - cursor >= 45 * 60000) return { from: cursor, to: start };
    cursor = Math.max(cursor, new Date(event.end).getTime());
  }
  if (dayEnd.getTime() - cursor >= 45 * 60000) return { from: cursor, to: dayEnd.getTime() };
  return null;
}

async function request<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init, headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((data as { error?: string }).error || 'No se pudo completar la acción.');
  return data as T;
}
function download(name: string, content: string, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function WorkspaceApp(props: { authConfigured: boolean }) {
  return <SessionProvider><AccountGate {...props} /></SessionProvider>;
}

function AccountGate({authConfigured}:{authConfigured:boolean}) {
  const {data,status}=useSession();
  const [demo,showDemo]=useState(false);
  if(status==='authenticated') return <App key={data.user?.email} authConfigured={authConfigured}/>;
  if(demo) return <App key="demo" authConfigured={authConfigured}/>;
  return <main className="app dark welcome"><section>
    <Logo/>
    <h1>Tu día en MarTwin</h1>
    {status==='loading' ? <p>Comprobando tu cuenta…</p> : <>
    <p>Elegí la cuenta de Google que querés usar para ver tu correo, calendario y archivos.</p>
    <button className="btn primary" disabled={!authConfigured} onClick={()=>signIn('google',{callbackUrl:'/'})}>{authConfigured?'Ingresar con Google':'Google no disponible'}</button>
    <button className="link" onClick={()=>showDemo(true)}>Explorar la demo con datos ficticios</button></>}
  </section></main>
}
function App({ authConfigured }: { authConfigured: boolean }) {
  const { data: session, status } = useSession();
  const privateMode = status === 'authenticated';
  const authPending = authConfigured && status === 'loading';

  const [view, setView] = useState<View>('inicio');
  const [expandedNav, setExpandedNav] = useState<View | 'nuevo' | null>(null);
  const [dark, setDark] = useState(true);
  const [connectionGuide, setConnectionGuide] = useState(false);
  const warnedViews = useRef(new Set<string>());
  const appearance = useAppearance(session?.user?.email || "demo", dark);
  const [motion, setMotion] = useState(true);
  const [workspace, setWorkspace] = useState<Workspace>({documents:[], tasks:[]});
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const [drive, setDrive] = useState<DriveItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [mail, setMail] = useState<MailItem[]>([]);
  const [googleStatus, setGoogleStatus] = useState<{ drive: boolean | null; calendar: boolean | null; gmail: boolean | null }>({ drive: null, calendar: null, gmail: null });
  const [googleError, setGoogleError] = useState('');

  const [connections, setConnections] = useState<Connection[]>([]);
  const [provider, setProvider] = useState<'openai' | 'gemini' | 'anthropic'>('gemini');
  const [activeProvider, setActiveProvider] = useState('openrouter');
  const [routerModel, setRouterModel] = useState<string>(FREE_MODEL);
  useEffect(() => { const saved = localStorage.getItem('martwin-router-model'); if (isOpenRouterModel(saved)) setRouterModel(saved); }, []);
  const [secret, setSecret] = useState('');
  const [model, setModel] = useState('');
  const [modelList, setModelList] = useState<{ id: string; label: string }[]>([]);
  const [consent, setConsent] = useState(false);

  const [documentId, setDocumentId] = useState(seed.documents[0].id);
  const [docFilter, setDocFilter] = useState('Todos');
  const [docSearch, setDocSearch] = useState('');
  const [fileTab, setFileTab] = useState<'drive' | 'docs'>('drive');

  const [assistant, setAssistant] = useState(false);
  const [messages, setMessages] = useState<{ role: string; text: string }[]>([]);
  const [question, setQuestion] = useState('');
  const [contextIds, setContextIds] = useState<string[]>([]);
  const [showContext, setShowContext] = useState(false);
  const [contextItems, setContextItems] = useState<ContextExtract[]>([]);
  const [useWork, setUseWork] = useState(false);

  const [selectedMail, setSelectedMail] = useState<string>('');
  const [bandejaFilter, setBandejaFilter] = useState<'todo' | 'sinLeer'>('todo');
  const [compose, setCompose] = useState<{ to: string; subject: string; text: string } | null>(null);
  const [eventForm, setEventForm] = useState<{ title: string; date: string; time: string; duration: string; attendees: string } | null>(null);
  const [day, setDay] = useState(dayKey(new Date()));
  const chatEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDark(localStorage.getItem('martwin-theme') !== 'light');
    setMotion(localStorage.getItem('martwin-motion') !== 'off');
    const result = new URLSearchParams(window.location.search).get('openrouter');
    if (result) {
      setNotice(result === 'connected' ? 'OpenRouter conectado. Usaremos únicamente modelos gratuitos.' : 'No se completó la autorización de OpenRouter. Podés volver a intentarlo.');
      if (result === 'connected') { setActiveProvider('openrouter'); setConsent(false); }
      window.history.replaceState(null, '', window.location.pathname + '#ajustes');
    }
  }, []);

  useEffect(() => {
    const views: View[] = ['inicio', 'agenda', 'bandeja', 'archivos', 'contexto', 'equipo', 'ajustes'];
    const read = () => {
      const hash = window.location.hash.slice(1) as View;
      if (views.includes(hash)) setView(hash);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  useEffect(() => {
    setExpandedNav(null);
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (window.location.hash.slice(1) !== view) window.history.replaceState(null, '', '#' + view);
  }, [view]);

  useEffect(() => {
    if (!expandedNav) return;
    const close = () => setExpandedNav(null);
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    const timer = window.setTimeout(close, 1800);
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', close);
    window.addEventListener('scroll', close, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [expandedNav]);

  useEffect(() => {
    if (authPending) return;
    let cancelled = false;
    setReady(false); setDirty(false); setConnections([]); setActiveProvider('openrouter'); setConsent(false); setAssistant(false); setMessages([]); setContextIds([]); setContextItems([]); setUseWork(false);
    setDrive([]); setEvents([]); setMail([]); setGoogleError(''); setGoogleStatus({ drive: null, calendar: null, gmail: null });
    if (privateMode) {
      Promise.all([request<{ workspace: Workspace; revision: number }>('/api/workspace'), request<Connection[]>('/api/connections')])
        .then(([data, saved]) => {
          if (cancelled) return;
          setWorkspace(data.workspace); setRevision(data.revision); setConnections(saved); setReady(true);
          const ai = saved.find(c => c.provider === 'gemini') || saved.find(c => c.provider === 'openai') || saved.find(c => c.provider === 'anthropic');
          if (ai) setProvider(ai.provider as 'openai' | 'gemini' | 'anthropic');
          loadGoogle(saved.some(c => c.provider === 'google'));
          request<{ items: ContextExtract[] }>('/api/context')
            .then(context => { if (!cancelled) { setContextItems(context.items); setUseWork(context.items.length > 0); } })
            .catch(() => { /* el contexto es opcional: si falla, el resto del espacio sigue */ });
        })
        .catch(e => { if (!cancelled) { setNotice(e instanceof Error ? e.message : 'No pudimos cargar tu espacio.'); setReady(true); } });
    } else {
      try {
        const stored = JSON.parse(localStorage.getItem('martwin-demo-v1') || 'null');
        const parsed = workspaceSchema.safeParse(stored);
        setWorkspace(parsed.success ? parsed.data : cloneSeed());
      } catch { setWorkspace(cloneSeed()); }
      setDrive(demoDrive()); setEvents(demoEvents()); setMail(demoMail());
      setGoogleStatus({ drive: true, calendar: true, gmail: true });
      setReady(true);
    }
    return () => { cancelled = true; };
  }, [status, privateMode, authPending]);

  useEffect(() => {
    if (ready && !privateMode) {
      try { localStorage.setItem('martwin-demo-v1', JSON.stringify(workspace)); } catch { /* demo local */ }
    }
  }, [workspace, ready, privateMode]);

  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: motion && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto', block: 'nearest' }); }, [messages, assistant, motion]);

  async function loadGoogle(hasConnection = true) {
    if (!hasConnection) { setGoogleStatus({ drive: false, calendar: false, gmail: false }); return; }
    let calendarWarning = '';
    const load = async <T,>(type: string, days?: number) => {
      const data = await request<{ items: T[]; warning?: string }>(`/api/google?type=${type}${days ? `&days=${days}` : ''}`);
      if (type === 'calendar') calendarWarning = data.warning || '';
      return data.items;
    };
    const [d, c, g] = await Promise.allSettled([load<DriveItem>('drive'), load<EventItem>('calendar', 60), load<MailItem>('gmail')]);
    setDrive(d.status === 'fulfilled' ? d.value : []);
    setEvents(c.status === 'fulfilled' ? c.value : []);
    setMail(g.status === 'fulfilled' ? g.value : []);
    setGoogleStatus({ drive: d.status === 'fulfilled', calendar: c.status === 'fulfilled', gmail: g.status === 'fulfilled' });
    const errors = [d,c,g].flatMap((r,i)=>r.status==='rejected' ? [['Drive','Calendar','Gmail'][i]+' · '+r.reason.message] : []);
    if (calendarWarning) errors.push(calendarWarning);
    setGoogleError(errors.join(' · '));
  }

  const change = (next: Workspace) => { setWorkspace(next); setDirty(true); };
  async function run(action: () => Promise<void>) {
    setBusy(true); setNotice('');
    try { await action(); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'No se pudo completar la acción.'); }
    finally { setBusy(false); }
  }
  async function save() {
    const data = await request<{ revision: number }>('/api/workspace', { method: 'PUT', body: JSON.stringify({ workspace, revision }) });
    setRevision(data.revision); setDirty(false); setNotice('Cambios guardados.');
  }
  async function saveWorkspace(next: Workspace) {
    setWorkspace(next);
    const data = await request<{ revision: number }>('/api/workspace', { method: 'PUT', body: JSON.stringify({ workspace: next, revision }) });
    setRevision(data.revision); setDirty(false);
  }

  const current = workspace.documents.find(d => d.id === documentId) || workspace.documents[0];
  const today = dayKey(new Date());
  const eventsOn = (key: string) => events.filter(e => e.start && (e.allDay ? e.start.slice(0, 10) : dayKey(new Date(e.start))) === key).sort((a, b) => a.start.localeCompare(b.start));
  const todayEvents = eventsOn(today);
  const todayGap = freeGap(todayEvents);
  const nextEvent = todayEvents.find(e => new Date(e.end).getTime() > Date.now()) || todayEvents[0];
  const unread = mail.filter(m => m.unread).length;
  const visibleMail = bandejaFilter === 'sinLeer' ? mail.filter(m => m.unread) : mail;
  const pending = workspace.tasks.filter(t => t.status !== 'Hecho');
  const eventTime = (e: EventItem) => new Date(e.allDay ? e.start.slice(0,10) + 'T00:00:00' : e.start).getTime();
  const orderedEvents = [...events].sort((a,b) => eventTime(b) - eventTime(a));
  const recent = new Map<string, {email:string; name:string; next:string; count:number}>();
  for (const event of orderedEvents) {
    if (eventTime(event) > Date.now()) continue;
    for (const guest of event.attendees) {
      const previous = recent.get(guest.email);
      if (previous) previous.count++;
      else recent.set(guest.email, {email:guest.email, name:guest.name, next:event.title, count:1});
    }
  }
  const recentPeople = Array.from(recent.values());
  const people = Array.from(orderedEvents.reduce((map, e) => {
    e.attendees.forEach(a => {
      const prev = map.get(a.email) || { email: a.email, name: a.name, count: 0, next: '' };
      map.set(a.email, { ...prev, count: prev.count + 1, next: prev.next || e.title });
    });
    return map;
  }, new Map<string, { email: string; name: string; count: number; next: string }>()).values());
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; });
  const aiConnection = connections.find(c => c.provider === activeProvider);
  const googleConnected = connections.some(c => c.provider === 'google');
  const googleReady = privateMode && googleStatus.calendar === true && googleStatus.gmail === true;
  const needsConnection = view === 'inicio' ? !googleReady || !aiConnection
    : view === 'agenda' || view === 'equipo' ? !privateMode || googleStatus.calendar === false
    : view === 'bandeja' ? !privateMode || googleStatus.gmail === false
    : view === 'archivos' ? !privateMode || googleStatus.drive === false : false;

  useEffect(() => {
    if (privateMode || !ready || authPending || !needsConnection || view === 'ajustes') return;

    const key = `martwin-connections-demo-${view}`;
    if (warnedViews.current.has(key)) return;
    warnedViews.current.add(key);
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, 'shown'); } catch { /* keep the in-memory dismissal */ }
    setConnectionGuide(true);
  }, [view, ready, authPending, needsConnection, privateMode, googleStatus, session?.user?.email]);

  function openAssistant() {
    if (!aiConnection) { if (privateMode && (dirty || compose)) { setNotice('Guardá los cambios antes de conectar OpenRouter desde Ajustes.'); return; } if (privateMode && ready && !busy) void run(connectOpenRouter); else setConnectionGuide(true); return; }
    setAssistant(true);
  }

  function addDocument() {
    const id = crypto.randomUUID();
    change({ ...workspace, documents: [...workspace.documents, { id, title: 'Nuevo documento', section: 'Conocimiento', content: '' }] });
    setDocumentId(id); setDocFilter('Todos'); setDocSearch('');
  }
  const updateDocument = (field: 'title' | 'section' | 'content', value: string) => {
    if (!current) return;
    change({ ...workspace, documents: workspace.documents.map(d => d.id === current.id ? { ...d, [field]: value } : d) });
  };
  async function toggleTask(id: string) {
    const next = { ...workspace, tasks: workspace.tasks.map(t => t.id === id ? { ...t, status: t.status === 'Hecho' ? 'Pendiente' as const : 'Hecho' as const } : t) };
    if (privateMode) await run(() => saveWorkspace(next)); else setWorkspace(next);
  }
  async function addTask(title: string) {
    const value = title.trim();
    if (!value || workspace.tasks.length >= 200) return;
    const next = { ...workspace, tasks: [...workspace.tasks, { id: crypto.randomUUID(), title: value, status: 'Pendiente' as const }] };
    if (privateMode) await run(() => saveWorkspace(next)); else setWorkspace(next);
  }

  async function send() {
    const q = question.trim(); if (!q) return;
    const selected = workspace.documents.filter(d => contextIds.includes(d.id));
    await run(async () => {
      if (privateMode && dirty) await save();
      if (privateMode) {
        if (!aiConnection) throw new Error('Conectá OpenRouter gratis desde Ajustes.');
        if (!consent) throw new Error('Marcá la autorización para usar tu proveedor de IA.');
        const data = await request<{ answer: string }>('/api/chat', { method: 'POST', body: JSON.stringify({ question: q, documents: selected.map(d => d.id), provider: aiConnection.provider, model: aiConnection.provider === 'openrouter' ? routerModel : undefined, workContext: useWork && contextItems.length > 0, consent: true }) });
        setMessages(m => [...m, { role: 'Vos', text: q }, { role: 'MarTwin', text: data.answer }]);
      } else {
        const work = useWork && contextItems.length ? `\n\nContexto de trabajo que se enviaría:\n${contextPrompt(contextItems, 1500)}` : '';
        setMessages(m => [...m, { role: 'Vos', text: q }, { role: 'MarTwin · Demo', text: demoReply(q, selected) + work }]);
      }
      setQuestion('');
    });
  }

  async function importEnv(file?: File) {
    if (!file) return;
    if (file.size > 10000) { setNotice('El archivo supera los 10 KB.'); return; }
    const text = await file.text(); const values: Record<string, string> = {};
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?(OPENAI_API_KEY|GEMINI_API_KEY|GOOGLE_GENERATIVE_AI_API_KEY|OPENAI_MODEL|GEMINI_MODEL)\s*=\s*(.*?)\s*$/);
      if (match) values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
    }
    const chosen = values.OPENAI_API_KEY ? 'openai' : 'gemini';
    const key = values.OPENAI_API_KEY || values.GEMINI_API_KEY || values.GOOGLE_GENERATIVE_AI_API_KEY;
    if (!key) { setNotice('No encontré una clave OpenAI o Gemini.'); return; }
    setProvider(chosen); setSecret(key);
    setModel(values[chosen === 'openai' ? 'OPENAI_MODEL' : 'GEMINI_MODEL'] || '');
    setNotice('Clave importada. Elegí el modelo y guardá.');
  }
  async function loadModels() {
    if (!secret.trim()) { setNotice('Pegá la clave del proveedor para listar tus modelos.'); return; }
    const data = await request<{ models: { id: string; label: string }[] }>('/api/models', { method: 'POST', body: JSON.stringify({ provider, secret }) });
    setModelList(data.models || []);
    if (data.models?.length) { if (!data.models.some(m => m.id === model)) setModel(data.models[0].id); setNotice(`${data.models.length} modelos disponibles.`); }
    else setNotice('La clave no devolvió modelos compatibles.');
  }
  async function saveAi() {
    await request('/api/connections', { method: 'POST', body: JSON.stringify({ provider, secret, model }) });
    const saved = await request<Connection[]>('/api/connections');
    setConnections(saved); setSecret(''); setActiveProvider(provider); setConsent(false); setNotice('Asistente conectado.');
  }
  async function connectOpenRouter() {
    if (!privateMode) { setNotice('Ingresá con Google para guardar la conexión personal de OpenRouter.'); return; }
    const data = await request<{ url: string }>('/api/openrouter', { method: 'POST', body: '{}' });
    window.location.assign(data.url);
  }
  async function sendMail() {
    if (!compose) return;
    if (!privateMode) { setNotice('Ingresá con Google para enviar correo.'); return; }
    await run(async () => {
      await request('/api/google', { method: 'POST', body: JSON.stringify({ action: 'sendMail', ...compose }) });
      setCompose(null); setNotice('Correo enviado desde tu cuenta de Google.');
    });
  }
  async function createEvent() {
    if (!eventForm) return;
    if (!privateMode) { setNotice('Ingresá con Google para crear reuniones.'); return; }
    await run(async () => {
      const start = new Date(`${eventForm.date}T${eventForm.time}:00`);
      if (Number.isNaN(start.getTime())) throw new Error('Revisá la fecha y la hora.');
      const end = new Date(start.getTime() + Math.max(5, Number(eventForm.duration) || 30) * 60000);
      const attendees = eventForm.attendees.split(',').map(s => s.trim()).filter(Boolean);
      await request('/api/google', { method: 'POST', body: JSON.stringify({ action: 'createEvent', title: eventForm.title, start: start.toISOString(), end: end.toISOString(), attendees }) });
      setEventForm(null); setNotice('Reunión creada en tu calendario.');
      await loadGoogle(true);
    });
  }

  const title: Record<View, string> = {
    inicio: privateMode ? 'Buen día, ' + (session?.user?.name?.split(' ')[0] || 'de nuevo') + '.' : 'Buen día.',
    agenda: 'Agenda', bandeja: 'Bandeja', archivos: 'Archivos', contexto: 'Contexto', equipo: 'Contactos', ajustes: 'Ajustes'
  };
  const subtitle: Record<View, string> = {
    inicio: `${fmtDayLong(new Date())} · ${todayEvents.length} reuniones, ${unread} sin leer y ${pending.length} pendientes.`,
    agenda: 'Lo que tenés esta semana, con los huecos para trabajar.',
    bandeja: 'Correo en un solo lugar. El asistente puede resumir y redactar.',
    archivos: 'Tu Drive y los documentos de MarTwin, en la misma vista.',
    contexto: 'Tus sesiones con ChatGPT, Claude, Gemini, Codex, Cursor u otros asistentes, para que MarTwin sepa en qué estás trabajando.',
    equipo: 'Las personas que aparecen en tu calendario.',
    ajustes: 'Tu cuenta, tus conexiones y el modelo del asistente.'
  };

  return (
    <div style={appearance.style} data-layout={appearance.layout} className={`app ${dark ? 'dark' : ''} ${motion ? '' : 'motion-off'}`}>
      <div className="app-shell sidebar-collapsed">
        <aside className="side" onPointerLeave={() => setExpandedNav(null)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setExpandedNav(null); }}>
          <a href="/" className="brand-link" aria-label="MarTwin inicio"><Logo /></a>
          <button className="sidebar-toggle" aria-expanded={expandedNav !== null} aria-controls="workspace-navigation" aria-label={expandedNav ? 'Contraer etiqueta' : 'Mostrar sección actual'} title={expandedNav ? 'Contraer etiqueta' : 'Mostrar sección actual'} onClick={() => setExpandedNav(current => current ? null : view)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16m4-12 4 4-4 4" /></svg>
            <span className="nav-label">Contraer menú</span>
          </button>
          <button className={`new-button ${expandedNav === 'nuevo' ? 'nav-expanded' : ''}`} aria-label="Nuevo" title="Nuevo" onClick={() => { setExpandedNav(null); openAssistant(); setQuestion(''); }}><span aria-hidden="true">＋</span><span className="nav-label">Nuevo</span></button>
          <nav id="workspace-navigation" className="side-nav" aria-label="Navegación principal">
            {([['inicio', 'Inicio'], ['agenda', 'Agenda'], ['bandeja', 'Bandeja'], ['archivos', 'Archivos'], ['contexto', 'Contexto'], ['equipo', 'Contactos']] as [View, string][]).map(([key, label]) => (
              <button key={key} className={`${view === key ? 'on' : ''} ${expandedNav === key ? 'nav-expanded' : ''}`} aria-label={label} title={label} aria-current={view === key ? 'page' : undefined} onClick={() => { setView(key); setExpandedNav(null); }}>
                <NavIcon name={key} /><span className="nav-label">{label}</span>
                {key === 'bandeja' && unread > 0 && <span className="nav-count">{unread}</span>}
              </button>
            ))}
          </nav>
          <div className="side-foot">
            <button className={`${view === 'ajustes' ? 'on' : ''} ${expandedNav === 'ajustes' ? 'nav-expanded' : ''}`} aria-label="Ajustes" title="Ajustes" aria-current={view === 'ajustes' ? 'page' : undefined} onClick={() => { setView('ajustes'); setExpandedNav(null); }}><NavIcon name="ajustes" /><span className="nav-label">Ajustes</span></button>
            <button className="who" aria-label={privateMode ? 'Cerrar sesión' : 'Ingresar con Google'} onClick={() => privateMode ? signOut() : signIn('google')} title={privateMode ? 'Cerrar sesión' : 'Ingresar con Google'}>
              <span className="row-ava ac">{privateMode ? (session?.user?.name?.slice(0, 2).toUpperCase() || 'YO') : 'DE'}</span>
              <span className="nav-label"><b>{privateMode ? session?.user?.name || 'Tu cuenta' : 'Demo pública'}</b><small>{privateMode ? 'Espacio personal' : 'Datos ficticios'}</small></span>
            </button>
          </div>
        </aside>

        <div className="main">
          <header className="topline">
            <button className="omni" onClick={openAssistant}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
              Buscar o pedirle algo al asistente <kbd>⌘K</kbd>
            </button>
            <div className="topline-actions">
              <button className="icon-btn" onClick={() => { appearance.clearPalette(); setDark(!dark); localStorage.setItem('martwin-theme', dark ? 'light' : 'dark'); }} title={dark ? 'Usar modo claro' : 'Usar modo oscuro'} aria-label={dark ? 'Usar modo claro' : 'Usar modo oscuro'}>{dark ? '☀' : '☾'}</button>
              <button className="icon-btn" onClick={openAssistant} title="Abrir asistente" aria-label="Abrir asistente">✦</button>
            </div>
          </header>

          {!privateMode && (
            <div className="demo-strip">
              <span className="live-dot" />Demo interactiva con datos ficticios.
              <button disabled={!authConfigured} onClick={() => signIn('google', { callbackUrl: '/' })}>
                {authConfigured ? 'Crear mi espacio con Google ↗' : 'Acceso privado sin configurar'}
              </button>
            </div>
          )}

          {notice && <div className="toast" role="status"><span>{notice}</span><button aria-label="Cerrar aviso" onClick={() => setNotice('')}>×</button></div>}

          <main className="content" key={view}>
            {!ready ? <div className="loading"><span className="live-dot" />Abriendo tu espacio…</div> : <>
              {privateMode && <div className="accountbar"><span>{session?.user?.email}</span>
                <button onClick={()=>signIn('google',{callbackUrl:'/'},{prompt:'select_account consent',scope:GOOGLE_SCOPES,access_type:'offline'})}>Cambiar cuenta</button>
                <button disabled={busy} onClick={()=>run(()=>loadGoogle())}>Actualizar</button></div>}
              {(view === "inicio" || view === "ajustes") && appearance.editor}
              <div className="page-head">
                <div>{view === 'inicio' && <span className="orbit-eyebrow">{fmtDayLong(new Date())}</span>}<h1>{title[view]}</h1><p>{view === 'inicio' ? privateMode ? [googleStatus.calendar === true ? todayEvents.length+' reuniones hoy' : 'Calendar · '+(googleStatus.calendar===null?'actualizando':'sin acceso'),googleStatus.gmail===true ? unread+' sin leer en la bandeja reciente' : 'Gmail · '+(googleStatus.gmail===null?'actualizando':'sin acceso')].join('   /   ') : 'Demostración con datos ficticios' : subtitle[view]}</p></div>
                {view === 'inicio' && <button className="btn" onClick={() => setConnectionGuide(true)}>Mi espacio ↗</button>}
                {view === 'archivos' && dirty && <button className="btn primary" disabled={busy} onClick={() => run(save)}>Guardar documentos</button>}
                {view === 'agenda' && <button className="btn primary" onClick={() => setEventForm({ title: '', date: day, time: '09:00', duration: '30', attendees: '' })}>＋ Nueva reunión</button>}
                {view === 'bandeja' && <button className="btn primary" onClick={() => setCompose({ to: '', subject: '', text: '' })}>＋ Redactar</button>}
              </div>

              {googleError && privateMode && <div className="inline-warn">{googleError} <button onClick={() => setView('ajustes')}>Revisar conexión →</button></div>}
              {needsConnection && !privateMode && <div className="orbit-connect-strip"><span className="live-dot" /><span>{privateMode ? 'Completá tus conexiones para traer tu día a este espacio.' : 'Datos de ejemplo · conectá Gmail y tu IA para empezar.'}</span><button onClick={() => setConnectionGuide(true)}>Conectar →</button></div>}

              {/* ---------------- INICIO ---------------- */}
              {view === 'inicio' && <OrbitaDashboard
                events={events} mail={mail} people={recentPeople} tasks={workspace.tasks}
                privateMode={privateMode} calendarConnected={privateMode && googleStatus.calendar === true}
                gmailConnected={privateMode && googleStatus.gmail === true} aiConnected={Boolean(aiConnection)}
                provider={aiConnection?.provider} model={aiConnection?.model}
                onAgenda={date => { setDay(date); setView('agenda'); }}
                onMail={id => { setSelectedMail(id); setView('bandeja'); }}
                onTeam={() => setView('equipo')} onConnect={() => setConnectionGuide(true)}
                onAssistant={prompt => { setQuestion(prompt); openAssistant(); }}
                onToggleTask={id => { void toggleTask(id); }}
              />}

              {/* ---------------- AGENDA ---------------- */}
              {view === 'agenda' && <>
                <div className="week">
                  {week.map((d, i) => { const key = dayKey(d); return (
                    <button key={key} className={day === key ? 'on' : ''} onClick={() => setDay(key)}>
                      <span>{i === 0 ? 'Hoy' : fmtDayShort(d)}</span><b>{d.getDate()}</b>
                    </button>
                  ); })}
                </div>
                <div className="split">
                  <section className="card">
                    <div className="card-head"><h2 className="plain">{new Date(day + 'T12:00:00').toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>{googleStatus.calendar && <span className="pill ac push">Calendario</span>}</div>
                    {eventsOn(day).length ? eventsOn(day).map(e => (
                      <div className="hour" key={e.id}>
                        <time>{fmtTime(e.start)}</time>
                        <div className="hour-body">
                          <div className={`block ${e.join ? '' : 'warm'}`}>
                            <b>{e.title}</b>
                            <small>{[`${fmtTime(e.start)}–${fmtTime(e.end)}`, e.location, e.attendees.length ? `${e.attendees.length} invitados` : ''].filter(Boolean).join(' · ')}</small>
                            {e.join && <a className="block-link" href={e.join} target="_blank" rel="noreferrer">Unirme ↗</a>}
                          </div>
                        </div>
                      </div>
                    )) : <EmptyMini text={googleStatus.calendar === false ? 'Conectá Google para ver tu calendario.' : 'Día libre. Aprovechalo.'} action="Agregar un bloque" onAction={() => setEventForm({ title: '', date: day, time: '09:00', duration: '30', attendees: '' })} />}
                  </section>

                  <div className="stack">
                    {eventForm ? <section className="card form-card">
                      <div className="card-head"><h2>Nueva reunión</h2><button className="link" onClick={() => setEventForm(null)}>Cancelar</button></div>
                      <div className="form-body">
                        <label className="field"><span>Título</span><input value={eventForm.title} maxLength={200} onChange={e => setEventForm({ ...eventForm, title: e.target.value })} placeholder="Revisión de propuesta" /></label>
                        <div className="field-row">
                          <label className="field"><span>Fecha</span><input type="date" value={eventForm.date} onChange={e => setEventForm({ ...eventForm, date: e.target.value })} /></label>
                          <label className="field"><span>Hora</span><input type="time" value={eventForm.time} onChange={e => setEventForm({ ...eventForm, time: e.target.value })} /></label>
                          <label className="field"><span>Minutos</span><input type="number" min="5" max="240" value={eventForm.duration} onChange={e => setEventForm({ ...eventForm, duration: e.target.value })} /></label>
                        </div>
                        <label className="field"><span>Invitados (emails separados por coma)</span><input value={eventForm.attendees} onChange={e => setEventForm({ ...eventForm, attendees: e.target.value })} placeholder="laura@ejemplo.com" /></label>
                        <button className="btn primary" disabled={busy || !eventForm.title.trim()} onClick={() => run(createEvent)}>{busy ? 'Creando…' : 'Crear reunión'}</button>
                      </div>
                    </section> : <section className="card">
                      <div className="card-head"><h2>Próximo</h2>{nextEvent && <span className="pill ac">{fmtRelative(nextEvent.start)}</span>}</div>
                      <div className="next-body">
                        {nextEvent ? <><h3>{nextEvent.title}</h3><p>{fmtTime(nextEvent.start)} · {nextEvent.location || 'Sin lugar'}</p><div className="row-flex"><div className="avatar-stack">{nextEvent.attendees.slice(0, 3).map(a => <i key={a.email}>{initials(a.name)}</i>)}</div>{nextEvent.join && <a className="btn primary sm push" href={nextEvent.join} target="_blank" rel="noreferrer">Unirme</a>}</div></> : <p className="muted">No hay reuniones próximas.</p>}
                      </div>
                    </section>}
                    <section className="card">
                      <div className="card-head"><h2>Para no olvidar</h2></div>
                      {pending.length ? pending.slice(0, 3).map(t => <label className="task-row" key={t.id}><input type="checkbox" checked={false} onChange={() => toggleTask(t.id)} /><span>{t.title}</span></label>) : <EmptyMini text="Todo al día." />}
                    </section>
                  </div>
                </div>
              </>}

              {/* ---------------- BANDEJA ---------------- */}
              {view === 'bandeja' && <div className="split mail-split">
                <section className="card">
                  <div className="card-head"><h2>Recibidos</h2><span className="muted">{mail.length} correos</span></div>
                  {mail.length ? mail.map(m => (
                    <button className={`mail-row ${selectedMail === m.id ? 'on' : ''}`} key={m.id} onClick={() => setSelectedMail(m.id)}>
                      <span className="row-ava">{initials(m.fromName)}</span>
                      <span className="row-text"><b>{m.fromName}</b><small>{m.subject}</small><small className="snippet">{m.snippet}</small></span>
                      <span className="row-when">{fmtRelative(m.date)}</span>
                      {m.unread && <span className="unread-dot" />}
                    </button>
                  )) : <EmptyMini text={googleStatus.gmail === false ? 'Conectá Google con permiso de Gmail para leer tu correo.' : 'No hay correos.'} action={googleStatus.gmail === false ? 'Conectar' : undefined} onAction={() => setView('ajustes')} />}
                </section>

                <div className="stack">
                  {compose ? <section className="card form-card">
                    <div className="card-head"><h2>Nuevo correo</h2><button className="link" onClick={() => setCompose(null)}>Cancelar</button></div>
                    <div className="form-body">
                      <label className="field"><span>Para</span><input type="email" value={compose.to} onChange={e => setCompose({ ...compose, to: e.target.value })} placeholder="persona@ejemplo.com" /></label>
                      <label className="field"><span>Asunto</span><input value={compose.subject} maxLength={200} onChange={e => setCompose({ ...compose, subject: e.target.value })} /></label>
                      <label className="field"><span>Mensaje</span><textarea rows={7} value={compose.text} onChange={e => setCompose({ ...compose, text: e.target.value })} /></label>
                      <div className="row-flex">
                        <button className="btn primary" disabled={busy || !compose.to || !compose.subject || !compose.text} onClick={() => run(sendMail)}>Enviar</button>
                        <button className="btn ghost" onClick={() => { if (aiConnection) setCompose(null); openAssistant(); setQuestion(`Redactá una respuesta para ${compose.to || 'el remitente'} sobre «${compose.subject || 'el tema'}».`); }}>✦ Redactar con IA</button>
                      </div>
                      <p className="hint">Se envía desde tu cuenta de Google.</p>
                    </div>
                  </section> : (() => {
                    const m = mail.find(x => x.id === selectedMail) || mail[0];
                    return m ? <section className="card">
                      <div className="preview">
                        <h3>{m.subject}</h3>
                        <div className="preview-from">{m.fromName} · {m.from}</div>
                        <p>{m.snippet}</p>
                        <div className="row-flex">
                          <button className="btn primary sm" onClick={() => setCompose({ to: m.from, subject: m.subject.startsWith('Re:') ? m.subject : 'Re: ' + m.subject, text: '' })}>Responder</button>
                          {m.from.includes('@') && !m.from.endsWith('ejemplo.com') && <a className="btn ghost sm" href={`https://mail.google.com/mail/u/0/#inbox/${m.threadId}`} target="_blank" rel="noreferrer">Abrir en Gmail ↗</a>}
                          <button className="btn ghost sm push" onClick={() => { openAssistant(); setQuestion(`Resumí este correo de ${m.fromName} y proponé una respuesta breve.`); }}>✦ Resumir</button>
                        </div>
                        <div className="ai-note"><b>Sugerencia.</b> El asistente puede redactar la respuesta con el contexto de tus documentos. Vos la revisás antes de enviar.</div>
                      </div>
                    </section> : <EmptyMini text="Elegí un correo para verlo." />;
                  })()}
                </div>
              </div>}

              {/* ---------------- ARCHIVOS ---------------- */}
              {view === 'archivos' && <>
                <div className="toolbar">
                  <div className="seg"><button className={fileTab === 'drive' ? 'on' : ''} onClick={() => setFileTab('drive')}>Drive</button><button className={fileTab === 'docs' ? 'on' : ''} onClick={() => setFileTab('docs')}>Documentos</button></div>
                  {fileTab === 'drive' && (googleStatus.drive ? <span className="pill ac">Drive conectado</span> : <button className="btn sm" onClick={() => setView('ajustes')}>Conectar Drive</button>)}
                  {fileTab === 'docs' && <><button className="btn sm" onClick={addDocument} disabled={workspace.documents.length >= 100}>＋ Documento</button><label className="btn sm ghost file-label">Importar .md<input type="file" accept=".md,.txt" onChange={e => {
                    const f = e.target.files?.[0]; e.target.value = '';
                    if (!f) return;
                    if (f.size > 20000) { setNotice('Máximo 20 KB por documento.'); return; }
                    run(async () => { const id = crypto.randomUUID(); change({ ...workspace, documents: [...workspace.documents, { id, title: f.name.slice(0, 120), section: 'Conocimiento', content: (await f.text()).slice(0, 20000) }] }); setDocumentId(id); setNotice('Documento importado. Acordate de guardar.'); });
                  }} /></label></>}
                </div>

                {fileTab === 'drive' && (drive.length ? <div className="files-grid">{drive.map(f => (
                  <a className="file-card" key={f.id} href={f.link || undefined} target="_blank" rel="noreferrer">
                    <span className="tile-top"><span className={`ext ${extClass(fileExt(f))}`}>{fileExt(f)}</span><span className="tile-arrow">↗</span></span>
                    <b>{f.title}</b><small>{fmtRelative(f.modified) || 'sin fecha'}</small>
                    {f.owner && <span className="file-owner"><i>{initials(f.owner)}</i>{f.owner}</span>}
                  </a>
                ))}</div> : <EmptyBig title="Tu Drive, a la vista" text={googleStatus.drive === false ? 'Conectá Google para ver los archivos que compartís con MarTwin.' : 'No hay archivos todavía.'} action={googleStatus.drive === false ? 'Conectar Drive' : undefined} onAction={() => setView('ajustes')} />)}

                {fileTab === 'docs' && <div className="docs-layout">
                  <div className="doc-list">
                    <div className="doc-filters">
                      <input value={docSearch} onChange={e => setDocSearch(e.target.value)} placeholder="Buscar…" aria-label="Buscar documentos" />
                      <select value={docFilter} onChange={e => setDocFilter(e.target.value)} aria-label="Filtrar categoría"><option>Todos</option>{sections.map(s => <option key={s}>{s}</option>)}</select>
                    </div>
                    {workspace.documents.filter(d => (docFilter === 'Todos' || d.section === docFilter) && d.title.toLowerCase().includes(docSearch.toLowerCase())).map(d => (
                      <button key={d.id} className={current?.id === d.id ? 'selected' : ''} onClick={() => setDocumentId(d.id)}>
                        <span className="doc-icon">▤</span><span>{d.title}<small>{d.section}</small></span>
                      </button>
                    ))}
                    <p className="list-foot">{workspace.documents.length} de 100 documentos</p>
                  </div>
                  {current ? <article className="editor">
                    <div className="editor-top"><span className="pill">Documento</span><div className="row-flex">
                      <button className="link" onClick={() => download(current.title.replace(/[^a-zA-Z0-9áéíóúñ -]/g, '').slice(0, 80) + '.md', current.content)}>Exportar ↓</button>
                      <button className="link danger" onClick={() => { if (confirm('¿Eliminar este documento?')) change({ ...workspace, documents: workspace.documents.filter(d => d.id !== current.id) }); }}>Eliminar</button>
                    </div></div>
                    <label className="field"><span>Título</span><input maxLength={120} value={current.title} onChange={e => updateDocument('title', e.target.value)} /></label>
                    <label className="field"><span>Categoría</span><select value={current.section} onChange={e => updateDocument('section', e.target.value)}>{sections.map(s => <option key={s}>{s}</option>)}</select></label>
                    <label className="field grow"><span>Contenido · Markdown</span><textarea maxLength={20000} value={current.content} onChange={e => updateDocument('content', e.target.value)} /></label>
                    <div className="editor-status"><span>{current.content.length.toLocaleString('es')} / 20.000</span><button className="link" onClick={() => { setContextIds([current.id]); openAssistant(); }}>Usar en el asistente →</button></div>
                  </article> : <EmptyBig title="El primer documento abre el camino" text="Creá un documento para darle contexto a tu asistente." action="Crear documento" onAction={addDocument} />}
                </div>}
              </>}

              {/* ---------------- CONTEXTO ---------------- */}
              {view === 'contexto' && <ContextImport privateMode={privateMode} items={contextItems} onItems={next => { setContextItems(next); if (next.length && !contextItems.length) setUseWork(true); }} notify={setNotice} request={request} />}

              {/* ---------------- EQUIPO ---------------- */}
              {view === 'equipo' && (people.length ? <div className="people-grid">{people.map(p => (
                <div className="person-card" key={p.email}>
                  <div className="person-top"><span className="row-ava ac">{initials(p.name)}</span><span><b>{p.name}</b><small>{p.email}</small></span></div>
                  <div className="person-line"><span>Reuniones</span><b>{p.count}</b></div>
                  <div className="person-line"><span>Más reciente en agenda</span><b>{p.next}</b></div>
                </div>
              ))}</div> : <EmptyBig title="Tus contactos aparecen acá" text="Se arma con los invitados de tus reuniones. No cargamos contactos que no estén en tu calendario." />)}
              {view === 'equipo' && <section className="card team-note"><div className="card-head"><h2>Privacidad</h2></div><p className="pad">MarTwin lee solo los eventos y los invitados de tu calendario para mostrar esta lista. No guarda una agenda de contactos aparte.</p></section>}

              {/* ---------------- AJUSTES ---------------- */}
              {view === 'ajustes' && <div className="settings-grid">
                <section className="card set-card">
                  <h2>Cuenta</h2>
                  <p>{privateMode ? 'Ingresaste con Google. Tu espacio es privado.' : 'Estás en la demo. Ingresá con Google para conectar tu espacio privado.'}</p>
                  {privateMode ? <>
                    <div className="conn-row"><span className="conn-ic">{session?.user?.name?.slice(0, 2).toUpperCase() || 'YO'}</span><span><b>{session?.user?.name}</b><small>{session?.user?.email}</small></span><button className="btn sm ghost" onClick={() => signOut()}>Cerrar sesión</button></div>
                    <div className="conn-row"><span className="conn-ic">◎</span><span><b>Espacio personal</b><small>{workspace.documents.length} documentos · {workspace.tasks.length} tareas</small></span></div>
                  </> : <>
                    <div className="conn-row"><span className="conn-ic">DE</span><span><b>Demo pública</b><small>Datos ficticios en este navegador</small></span><button className="btn sm primary" disabled={!authConfigured} onClick={() => signIn('google', { callbackUrl: '/' })}>Ingresar</button></div>
                    <div className="conn-row"><span className="conn-ic">↺</span><span><b>Reiniciar demo</b><small>Restaura los ejemplos</small></span><button className="btn sm" onClick={() => { if (confirm('¿Reiniciar la demo?')) setWorkspace(cloneSeed()); }}>Reiniciar</button></div>
                  </>}
                </section>

                <section className="card set-card">
                  <h2>Google</h2>
                  <p>Drive, Calendar y Gmail con los permisos que autorizaste.</p>
                  <div className="conn-row"><span className="conn-ic">▤</span><span><b>Drive</b><small>Solo archivos de MarTwin</small></span><span className={`pill ${privateMode && googleStatus.drive ? 'ac' : 'wa'}`}>{!privateMode ? 'demo' : googleStatus.drive === null ? 'verificando' : googleStatus.drive ? 'activo' : 'sin conectar'}</span></div>
                  <div className="conn-row"><span className="conn-ic">◷</span><span><b>Calendar</b><small>Leer y crear eventos</small></span><span className={`pill ${privateMode && googleStatus.calendar ? 'ac' : 'wa'}`}>{!privateMode ? 'demo' : googleStatus.calendar === null ? 'verificando' : googleStatus.calendar ? 'activo' : 'sin conectar'}</span></div>
                  <div className="conn-row"><span className="conn-ic">✉</span><span><b>Gmail</b><small>Leer y enviar correo</small></span><span className={`pill ${privateMode && googleStatus.gmail ? 'ac' : 'wa'}`}>{!privateMode ? 'demo' : googleStatus.gmail === null ? 'verificando' : googleStatus.gmail ? 'activo' : 'sin conectar'}</span></div>
                  <div className="row-flex">
                    <button className="btn" disabled={!authConfigured || busy} onClick={() => signIn('google', { callbackUrl: '/' }, { scope: GOOGLE_SCOPES, access_type: 'offline', prompt: 'select_account consent' })}>{googleConnected ? 'Volver a autorizar' : 'Conectar Google'}</button>
                    {privateMode && googleConnected && <button className="btn ghost" disabled={busy} onClick={() => run(async () => { await loadGoogle(true); setNotice('Conexiones verificadas.'); })}>Verificar</button>}
                  </div>
                  <p className="hint">Si Google no está habilitado para alguna API, vas a ver el aviso arriba al volver al inicio.</p>
                </section>

                <section className="card set-card">
                  <h2>Asistente</h2>
                  <p>OpenRouter gratuito es la opción predeterminada al abrir MarTwin. Las APIs pagas solo se usan si las elegís.</p>
                  <div className="openrouter-start"><span className="provider-title"><img src="/brands/openrouter.svg" width="25" height="25" alt="OpenRouter" />IA gratuita con OpenRouter</span><p>Un clic: autorizás tu cuenta de OpenRouter y MarTwin recibe una clave cifrada que nunca se muestra. Arranca con un modelo gratuito; Claude, GPT o Gemini solo si los elegís abajo.</p><button className="btn primary" disabled={!privateMode || busy} onClick={() => run(connectOpenRouter)}>{connections.some(c => c.provider === 'openrouter') ? 'Volver a conectar OpenRouter' : 'Empezar con IA gratuita'}</button><small>{privateMode ? 'Requiere cuenta de OpenRouter. El cupo y la disponibilidad dependen del servicio.' : 'Primero ingresá con Google para guardar tu conexión.'}</small></div>
                  {privateMode && <label className="field"><span>Asistente activo</span><select disabled={busy} value={activeProvider} onChange={e => { setActiveProvider(e.target.value); setConsent(false); }}><option value="openrouter">OpenRouter · {openRouterLabel(routerModel)}</option>{connections.filter(c => ['openai', 'gemini', 'anthropic'].includes(c.provider)).map(c => <option key={c.provider} value={c.provider}>{({openai:'OpenAI',gemini:'Gemini',anthropic:'Claude',openrouter:'OpenRouter · modelos gratuitos'} as Record<string,string>)[c.provider]} · API paga</option>)}</select></label>}
                  {privateMode && connections.some(c => c.provider === 'openrouter') && <label className="field"><span>Modelo con OpenRouter</span><select disabled={busy} value={routerModel} onChange={e => { setRouterModel(e.target.value); localStorage.setItem('martwin-router-model', e.target.value); setConsent(false); }}>{openRouterModels.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select>{routerModel !== FREE_MODEL && <small className="hint">Se cobra del saldo que cargues en openrouter.ai (Credits), con un pequeño recargo sobre el precio del proveedor. Sin saldo, la consulta no se hace.</small>}</label>}
                  <details><summary style={{cursor:"pointer",padding:"12px 0"}}>Avanzado · Pegar tu propia clave de OpenAI, Claude o Gemini</summary>
                  <div className="ai-provider-logos" aria-label="Otros proveedores disponibles"><img src="/brands/openai.svg" width="22" height="22" alt="OpenAI" /><img src="/brands/anthropic.svg" width="22" height="22" alt="Claude" /><img src="/brands/gemini.svg" width="22" height="22" alt="Gemini" /><span>O conectá tu propia API</span></div>
                  <p className="hint">El uso directo de estas APIs puede requerir saldo y se factura por separado de sus suscripciones de chat.</p>
                  <label className="field"><span>Proveedor</span><select value={provider} disabled={!privateMode} onChange={e => { setProvider(e.target.value as 'openai' | 'gemini' | 'anthropic'); setSecret(''); setModel(''); setModelList([]); }}><option value="gemini">Google Gemini</option><option value="openai">OpenAI</option><option value="anthropic">Claude (Anthropic)</option></select></label>
                  <label className="field"><span>Clave API</span><input type="password" autoComplete="new-password" maxLength={500} value={secret} disabled={!privateMode} onChange={e => setSecret(e.target.value)} placeholder={privateMode ? 'Pegá tu clave' : 'Ingresá para conectar'} /></label>
                  <label className="field"><span>Modelo</span><input maxLength={100} value={model} disabled={!privateMode} onChange={e => setModel(e.target.value)} placeholder={privateMode ? 'Cargá la lista o escribí el ID' : '—'} list="model-options" /><datalist id="model-options">{modelList.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</datalist></label>
                  <div className="row-flex">
                    <button className="btn" disabled={!privateMode || !secret.trim() || busy} onClick={() => run(loadModels)}>Ver modelos</button>
                    <button className="btn primary" disabled={!privateMode || !secret.trim() || !model.trim() || busy} onClick={() => run(saveAi)}>Guardar y activar API paga</button>
                    {aiConnection && <span className="pill ac push">{aiConnection.provider} · {aiConnection.model}</span>}
                  </div>
                  <div className="row-flex" style={{ marginTop: 10 }}>
                    <label className="btn ghost file-label">Importar .env<input type="file" accept=".env,.txt" disabled={!privateMode} onChange={e => { importEnv(e.target.files?.[0]); e.target.value = ''; }} /></label>
                    <a className="link" href={provider === 'openai' ? 'https://platform.openai.com/api-keys' : provider === 'anthropic' ? 'https://platform.claude.com/settings/keys' : 'https://aistudio.google.com/api-keys'} target="_blank" rel="noreferrer">Obtener clave del proveedor ↗</a>
                  </div></details>
                </section>

                <section className="card set-card">
                  <h2>Apariencia</h2>
                  <p>Elegí cómo querés ver MarTwin.</p>
                  <div className="seg wide"><button className={!dark ? 'on' : ''} onClick={() => { setDark(false); localStorage.setItem('martwin-theme', 'light'); }}>☀ Claro</button><button className={dark ? 'on' : ''} onClick={() => { setDark(true); localStorage.setItem('martwin-theme', 'dark'); }}>☾ Oscuro</button></div>
                  <div className="conn-row"><span className="conn-ic">✦</span><span><b>Animaciones y efectos</b><small>Transiciones suaves, profundidad y pulso del logo.</small></span><button className="btn sm" aria-pressed={motion} onClick={() => { setMotion(!motion); localStorage.setItem('martwin-motion', motion ? 'off' : 'on'); }}>{motion ? 'Desactivar' : 'Activar'}</button></div>
                  <div className="conn-row"><span className="conn-ic">↓</span><span><b>Exportar mi espacio</b><small>Documentos y tareas en JSON. Sin claves.</small></span><button className="btn sm" onClick={() => download('martwin-espacio.json', JSON.stringify(workspace, null, 2), 'application/json')}>Exportar</button></div>
                  <div className="conn-row"><span className="conn-ic">🔒</span><span><b>Privacidad</b><small>Los archivos y correos no se guardan en la base. El contexto importado se guarda cifrado y se borra desde Contexto.</small></span></div>
                </section>
              </div>}

              <footer className="page-footer">
                <span>MarTwin<span className="brand-dot">.</span> Una conexión que amplifica.</span>
                <span>{privateMode ? 'Tus documentos son privados.' : 'Demo con datos ficticios. No ingreses información sensible.'}</span>
              </footer>
            </>}
          </main>
        </div>
      </div>

      <ConnectionGuide open={connectionGuide} googleConnected={googleReady} aiConnected={Boolean(aiConnection)}
        authConfigured={authConfigured} privateMode={privateMode} onClose={() => setConnectionGuide(false)}
        onGoogle={() => { if (!googleReady) signIn('google', { callbackUrl: '/#ajustes' }, { scope: GOOGLE_SCOPES }); else { setConnectionGuide(false); setView('ajustes'); } }}
        onAi={() => { setConnectionGuide(false); setView('ajustes'); }} />

      <div className={`scrim ${assistant ? 'on' : ''}`} onClick={() => setAssistant(false)} />
      <aside className={`assistant ${assistant ? 'on' : ''}`} role="dialog" aria-label="Asistente" aria-hidden={!assistant}>
        <div className="assistant-head">
          <div className="orb small"><i /></div>
          <div><b>Asistente</b><small>{aiConnection ? `${({gemini:'Gemini',openai:'OpenAI',anthropic:'Claude',openrouter:'OpenRouter'} as Record<string,string>)[aiConnection.provider]} · ${aiConnection.provider === 'openrouter' ? openRouterLabel(routerModel) : aiConnection.model}` : 'Sin modelo conectado'}</small></div>
          <button className="icon-btn" onClick={() => setAssistant(false)} aria-label="Cerrar asistente">×</button>
        </div>
        <div className="chat">
          {!messages.length && <div className="msg ai"><b>Buen día.</b> Puedo resumir tu día, redactar respuestas o revisar tus documentos. ¿Por dónde arrancamos?</div>}
          {messages.map((m, i) => <div className={`msg ${m.role === 'Vos' ? 'me' : 'ai'}`} key={i}>{m.role !== 'Vos' && <span className="msg-role">{m.role}</span>}{m.role === 'Vos' ? <span className="msg-plain">{m.text}</span> : <ChatText text={m.text} />}</div>)}
          {busy && <p className="muted">Preparando respuesta…</p>}
          <div ref={chatEnd} />
        </div>
        {!messages.length && <div className="chat-sug">
          {[...(contextItems.length ? ['¿En qué estoy trabajando?'] : []), 'Resumir mi día', '¿Qué tengo que responder?', 'Revisar mis documentos'].map(s => <button className="chip" key={s} onClick={() => setQuestion(s)}>{s}</button>)}
        </div>}
        <div className="assistant-foot">
          <button className="context-toggle" onClick={() => setShowContext(!showContext)}>
            Contexto: {contextIds.length} documento{contextIds.length === 1 ? '' : 's'} <span>{showContext ? '▴' : '▾'}</span>
          </button>
          {contextItems.length > 0 && <label className="work-toggle"><input type="checkbox" checked={useWork} onChange={e => { setUseWork(e.target.checked); setConsent(false); }} /><span>Sumar mi contexto de trabajo · {contextItems.length} sesiones</span></label>}
          {showContext && <div className="context-list">
            {workspace.documents.map(d => <label key={d.id}><input type="checkbox" checked={contextIds.includes(d.id)} disabled={!contextIds.includes(d.id) && contextIds.length >= 10} onChange={e => setContextIds(ids => e.target.checked ? [...ids, d.id] : ids.filter(id => id !== d.id))} /><span>{d.title}<small>{d.section}</small></span></label>)}
            {!workspace.documents.length && <p className="muted">No hay documentos.</p>}
          </div>}
          <textarea value={question} onChange={e => setQuestion(e.target.value)} placeholder="Escribí o pedí algo…" aria-label="Tu consulta" maxLength={4000} onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); send(); } }} />
          {privateMode && <label className="consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /><span>{aiConnection?.provider === 'openrouter' ? `Autorizo enviar la consulta, los documentos elegidos${useWork && contextItems.length ? ' y mi contexto de trabajo' : ''} a OpenRouter y ${routerModel === FREE_MODEL ? 'al proveedor del modelo gratuito que seleccione' : 'a ' + openRouterLabel(routerModel) + ', con cargo a mi saldo de OpenRouter'}.` : `Autorizo enviar la consulta, los documentos elegidos${useWork && contextItems.length ? ' y mi contexto de trabajo' : ''} a mi proveedor de IA.`}</span></label>}
          <div className="assistant-actions">
            <span className="hint">{privateMode ? 'Máximo 20 consultas por día.' : 'Demo sin IA.'}</span>
            <button className="btn primary sm" disabled={!question.trim() || busy || (privateMode && !consent)} onClick={() => run(send)}>Enviar</button>
          </div>
        </div>
      </aside>
    </div>
  );
}

function NavIcon({ name }: { name: View }) {
  const paths: Record<View, ReactNode> = {
    inicio: <><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-5h4v5" /></>,
    agenda: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
    bandeja: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
    archivos: <path d="M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
    contexto: <><path d="M12 3 3 7.5l9 4.5 9-4.5z" /><path d="m3 12 9 4.5 9-4.5" /><path d="m3 16.5 9 4.5 9-4.5" /></>,
    equipo: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20c1.3-3.2 3.4-4.8 6-4.8s4.7 1.6 6 4.8" /><path d="M16 5.4a3 3 0 0 1 0 5.6M18 20c-.4-1.6-1-2.9-1.8-3.9" /></>,
    ajustes: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9 2 2 0 1 1-2.8 2.8 1.7 1.7 0 0 0-2.9 1.2 2 2 0 1 1-4 0 1.7 1.7 0 0 0-2.9-1.2 2 2 0 1 1-2.8-2.8A1.7 1.7 0 0 0 3.1 14a2 2 0 1 1 0-4 1.7 1.7 0 0 0 1.2-2.9 2 2 0 1 1 2.8-2.8A1.7 1.7 0 0 0 10 3.1a2 2 0 1 1 4 0 1.7 1.7 0 0 0 2.9 1.2 2 2 0 1 1 2.8 2.8A1.7 1.7 0 0 0 20.9 10a2 2 0 1 1 0 4 1.7 1.7 0 0 0-1.5 1z" /></>
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}
function EmptyMini({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return <div className="empty-mini"><p>{text}</p>{action && onAction && <button className="link" onClick={onAction}>{action} →</button>}</div>;
}
function EmptyBig({ title, text, action, onAction }: { title: string; text: string; action?: string; onAction?: () => void }) {
  return <div className="empty-big"><span className="orb"><i /></span><h2>{title}</h2><p>{text}</p>{action && onAction && <button className="btn primary" onClick={onAction}>{action}</button>}</div>;
}
