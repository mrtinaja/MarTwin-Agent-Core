"use client";

import { useEffect, useState } from "react";
import { signIn, signOut, useSession } from "next-auth/react";
import { CheckCircle2, ExternalLink, KeyRound, Loader2, Trash2, XCircle, Zap } from "lucide-react";
import {
  ClientKeys,
  EMPTY_KEYS,
  clearKeys,
  finishOpenRouterConnect,
  loadKeys,
  saveKeys,
  startOpenRouterConnect,
} from "@/lib/clientKeys";

type ProviderId = "anthropic" | "openai" | "gemini" | "openrouter";

const PROVIDERS: {
  id: ProviderId;
  name: string;
  hint: string;
  createUrl: string;
  placeholder: string;
}[] = [
  {
    id: "openrouter",
    name: "OpenRouter",
    hint: "Una sola cuenta para Claude, GPT, Gemini, Llama y más. Se conecta con un clic, sin copiar claves.",
    createUrl: "https://openrouter.ai/settings/keys",
    placeholder: "sk-or-...",
  },
  {
    id: "anthropic",
    name: "Claude (Anthropic)",
    hint: "Clave de la consola de Anthropic.",
    createUrl: "https://console.anthropic.com/settings/keys",
    placeholder: "sk-ant-...",
  },
  {
    id: "openai",
    name: "OpenAI",
    hint: "Clave de la plataforma de OpenAI.",
    createUrl: "https://platform.openai.com/api-keys",
    placeholder: "sk-...",
  },
  {
    id: "gemini",
    name: "Gemini (Google AI Studio)",
    hint: "Clave gratuita de Google AI Studio.",
    createUrl: "https://aistudio.google.com/apikey",
    placeholder: "AIza...",
  },
];

type TestState = { status: "idle" | "testing" | "ok" | "error"; message?: string; models?: string[] };

function maskEnd(value: string) {
  return value ? `…${value.slice(-4)}` : "";
}

function folderIdFrom(value: string) {
  const text = value.trim();
  const match = /folders\/([A-Za-z0-9_-]+)/.exec(text) || /[?&]id=([A-Za-z0-9_-]+)/.exec(text);
  return match ? match[1] : text;
}

export default function ClavesPage() {
  const { data: session, status } = useSession();
  const [keys, setKeys] = useState<ClientKeys>(EMPTY_KEYS);
  const [loaded, setLoaded] = useState(false);
  const [tests, setTests] = useState<Partial<Record<ProviderId, TestState>>>({});
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setKeys(loadKeys());
    setLoaded(true);

    // Vuelta de OpenRouter con ?code=...
    const code = new URLSearchParams(window.location.search).get("code");
    if (code) {
      window.history.replaceState(null, "", "/claves");
      setNotice("Conectando con OpenRouter…");
      finishOpenRouterConnect(code)
        .then((key) => {
          const next = { ...loadKeys(), openrouter: key, aiProvider: "openrouter" };
          saveKeys(next);
          setKeys(next);
          setNotice("OpenRouter conectado. Ya podés usar el chat.");
          void testKey("openrouter", key);
        })
        .catch((error: Error) => setNotice(error.message));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function update(patch: Partial<ClientKeys>) {
    setKeys((prev) => {
      const next = { ...prev, ...patch };
      saveKeys(next);
      return next;
    });
  }

  async function testKey(provider: ProviderId, keyOverride?: string) {
    const key = keyOverride ?? keys[provider];
    setTests((prev) => ({ ...prev, [provider]: { status: "testing" } }));
    try {
      const response = await fetch("/api/keys/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, key }),
      });
      const data = (await response.json()) as { ok: boolean; models: string[]; error?: string };
      setTests((prev) => ({
        ...prev,
        [provider]: data.ok
          ? { status: "ok", message: `Funciona: ${data.models.length} modelos disponibles.`, models: data.models }
          : { status: "error", message: data.error || "La clave no funcionó." },
      }));
    } catch {
      setTests((prev) => ({ ...prev, [provider]: { status: "error", message: "No se pudo probar la clave." } }));
    }
  }

  const activeProvider = (keys.aiProvider || "") as ProviderId | "";
  const modelOptions = activeProvider ? tests[activeProvider]?.models || [] : [];

  if (!loaded) return null;

  return (
    <div className="min-h-screen bg-[#f1ecfa] p-4 text-[#1e1248] dark:bg-[#070511] dark:text-white sm:p-6 md:p-10">
      <header className="mb-6 rounded-2xl border border-[#1e1248]/10 bg-[#fbf9ff] p-5 shadow-sm dark:border-white/10 dark:bg-[#0f0a24] sm:p-6">
        <h1 className="flex items-center gap-2 text-2xl font-normal tracking-tight">
          <KeyRound className="text-[#e50051]" size={22} /> Claves
        </h1>
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
          Conectá tus cuentas para usar MarTwin con tu propia IA. Las claves se guardan solo en este
          navegador y viajan con cada pedido; el servidor no las guarda. Si no cargás ninguna, se usan las
          del servidor (si las hay).
        </p>
        {notice && (
          <p className="mt-3 rounded-xl bg-[#e50051]/10 px-3 py-2 text-sm text-[#e50051]" role="status">
            {notice}
          </p>
        )}
      </header>

      {/* GOOGLE */}
      <section className="mb-6 rounded-2xl border border-[#1e1248]/10 bg-[#fbf9ff] p-5 shadow-sm dark:border-white/10 dark:bg-[#0f0a24] sm:p-6">
        <h2 className="text-lg font-normal">Google: Gmail, Drive y Calendar</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          No hace falta ninguna clave: entrá con tu cuenta de Google y MarTwin usa tus datos con tu permiso.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {status === "authenticated" ? (
            <>
              <span className="flex items-center gap-2 text-sm">
                <CheckCircle2 size={16} className="text-green-600" /> Conectado como {session?.user?.email}
              </span>
              <button
                onClick={() => signOut()}
                className="rounded-xl border border-[#1e1248]/15 px-4 py-2 text-sm hover:border-[#e50051] dark:border-white/15"
              >
                Salir
              </button>
            </>
          ) : (
            <button
              onClick={() => signIn("google", { callbackUrl: "/claves" })}
              className="rounded-xl bg-[#1e1248] px-4 py-2 text-sm text-white hover:bg-[#e50051]"
            >
              Entrar con Google
            </button>
          )}
        </div>
        <label className="mt-5 block text-sm" htmlFor="drive-folder">
          Carpeta de Drive para los documentos (opcional): pegá el link de la carpeta
        </label>
        <input
          id="drive-folder"
          value={keys.driveFolderId}
          onChange={(e) => update({ driveFolderId: folderIdFrom(e.target.value) })}
          placeholder="https://drive.google.com/drive/folders/..."
          className="mt-2 w-full rounded-xl border border-[#1e1248]/15 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-[#070511]"
        />
      </section>

      {/* IA */}
      <section className="mb-6 rounded-2xl border border-[#1e1248]/10 bg-[#fbf9ff] p-5 shadow-sm dark:border-white/10 dark:bg-[#0f0a24] sm:p-6">
        <h2 className="text-lg font-normal">Inteligencia artificial</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm" htmlFor="ai-provider">
              ¿Con cuál querés chatear?
            </label>
            <select
              id="ai-provider"
              value={keys.aiProvider}
              onChange={(e) => update({ aiProvider: e.target.value, aiModel: "" })}
              className="mt-2 w-full rounded-xl border border-[#1e1248]/15 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-[#070511]"
            >
              <option value="">Automático (la primera clave que tengas)</option>
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm" htmlFor="ai-model">
              Modelo
            </label>
            <input
              id="ai-model"
              list="ai-model-options"
              value={keys.aiModel}
              onChange={(e) => update({ aiModel: e.target.value.trim() })}
              disabled={!activeProvider}
              placeholder={activeProvider ? "El recomendado (o elegí de la lista)" : "Elegí un proveedor primero"}
              className="mt-2 w-full rounded-xl border border-[#1e1248]/15 bg-white px-3 py-2 text-sm disabled:opacity-50 dark:border-white/15 dark:bg-[#070511]"
            />
            <datalist id="ai-model-options">
              {modelOptions.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
            {activeProvider && modelOptions.length === 0 && (
              <p className="mt-1 text-xs text-gray-400">Tocá “Probar” en su clave para ver la lista de modelos.</p>
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {PROVIDERS.map((p) => {
            const test = tests[p.id];
            return (
              <div key={p.id} className="rounded-xl border border-[#1e1248]/10 p-4 dark:border-white/10">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-normal">{p.name}</h3>
                  <a
                    href={p.createUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex shrink-0 items-center gap-1 text-xs text-[#e50051] hover:underline"
                  >
                    Crear clave <ExternalLink size={12} />
                  </a>
                </div>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{p.hint}</p>

                {p.id === "openrouter" && (
                  <button
                    onClick={() => void startOpenRouterConnect()}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#e50051] px-4 py-2 text-sm text-white hover:opacity-90"
                  >
                    <Zap size={14} /> {keys.openrouter ? "Volver a conectar" : "Conectar con OpenRouter"}
                  </button>
                )}

                <div className="mt-3 flex gap-2">
                  <input
                    type="password"
                    autoComplete="off"
                    aria-label={`Clave de ${p.name}`}
                    value={keys[p.id]}
                    onChange={(e) => update({ [p.id]: e.target.value.trim() } as Partial<ClientKeys>)}
                    placeholder={keys[p.id] ? maskEnd(keys[p.id]) : p.placeholder}
                    className="min-w-0 flex-1 rounded-xl border border-[#1e1248]/15 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-[#070511]"
                  />
                  <button
                    onClick={() => void testKey(p.id)}
                    disabled={!keys[p.id] || test?.status === "testing"}
                    className="rounded-xl border border-[#1e1248]/15 px-3 py-2 text-sm hover:border-[#e50051] disabled:opacity-40 dark:border-white/15"
                  >
                    {test?.status === "testing" ? <Loader2 size={14} className="animate-spin" /> : "Probar"}
                  </button>
                </div>

                {test?.status === "ok" && (
                  <p className="mt-2 flex items-center gap-1 text-xs text-green-600">
                    <CheckCircle2 size={12} /> {test.message}
                  </p>
                )}
                {test?.status === "error" && (
                  <p className="mt-2 flex items-center gap-1 text-xs text-red-500">
                    <XCircle size={12} /> {test.message}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <button
        onClick={() => {
          clearKeys();
          setKeys({ ...EMPTY_KEYS });
          setTests({});
          setNotice("Se borraron todas las claves de este navegador.");
        }}
        className="flex items-center gap-2 rounded-xl border border-red-300 px-4 py-2 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"
      >
        <Trash2 size={14} /> Borrar todas las claves de este navegador
      </button>
    </div>
  );
}
