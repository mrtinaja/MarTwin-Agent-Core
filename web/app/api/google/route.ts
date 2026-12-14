import { z } from 'zod';
import { ownerId } from '../../../lib/auth';
import { googleJson } from '../../../lib/google';
import { api, body, HttpError, sameOrigin } from '../../../lib/http';

type DriveFile = { id: string; name: string; mimeType: string; webViewLink?: string; modifiedTime?: string; owners?: { displayName?: string; emailAddress?: string }[] };
type CalendarEvent = { id: string; summary?: string; description?: string; location?: string; hangoutLink?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string }; attendees?: { email?: string; displayName?: string; responseStatus?: string }[] };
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
      const url = 'https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=100'
        + '&timeMin=' + encodeURIComponent(from.toISOString()) + '&timeMax=' + encodeURIComponent(to.toISOString());
      const data = await googleJson<{ items?: CalendarEvent[] }>(owner, url);
      const items = (data.items || []).map(e => ({
        id: e.id,
        title: e.summary || 'Sin título',
        start: e.start?.dateTime || e.start?.date || '',
        end: e.end?.dateTime || e.end?.date || '',
        allDay: Boolean(e.start?.date && !e.start?.dateTime),
        location: e.location || '',
        join: e.hangoutLink || '',
        description: e.description || '',
        attendees: (e.attendees || []).filter(a => a.email).map(a => ({ email: a.email!, name: a.displayName || a.email! }))
      }));
      return Response.json({ items }, { headers: { 'Cache-Control': 'no-store' } });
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
