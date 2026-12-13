import Anthropic from "@anthropic-ai/sdk";
import { baseUrlFor } from "@/lib/userKeys";

// Proveedor Claude (Anthropic) para el chat de MarTwin.
// La clave llega por pedido (la carga el usuario en "Claves") o, si no, del servidor.

export const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";

export type ClaudeFile = {
  name: string;
  type: string;
  dataUrl: string;
};

type ClaudeContent = Anthropic.Beta.Messages.BetaContentBlockParam;

function splitDataUrl(dataUrl: string) {
  const match = /^data:([^;]+);base64,([\s\S]*)$/.exec(dataUrl || "");
  return match ? { mediaType: match[1], data: match[2].replace(/\s/g, "") } : null;
}

function fileToContent(file: ClaudeFile): ClaudeContent | null {
  const parsed = splitDataUrl(file.dataUrl);
  if (!parsed) return null;

  if (/^image\/(png|jpe?g|gif|webp)$/i.test(parsed.mediaType)) {
    return {
      type: "image",
      source: {
        type: "base64",
        media_type: parsed.mediaType.toLowerCase().replace("jpg", "jpeg") as
          | "image/png"
          | "image/jpeg"
          | "image/gif"
          | "image/webp",
        data: parsed.data,
      },
    };
  }

  if (parsed.mediaType === "application/pdf") {
    return {
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: parsed.data },
    };
  }

  return null;
}

export async function createClaudeText({
  apiKey,
  model,
  systemPrompt,
  userPrompt,
  uploadedFiles,
  maxOutputTokens,
}: {
  apiKey: string;
  model?: string;
  systemPrompt: string;
  userPrompt: string;
  uploadedFiles: ClaudeFile[];
  maxOutputTokens: number;
}): Promise<string> {
  if (!apiKey) {
    throw new Error("Missing ANTHROPIC_API_KEY");
  }

  const client = new Anthropic({ apiKey, baseURL: baseUrlFor("anthropic", apiKey) });

  const content: ClaudeContent[] = [
    ...uploadedFiles.map(fileToContent).filter((part): part is ClaudeContent => part !== null),
    { type: "text", text: userPrompt },
  ];

  // Streaming para no cortar respuestas largas; finalMessage() junta el resultado.
  // fallbacks "default": si el modelo declina por política, la API reintenta con otro modelo.
  const stream = client.beta.messages.stream({
    model: model || DEFAULT_CLAUDE_MODEL,
    max_tokens: Math.max(maxOutputTokens, 16000),
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: systemPrompt,
    messages: [{ role: "user", content }],
  });

  const message = await stream.finalMessage();

  if (message.stop_reason === "refusal") {
    return "Claude no pudo responder este pedido. Probá reformularlo o elegir otro modelo en Claves.";
  }

  const text = message.content
    .map((block) => (block.type === "text" ? block.text : ""))
    .join("")
    .trim();

  if (!text) {
    throw new Error("ANTHROPIC_EMPTY_RESPONSE");
  }

  return text;
}
