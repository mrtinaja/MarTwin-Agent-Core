import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Prueba una clave de IA y devuelve los modelos que habilita.
// La clave no se guarda: solo se usa para esta consulta.

type TestResult = { ok: boolean; models: string[]; error?: string };

async function listJson(url: string, headers: Record<string, string> = {}) {
  const response = await fetch(url, { headers, cache: "no-store" });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data?.error?.message || data?.error || `HTTP ${response.status}`;
    throw new Error(typeof message === "string" ? message : `HTTP ${response.status}`);
  }
  return data;
}

async function testProvider(provider: string, key: string): Promise<TestResult> {
  switch (provider) {
    case "anthropic": {
      const client = new Anthropic({ apiKey: key, baseURL: "https://api.anthropic.com" });
      const models: string[] = [];
      for await (const model of client.models.list()) {
        models.push(model.id);
      }
      return { ok: true, models };
    }
    case "openai": {
      const data = await listJson("https://api.openai.com/v1/models", {
        Authorization: `Bearer ${key}`,
      });
      const models = (data?.data || [])
        .map((m: { id: string }) => m.id)
        .filter((id: string) => /^(gpt|o\d|chatgpt)/.test(id))
        .sort();
      return { ok: true, models };
    }
    case "gemini": {
      const data = await listJson(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}&pageSize=200`
      );
      const models = (data?.models || [])
        .filter((m: { supportedGenerationMethods?: string[] }) =>
          m.supportedGenerationMethods?.includes("generateContent")
        )
        .map((m: { name: string }) => m.name.replace(/^models\//, ""));
      return { ok: true, models };
    }
    case "openrouter": {
      await listJson("https://openrouter.ai/api/v1/key", { Authorization: `Bearer ${key}` });
      const data = await listJson("https://openrouter.ai/api/v1/models");
      const models = (data?.data || []).map((m: { id: string }) => m.id);
      return { ok: true, models };
    }
    default:
      return { ok: false, models: [], error: `Proveedor desconocido: ${provider}` };
  }
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { provider?: string; key?: string };
  const provider = (body.provider || "").trim().toLowerCase();
  const key = (body.key || "").trim();

  if (!key) {
    return NextResponse.json({ ok: false, models: [], error: "Pegá una clave primero." }, { status: 400 });
  }

  try {
    return NextResponse.json(await testProvider(provider, key));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error inesperado.";
    return NextResponse.json({ ok: false, models: [], error: `La clave no funcionó: ${message}` }, { status: 200 });
  }
}
