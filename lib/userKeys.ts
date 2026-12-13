import { AsyncLocalStorage } from "node:async_hooks";

// Claves que cada usuario carga en el front (pantalla "Claves").
// Viajan en cabeceras de cada pedido a /api y no se guardan en el servidor.
// Si el usuario no cargó una, se usa la del servidor (variables de entorno).

export const USER_KEY_HEADERS = {
  aiProvider: "x-martwin-ai-provider",
  aiModel: "x-martwin-ai-model",
  anthropic: "x-martwin-anthropic-key",
  openai: "x-martwin-openai-key",
  gemini: "x-martwin-gemini-key",
  openrouter: "x-martwin-openrouter-key",
  driveFolderId: "x-martwin-drive-folder",
} as const;

export type UserKeys = {
  aiProvider: string;
  aiModel: string;
  anthropic: string;
  openai: string;
  gemini: string;
  openrouter: string;
  driveFolderId: string;
};

function clean(value: string | null | undefined) {
  return (value || "").trim().replace(/^["']|["']$/g, "");
}

export function envKeys(): UserKeys {
  return {
    aiProvider: clean(process.env.AI_PROVIDER).toLowerCase() || "openai",
    aiModel: "",
    anthropic: clean(process.env.ANTHROPIC_API_KEY),
    openai: clean(process.env.OPENAI_API_KEY),
    gemini: clean(process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY),
    openrouter: clean(process.env.OPENROUTER_API_KEY),
    driveFolderId: clean(process.env.GOOGLE_DRIVE_FOLDER_ID),
  };
}

export function readUserKeys(req: Request): UserKeys {
  const fallback = envKeys();
  const header = (name: string) => clean(req.headers.get(name));

  const keys: UserKeys = {
    aiProvider: header(USER_KEY_HEADERS.aiProvider).toLowerCase(),
    aiModel: header(USER_KEY_HEADERS.aiModel),
    anthropic: header(USER_KEY_HEADERS.anthropic),
    openai: header(USER_KEY_HEADERS.openai),
    gemini: header(USER_KEY_HEADERS.gemini),
    openrouter: header(USER_KEY_HEADERS.openrouter),
    driveFolderId: header(USER_KEY_HEADERS.driveFolderId),
  };

  // Si el usuario no eligió proveedor, se usa el primero que tenga clave propia.
  if (!keys.aiProvider) {
    keys.aiProvider = keys.anthropic
      ? "anthropic"
      : keys.openai
      ? "openai"
      : keys.gemini
        ? "gemini"
        : keys.openrouter
          ? "openrouter"
          : fallback.aiProvider;
  }

  return {
    aiProvider: keys.aiProvider,
    aiModel: keys.aiModel,
    anthropic: keys.anthropic || fallback.anthropic,
    openai: keys.openai || fallback.openai,
    gemini: keys.gemini || fallback.gemini,
    openrouter: keys.openrouter || fallback.openrouter,
    driveFolderId: keys.driveFolderId || fallback.driveFolderId,
  };
}

// Las claves del pedido en curso, para código que no recibe el Request.
const requestKeys = new AsyncLocalStorage<UserKeys>();

export function runWithUserKeys<T>(req: Request, fn: () => T): T {
  return requestKeys.run(readUserKeys(req), fn);
}

export function currentKeys(): UserKeys {
  return requestKeys.getStore() || envKeys();
}

// Netlify agrega ANTHROPIC_BASE_URL / OPENAI_BASE_URL para su AI Gateway, y los SDK las toman solos.
// Esa ruta solo sirve con la clave del servidor; con la clave del usuario se va a la API oficial.
const OFFICIAL_BASE_URLS = {
  anthropic: "https://api.anthropic.com",
  openai: "https://api.openai.com/v1",
} as const;

export function baseUrlFor(provider: keyof typeof OFFICIAL_BASE_URLS, key: string): string | undefined {
  const serverKey = provider === "anthropic" ? envKeys().anthropic : envKeys().openai;
  return key && key === serverKey ? undefined : OFFICIAL_BASE_URLS[provider];
}
