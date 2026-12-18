// Modelos que se pueden usar con la conexión de OpenRouter. El gratuito es el predeterminado;
// los pagos se cobran del saldo que la persona cargue en OpenRouter y solo se usan si los elige.
export const FREE_MODEL = 'openrouter/free';
export const openRouterModels = [
  { id: FREE_MODEL, label: 'Gratuito · OpenRouter elige un modelo sin costo', paid: false },
  { id: 'anthropic/claude-sonnet-5.5', label: 'Claude Sonnet 5.5 · pago', paid: true },
  { id: 'anthropic/claude-haiku-5.5', label: 'Claude Haiku 5.5 · pago, económico', paid: true },
  { id: 'anthropic/claude-opus-5.5', label: 'Claude Opus 5.5 · pago, el más capaz', paid: true },
  { id: 'openai/gpt-5.6-terra', label: 'GPT-5.6 Terra · pago', paid: true },
  { id: 'google/gemini-3.8-flash', label: 'Gemini 3.8 Flash · pago, económico', paid: true }
] as const;
export type OpenRouterModel = typeof openRouterModels[number]['id'];
export const isOpenRouterModel = (id: unknown): id is OpenRouterModel => openRouterModels.some(m => m.id === id);
export const openRouterLabel = (id: string) => openRouterModels.find(m => m.id === id)?.label.split(' · ')[0] || 'Gratuito';
