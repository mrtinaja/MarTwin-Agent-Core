import { z } from 'zod';
import { ownerId } from '../../../lib/auth';
import { googleJson } from '../../../lib/google';
import { api, body, HttpError, sameOrigin } from '../../../lib/http';

type DriveFile = { id: string; name: string; mimeType: string; webViewLink?: string; modifiedTime?: string; owners?: { displayName?: string; emailAddress?: string }[] };
type CalendarEvent = { calendarName?: string; calendarColor?: string; iCalUID?: string; id: string; summary?: string; description?: string; location?: string; hangoutLink?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string }; attendees?: { email?: string; displayName?: string; responseStatus?: string }[] };
type GmailMessage = { id: string; threadId: string; labelIds?: string[]; snippet?: string; internalDate?: string; payload?: { headers?: { name?: string; value?: string }[] } };

function header(message: GmailMessage, name: string) {
  return message.payload?.headers?.find(h => h.name?.toLowerCase() === name.toLowerCase())?.value || '';
}

function sender(value: string) {
  const match = value.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>/);
  if (match) return { name: match[1].trim() || match[2], email: match[2].trim() };
  return { name: value.replace(/[<>]/g, '').trim(), email: value.replace(/[<>]/g, '').trim() };
}

export function GET(req: Request) {
  return api(async () => {
    const owner = await ownerId(); if (!owner) throw new HttpError(401, 'Ingresá a tu cuenta.');
    const params = new URL(req.url).searchParams;
    const type = params.get('type') || 'drive';

    if (type === 'calendar') {
      const days = Math.min(60, Math.max(1, Number(params.get('days')) || 14));
      const from = new Date(); from.setHours(0, 0, 0, 0);
      const to = new Date(from); to.setDate(to.getDate() + days);
      from.setUTCDate(from.getUTCDate() - 32);
      const base = 'https://www.googleapis.com/calendar/v3';
      const calendars = new Map([['primary', { name: 'Principal', color: '#4285f4' }]]);
      let warning = '';
      try {
        let pageToken = '';
        do {
          const query = new URLSearchParams({ maxResults: '250', fields: 'nextPageToken,items(id,selected,primary,accessRole,summary,summaryOverride,backgroundColor)' });
          if (pageToken) query.set('pageToken', pageToken);
          const list = await googleJson<{ nextPageToken?: string; items?: { id: string; selected?: boolean; primary?: boolean; accessRole?: string; summary?: string; summaryOverride?: string; backgroundColor?: string }[] }>(owner, base + '/users/me/calendarList?' + query);
          for (const cal of list.items || []) {
            if ((!cal.selected && !cal.primary) || cal.accessRole === 'freeBusyReader') continue;
            calendars.set(cal.primary ? 'primary' : cal.id, {
              name: cal.summaryOverride || (cal.primary ? 'Principal' : cal.summary) || 'Calendario',
              color: cal.backgroundColor || '#4285f4'
            });
          }
          pageToken = list.nextPageToken || '';
        } while (pageToken);
      } catch {
        warning = 'No se pudo leer la lista de calendarios. Volvé a autorizar Google desde Ajustes.';
      }
      async function readCalendar(id: string) {
        const events: CalendarEvent[] = [];
        const query = new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', maxResults: '2500',
          timeMin: from.toISOString(), timeMax: to.toISOString() });
        do {
          const page = await googleJson<{ items?: CalendarEvent[]; nextPageToken?: string }>(owner!, base + '/calendars/' + encodeURIComponent(id) + '/events?' + query);
          events.push(...(page.items || []));
          if (!page.nextPageToken) break;
          query.set('pageToken', page.nextPageToken);
        } while (true);
        return events;
      }
      const unique = new Map<string, CalendarEvent>();
      const ids = [...calendars.keys()];
      for (let i = 0; i < ids.length; i += 5) {
        const batch = ids.slice(i, i + 5);
        const results = await Promise.allSettled(batch.map(readCalendar));
        results.forEach((result, index) => {
          if (result.status === 'rejected') {
            if (batch[index] === 'primary') throw result.reason;
            warning = 'No se pudieron cargar todos los calendarios de Google.';
            return;
          }
          for (const event of result.value) {
            const key = JSON.stringify([event.iCalUID || event.id, event.start?.dateTime || event.start?.date]);
            const source = calendars.get(batch[index])!;
            if (!unique.has(key)) unique.set(key, { ...event, calendarName: source.name, calendarColor: source.color });
          }
        });
      }
      const items = [...unique.values()].map(e => ({
        id: e.id, calendarName: e.calendarName, calendarColor: e.calendarColor,
        title: e.summary || 'Sin título',
        start: e.start?.dateTime || e.start?.date || '',
        end: e.end?.dateTime || e.end?.date || '',
        allDay: Boolean(e.start?.date && !e.start?.dateTime),
        location: e.location || '',
        join: e.hangoutLink || '',
        description: e.description || '',
        attendees: (e.attendees || []).filter(a => a.email).map(a => ({ email: a.email!, name: a.displayName || a.email! }))
      }));
      return Response.json({ items, warning }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (type === 'gmail') {
      const list = await googleJson<{ messages?: { id: string; threadId: string }[] }>(owner, 'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=12&q=' + encodeURIComponent('in:inbox'));
      const messages = await Promise.all((list.messages || []).map(m =>
        googleJson<GmailMessage>(owner, `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`)
          .catch(() => null)
      ));
      const items = messages.filter((m): m is GmailMessage => Boolean(m)).map(m => {
        const from = sender(header(m, 'From'));
        const date = header(m, 'Date');
        const parsed = date ? new Date(date) : new Date(Number(m.internalDate || Date.now()));
        return {
          id: m.id, threadId: m.threadId,
          from: from.email, fromName: from.name,
          subject: header(m, 'Subject') || '(sin asunto)',
          snippet: m.snippet || '',
          date: Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString(),
          unread: (m.labelIds || []).includes('UNREAD')
        };
      });
      return Response.json({ items }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const data = await googleJson<{ files?: DriveFile[] }>(owner, 'https://www.googleapis.com/drive/v3/files?pageSize=12&orderBy=modifiedTime%20desc&fields=files(id,name,mimeType,webViewLink,modifiedTime,owners(displayName,emailAddress))&q=' + encodeURIComponent('trashed=false'));
    const items = (data.files || []).map(f => ({
      id: f.id, title: f.name, mime: f.mimeType,
      modified: f.modifiedTime || '', link: f.webViewLink || '',
      owner: f.owners?.[0]?.displayName || f.owners?.[0]?.emailAddress || ''
    }));
    return Response.json({ items }, { headers: { 'Cache-Control': 'no-store' } });
  });
}

const sendSchema = z.object({
  action: z.literal('sendMail'),
  to: z.string().trim().email().max(200),
  subject: z.string().trim().min(1).max(200),
  text: z.string().trim().min(1).max(20000)
});

const eventSchema = z.object({
  action: z.literal('createEvent'),
  title: z.string().trim().min(1).max(200),
  start: z.string().trim().min(10).max(40),
  end: z.string().trim().min(10).max(40),
  description: z.string().trim().max(5000).optional(),
  attendees: z.array(z.string().trim().email().max(200)).max(20).optional()
});

export function POST(req: Request) {
  return api(async () => {
    sameOrigin(req);
    const owner = await ownerId(); if (!owner) throw new HttpError(401, 'Ingresá a tu cuenta.');
    const parsed = z.union([sendSchema, eventSchema]).safeParse(await body(req, 30000));
    if (!parsed.success) throw new HttpError(400, 'Revisá los datos enviados.');

    if (parsed.data.action === 'sendMail') {
      const { to, subject, text } = parsed.data;
      const mime = [
        'To: ' + to,
        'Subject: =?UTF-8?B?' + Buffer.from(subject, 'utf8').toString('base64') + '?=',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset="UTF-8"',
        'Content-Transfer-Encoding: base64',
        '',
        Buffer.from(text, 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n')
      ].join('\r\n');
      const raw = Buffer.from(mime, 'utf8').toString('base64url');
      const result = await googleJson<{ id: string }>(owner, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ raw })
      });
      return Response.json({ ok: true, id: result.id });
    }

    const { title, start, end, description, attendees } = parsed.data;
    const starts = new Date(start), ends = new Date(end);
    if (Number.isNaN(starts.getTime()) || Number.isNaN(ends.getTime()) || ends <= starts) throw new HttpError(400, 'La fecha de fin tiene que ser posterior al inicio.');
    const result = await googleJson<{ id: string }>(owner, 'https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=all', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: title,
        description: description || undefined,
        start: { dateTime: starts.toISOString() },
        end: { dateTime: ends.toISOString() },
        attendees: (attendees || []).map(email => ({ email }))
      })
    });
    return Response.json({ ok: true, id: result.id });
  });
}
