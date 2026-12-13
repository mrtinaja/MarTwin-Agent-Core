import { ownerId } from '../../../lib/auth';
import { googleAccess } from '../../../lib/google';
import { api, HttpError } from '../../../lib/http';
export function GET(req: Request) { return api(async () => {
  const owner = await ownerId(); if (!owner) throw new HttpError(401, 'Ingresá a tu cuenta.');
  const type = new URL(req.url).searchParams.get('type');
  const access = await googleAccess(owner);
  const url = type === 'calendar' ? 'https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=8&singleEvents=true&orderBy=startTime&timeMin=' + encodeURIComponent(new Date().toISOString()) : 'https://www.googleapis.com/drive/v3/files?pageSize=10&fields=files(id,name,mimeType,webViewLink)&q=trashed%3Dfalse';
  const response = await fetch(url, { headers: { Authorization: 'Bearer ' + access }, cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new HttpError(409, 'Conectá los permisos de Google o habilitá la API correspondiente.');
  const data = await response.json();
  return Response.json(type === 'calendar' ? { items: data.items?.map((e: { id: string; summary?: string; start?: {dateTime?: string; date?: string} }) => ({ id: e.id, title: e.summary || 'Sin título', detail: e.start?.dateTime || e.start?.date })) || [] } : { items: data.files?.map((f: {id:string;name:string;mimeType:string}) => ({ id:f.id,title:f.name,detail:f.mimeType })) || [] }, { headers: { 'Cache-Control': 'no-store' } });
}); }
