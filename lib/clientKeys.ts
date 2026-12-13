"use client";

// Claves que el usuario carga en la pantalla "Claves".
// Se guardan solo en este navegador (localStorage) y se mandan en cabeceras
// a la API de MarTwin; el servidor no las guarda.

export type ClientKeys = {
  aiProvider: string; // "" = automático
  aiModel: string;
  anthropic: string;
  openai: string;
  gemini: string;
  openrouter: string;
  driveFolderId: string;
};

export const EMPTY_KEYS: ClientKeys = {
  aiProvider: "",
  aiModel: "",
  anthropic: "",
  openai: "",
  gemini: "",
  openrouter: "",
  driveFolderId: "",
};

const STORAGE_KEY = "martwin-keys";

// Mismos nombres que lib/userKeys.ts (USER_KEY_HEADERS).
const HEADERS: Record<keyof ClientKeys, string> = {
  aiProvider: "x-martwin-ai-provider",
  aiModel: "x-martwin-ai-model",
  anthropic: "x-martwin-anthropic-key",
  openai: "x-martwin-openai-key",
  gemini: "x-martwin-gemini-key",
  openrouter: "x-martwin-openrouter-key",
  driveFolderId: "x-martwin-drive-folder",
};

export function loadKeys(): ClientKeys {
  if (typeof window === "undefined") return { ...EMPTY_KEYS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return { ...EMPTY_KEYS, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { ...EMPTY_KEYS };
  }
}

export function saveKeys(keys: ClientKeys) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
}

export function clearKeys() {
  window.localStorage.removeItem(STORAGE_KEY);
}

function isOwnApi(input: RequestInfo | URL): boolean {
  try {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.origin);
    return (
      url.origin === window.location.origin &&
      url.pathname.startsWith("/api/") &&
      !url.pathname.startsWith("/api/auth/")
    );
  } catch {
    return false;
  }
}

// Agrega las claves a cada fetch hacia /api de este mismo sitio.
export function installKeyHeaders() {
  if (typeof window === "undefined") return;
  const w = window as typeof window & { __martwinFetchPatched?: boolean };
  if (w.__martwinFetchPatched) return;
  w.__martwinFetchPatched = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (!isOwnApi(input)) return originalFetch(input, init);

    const keys = loadKeys();
    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));

    (Object.keys(HEADERS) as (keyof ClientKeys)[]).forEach((field) => {
      const value = keys[field]?.trim();
      if (value && !headers.has(HEADERS[field])) headers.set(HEADERS[field], value);
    });

    return originalFetch(input, { ...init, headers });
  };
}

// --- OpenRouter: conexión con un clic (OAuth PKCE) ---

const VERIFIER_KEY = "martwin-openrouter-verifier";

function base64Url(bytes: ArrayBuffer | Uint8Array) {
  const array = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let text = "";
  array.forEach((b) => (text += String.fromCharCode(b)));
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function startOpenRouterConnect() {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64Url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  sessionStorage.setItem(VERIFIER_KEY, verifier);

  const callback = `${window.location.origin}/claves`;
  const url = new URL("https://openrouter.ai/auth");
  url.searchParams.set("callback_url", callback);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  window.location.href = url.toString();
}

export async function finishOpenRouterConnect(code: string): Promise<string> {
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  if (!verifier) throw new Error("Se perdió el inicio de la conexión. Tocá Conectar de nuevo.");

  const response = await fetch("https://openrouter.ai/api/v1/auth/keys", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: "S256" }),
  });

  sessionStorage.removeItem(VERIFIER_KEY);

  if (!response.ok) throw new Error(`OpenRouter rechazó la conexión (${response.status}).`);
  const data = (await response.json()) as { key?: string };
  if (!data.key) throw new Error("OpenRouter no devolvió una clave.");
  return data.key;
}
