import { z } from 'zod';
import { ownerId } from '../../../lib/auth';
import { api, body, HttpError, sameOrigin } from '../../../lib/http';

const schema = z.object({
  provider: z.enum(['openai', 'gemini', 'anthropic']),
  secret: z.string().trim().min(15).max(500)
});

type Model = { id: string; label: string };

function sortModels(models: Model[]) {
  return models.sort((a, b) => a.id.localeCompare(b.id));
}

export function POST(req: Request) {
  return api(async () => {
    sameOrigin(req);
    const owner = await ownerId(); if (!owner) throw new HttpError(401, 'Ingresá a tu cuenta.');
    const parsed = schema.safeParse(await body(req, 2000));
    if (!parsed.success) throw new HttpError(400, 'Revisá proveedor y clave.');
    const { provider, secret } = parsed.data;

    if (provider === 'anthropic') {
      const response = await fetch('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': secret, 'anthropic-version': '2023-06-01' }, cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new HttpError(409, 'Claude rechazó la solicitud. Revisá la clave y los permisos de tu cuenta.');
      const data = await response.json() as { data?: { id: string; display_name: string }[] };
      return Response.json({ models: (data.data || []).map(m => ({ id: m.id, label: m.display_name || m.id })) }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (provider === 'openai') {
      const response = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: 'Bearer ' + secret }, cache: 'no-store', signal: AbortSignal.timeout(15000)
      });
      if (response.status === 401) throw new HttpError(409, 'OpenAI rechazó la clave. Revisala y volvé a intentar.');
      if (!response.ok) throw new HttpError(409, 'OpenAI no respondió. Reintentá en un minuto.');
      const data = await response.json().catch(() => null);
      const models = sortModels((Array.isArray(data?.data) ? data.data : [])
        .map((m: { id?: string }) => String(m?.id || ''))
        .filter((id: string) => /^(gpt|chatgpt|o\d)/i.test(id) && !/embedding|tts|whisper|dall-e|moderation|transcribe|image/i.test(id))
        .map((id: string) => ({ id, label: id })));
      return Response.json({ models }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=' + encodeURIComponent(secret), {
      cache: 'no-store', signal: AbortSignal.timeout(15000)
    });
    if (response.status === 400 || response.status === 403) throw new HttpError(409, 'Google rechazó la clave. Revisala en AI Studio y volvé a intentar.');
    if (!response.ok) throw new HttpError(409, 'Google no respondió. Reintentá en un minuto.');
    const data = await response.json().catch(() => null);
    const models = sortModels((Array.isArray(data?.models) ? data.models : [])
      .filter((m: { name?: string; supportedGenerationMethods?: string[] }) =>
        Array.isArray(m?.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m: { name?: string; displayName?: string }) => ({
        id: String(m?.name || '').replace(/^models\//, ''),
        label: String(m?.displayName || m?.name || '').replace(/^models\//, '')
      }))
      .filter((m: Model) => m.id && !/embedding|aqa|imagen|veo/i.test(m.id)));
    return Response.json({ models }, { headers: { 'Cache-Control': 'no-store' } });
  });
}
