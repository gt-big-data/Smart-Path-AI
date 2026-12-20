/**
 * LLM provider configuration for the Node server. Mirrors smartpathai-aiserver/llm_config.py:
 * with no LLM_* variables set it behaves exactly like the original OpenAI-only setup.
 *
 *   LLM_API_KEY / LLM_BASE_URL / LLM_MODEL   (fall back to OPENAI_API_KEY / OPENAI_API_BASE_URL)
 *   LLM_SEND_OPENAI_PARAMS=true|false         force or suppress OpenAI-only request options
 */
const DEFAULT_BASE_URL = 'https://api.openai.com/v1/';
const DEFAULT_MODEL = 'gpt-6-luna';

const env = (...names: string[]): string | undefined => {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return undefined;
};

export const llmApiKey = (): string | undefined => env('LLM_API_KEY', 'OPENAI_API_KEY');

export const llmBaseUrl = (): string =>
  (env('LLM_BASE_URL', 'OPENAI_API_BASE_URL') ?? DEFAULT_BASE_URL).replace(/\/+$/, '') + '/';

export const llmModel = (): string => env('LLM_MODEL') ?? DEFAULT_MODEL;

/** True when talking to OpenAI itself; other providers may reject OpenAI-only fields. */
export const isOpenAI = (): boolean => {
  const override = env('LLM_SEND_OPENAI_PARAMS');
  if (override !== undefined) return ['1', 'true', 'yes', 'on'].includes(override.toLowerCase());
  try {
    const host = new URL(llmBaseUrl()).hostname.toLowerCase();
    return host === 'api.openai.com' || host.endsWith('.openai.com');
  } catch {
    return false;
  }
};

/** Token-limit and reasoning options in the form the configured provider understands. */
export const chatTuning = (reasoningEffort: string, maxTokens: number): Record<string, unknown> =>
  isOpenAI()
    ? { reasoning_effort: reasoningEffort, max_completion_tokens: maxTokens }
    : { max_tokens: maxTokens };
