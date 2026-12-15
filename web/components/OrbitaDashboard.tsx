'use client';

import { useState } from 'react';

type Event = { id: string; title: string; start: string; end: string; allDay: boolean; location: string };
type Mail = { id: string; fromName: string; subject: string; snippet: string; date: string; unread: boolean };
type Person = { email: string; name: string; count: number; next: string };
type Task = { id: string; title: string; status: string };
type Props = {
  events: Event[]; mail: Mail[]; people: Person[]; tasks: Task[];
  privateMode: boolean; calendarConnected: boolean; gmailConnected: boolean; aiConnected: boolean;
  provider?: string; model?: string;
  onAgenda: (date: string) => void; onMail: (id: string) => void; onTeam: () => void;
  onConnect: () => void; onAssistant: (question: string) => void; onToggleTask: (id: string) => void;
};
const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const time = (value: string) => new Date(value).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();

export default function OrbitaDashboard(props: Props) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selected, setSelected] = useState(() => dateKey(new Date()));
  const [mailSearch, setMailSearch] = useState('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState<string | null>(null);
  const offset = (month.getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const selectedEvents = props.events.filter(e => (e.allDay ? e.start.slice(0, 10) : dateKey(new Date(e.start))) === selected).sort((a, b) => a.start.localeCompare(b.start));
  const filteredMail = props.mail.filter(m => (!onlyUnread || m.unread) && `${m.fromName} ${m.subject} ${m.snippet}`.toLocaleLowerCase('es').includes(mailSearch.toLocaleLowerCase('es')));
  const pending = props.tasks.filter(t => t.status !== 'Hecho');
  const person = props.people.find(p => p.email === selectedPerson);
  const future = props.events.filter(e => new Date(e.allDay ? e.end.slice(0, 10) + 'T00:00:00' : e.end).getTime() > Date.now()).sort((a, b) => a.start.localeCompare(b.start));
  const upcoming = future[0];
  const nextPrompt = pending.length ? `Ayudame a planificar el siguiente paso para: ${pending[0].title}.` : 'Ayudame a organizar mi próximo bloque de trabajo.';
  function moveMonth(direction: number) {
    const next = new Date(month.getFullYear(), month.getMonth() + direction, 1);
    setMonth(next); setSelected(dateKey(next));
  }

  return <div className="orbita-grid">
    <section className="card orbit-calendar" aria-label="Mini calendario">
      <div className="orbit-card-head"><h2>Tu calendario</h2><span className="orbit-caption">{props.privateMode ? props.calendarConnected ? 'Google Calendar' : 'Sin conectar' : 'Vista de ejemplo'}</span></div>
      {future.length > 0 && <div className="upcoming-list">
        <span className="orbit-caption">Próximos eventos</span>
        {future.slice(0,3).map(e=>{
          const start = new Date(e.allDay ? e.start.slice(0,10)+'T12:00:00' : e.start);
          return <button className="orbit-mini-event" key={e.id} onClick={()=>props.onAgenda(dateKey(start))}>
            <time>{start.toLocaleDateString('es-AR',{day:'numeric',month:'short'})} · {e.allDay?'Todo el día':time(e.start)}</time>
            <span>{e.title}</span><span aria-hidden="true">↗</span>
          </button>
        })}
      </div>}
      <div className="orbit-month-heading">
        <span>{month.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}</span>
        <div className="row-flex"><button className="icon-btn" aria-label="Mes anterior" onClick={() => moveMonth(-1)}>‹</button><button className="icon-btn" aria-label="Mes siguiente" onClick={() => moveMonth(1)}>›</button></div>
      </div>
      <div className="orbit-month" key={dateKey(month)} role="group" aria-label="Días del mes">
        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span className="orbit-weekday" key={'w' + i}>{d}</span>)}
        {Array.from({ length: offset }, (_, i) => <span aria-hidden="true" key={'s' + i} />)}
        {Array.from({ length: days }, (_, i) => {
          const date = new Date(month.getFullYear(), month.getMonth(), i + 1), key = dateKey(date);
          const hasEvents = props.events.some(e => (e.allDay ? e.start.slice(0, 10) : dateKey(new Date(e.start))) === key);
          return <button className={`orbit-date ${selected === key ? 'selected' : ''} ${hasEvents ? 'has-events' : ''}`} key={key} aria-pressed={selected === key} aria-current={key === dateKey(new Date()) ? 'date' : undefined} aria-label={date.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }) + (hasEvents ? ', con eventos' : '')} onClick={() => setSelected(key)}>{i + 1}</button>;
        })}
      </div>
      <div className="orbit-day-events" aria-live="polite" key={selected}>
        {selectedEvents.length ? selectedEvents.map(e => <button className="orbit-mini-event" key={e.id} onClick={() => props.onAgenda(selected)}><time>{e.allDay ? 'Todo el día' : time(e.start)}</time><span>{e.title}<small>{e.location || 'Google Calendar'}</small></span><span aria-hidden="true">↗</span></button>) : <div className="orbit-calendar-empty">{props.privateMode && !props.calendarConnected ? <button className="link" onClick={props.onConnect}>Conectá Google para traer tu agenda →</button> : 'Sin eventos cargados para este día.'}</div>}
      </div>
      <button className="orbit-card-link" onClick={() => props.onAgenda(selected)}>Abrir agenda <span aria-hidden="true">↗</span></button>
    </section>

    <section className="card orbit-gmail" aria-label="Mini Gmail">
      <div className="orbit-card-head"><h2 className="provider-title"><img src="/brands/gmail.png" width="25" height="25" alt="" />Gmail</h2><span className="orbit-caption">{props.privateMode ? props.gmailConnected ? 'Conectado' : 'Sin conectar' : 'Vista de ejemplo'}</span></div>
      <label className="orbit-gmail-search"><span aria-hidden="true">⌕</span><input value={mailSearch} onChange={e => setMailSearch(e.target.value)} aria-label="Buscar en los correos cargados" placeholder="Buscar en tu correo" /></label>
      <div className="orbit-mail-tabs" aria-label="Filtro de correo"><button aria-pressed={!onlyUnread} className={!onlyUnread ? 'active' : ''} onClick={() => setOnlyUnread(false)}>Principal</button><button aria-pressed={onlyUnread} className={onlyUnread ? 'active' : ''} onClick={() => setOnlyUnread(true)}>Sin leer <span>{props.mail.filter(m => m.unread).length}</span></button></div>
      <div className="orbit-mail-list">
        {filteredMail.length ? filteredMail.slice(0, 6).map(m => <button className={`orbit-mail-item ${m.unread ? 'unread' : ''}`} key={m.id} onClick={() => props.onMail(m.id)}><span className="orbit-mail-dot" aria-label={m.unread ? 'Sin leer' : 'Leído'} /><span><span className="orbit-mail-from">{m.fromName}</span><span className="orbit-mail-subject">{m.subject}</span><span className="orbit-mail-snippet">{m.snippet}</span></span><time>{m.date ? new Date(m.date).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : ''}</time></button>) : <div className="orbit-mail-empty">{props.privateMode && !props.gmailConnected ? 'Tu correo aparece acá cuando conectás Gmail.' : 'No hay correos para este filtro.'}</div>}
      </div>
      <div className="orbit-gmail-foot"><span>{props.privateMode ? 'Tu bandeja, en tu espacio.' : 'Mensajes ficticios de la demo.'}</span><button className="btn" onClick={props.privateMode && props.gmailConnected ? () => props.onMail('') : props.onConnect}>{props.privateMode && props.gmailConnected ? 'Abrir bandeja ↗' : 'Conectar Gmail'}</button></div>
    </section>

    <section className="card orbit-people">
      <div className="orbit-card-head"><h2>Personas cerca</h2><button className="link" onClick={props.onTeam}>Ver equipo ↗</button></div>
      <p className="orbit-caption">Tu círculo de trabajo, a partir de tus reuniones.</p>
      {props.people.length ? <><div className="orbit-avatars">{props.people.slice(0, 5).map(p => <button className={`orbit-person ${p.email === selectedPerson ? 'selected' : ''}`} key={p.email} aria-label={`Ver a ${p.name}`} aria-pressed={p.email === selectedPerson} onClick={() => setSelectedPerson(p.email)}>{initials(p.name)}</button>)}</div><div className="orbit-person-list">{(person ? [person] : props.people.slice(0, 2)).map(p => <button className="orbit-person-note" onClick={props.onTeam} key={p.email}><span>{p.name}<small>{p.next}</small></span><span className="orbit-caption">{p.count} {p.count === 1 ? 'reunión' : 'reuniones'}</span></button>)}</div></> : <div className="orbit-soft-note">{props.privateMode && !props.calendarConnected ? 'Conectá tu calendario para ver a las personas con las que trabajás.' : 'Cuando tengas invitados en tus reuniones, aparecerán acá.'}</div>}
      {upcoming && <p className="orbit-next-meeting">Próxima reunión · {time(upcoming.start)} · {upcoming.title}</p>}
    </section>

    <section className="card orbit-next-step">
      <div className="orbit-card-head"><div className="provider-title"><span className="orb" aria-hidden="true"><i /></span><h2>El siguiente paso</h2></div><span className="orbit-provider">{props.aiConnected && <img src={`/brands/${props.provider || 'gemini'}.svg`} width="20" height="20" alt={props.provider || 'IA'} />}{props.aiConnected ? props.provider === 'openrouter' ? 'IA gratuita' : 'IA conectada' : 'Sin IA conectada'}</span></div>
      <div className="orbit-soft-note">{pending.length ? <>Podés empezar por <span>{pending[0].title.toLocaleLowerCase('es')}</span>. Dejemos lo demás ordenado para después.</> : 'Un poco de espacio para pensar. Tu asistente puede ayudarte a preparar lo que sigue.'}</div>
      <div className="orbit-task-list">{pending.slice(0, 2).map(t => <label key={t.id}><input type="checkbox" checked={false} onChange={() => props.onToggleTask(t.id)} /><span>{t.title}</span></label>)}</div>
      <div className="orbit-next-actions"><button className="btn primary" onClick={() => props.onAssistant(nextPrompt)}>{props.aiConnected ? 'Pensarlo con mi asistente' : 'Conectar mi asistente'}</button><span className="orbit-caption">{props.aiConnected ? props.model : 'Elegís tu proveedor y tu modelo.'}</span></div>
    </section>
  </div>;
}
