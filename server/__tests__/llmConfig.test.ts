import { afterEach, expect, test } from 'vitest';
import { chatTuning, isOpenAI, llmApiKey, llmBaseUrl, llmModel } from '../utils/llmConfig';

const KEYS = ['LLM_API_KEY', 'LLM_BASE_URL', 'LLM_MODEL', 'LLM_SEND_OPENAI_PARAMS', 'OPENAI_API_KEY', 'OPENAI_API_BASE_URL'];
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
const reset = () => KEYS.forEach((k) => { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; });
const clear = () => KEYS.forEach((k) => delete process.env[k]);
afterEach(reset);

test('defaults match the original OpenAI setup', () => {
  clear();
  process.env.OPENAI_API_KEY = 'sk-old';
  expect(llmApiKey()).toBe('sk-old');
  expect(llmBaseUrl()).toBe('https://api.openai.com/v1/');
  expect(llmModel()).toBe('gpt-6-luna');
  expect(isOpenAI()).toBe(true);
  expect(chatTuning('low', 2000)).toEqual({ reasoning_effort: 'low', max_completion_tokens: 2000 });
});

test('legacy OPENAI_API_BASE_URL is still honoured', () => {
  clear();
  process.env.OPENAI_API_BASE_URL = 'http://proxy.local:8000/v1';
  expect(llmBaseUrl()).toBe('http://proxy.local:8000/v1/');
});

test.each(['https://openrouter.ai/api/v1', 'https://api.mistral.ai/v1'])('%s drops OpenAI-only options', (url) => {
  clear();
  Object.assign(process.env, { LLM_BASE_URL: url, LLM_API_KEY: 'sk-new', LLM_MODEL: 'mistral-small-latest' });
  expect(isOpenAI()).toBe(false);
  expect(llmApiKey()).toBe('sk-new');
  expect(llmModel()).toBe('mistral-small-latest');
  expect(chatTuning('low', 2000)).toEqual({ max_tokens: 2000 });
});

test('LLM_SEND_OPENAI_PARAMS overrides detection; blank values are ignored', () => {
  clear();
  Object.assign(process.env, { LLM_BASE_URL: 'https://gateway.example.com/v1', LLM_SEND_OPENAI_PARAMS: 'true', LLM_MODEL: '  ' });
  expect(isOpenAI()).toBe(true);
  expect(llmModel()).toBe('gpt-6-luna');
  process.env.LLM_SEND_OPENAI_PARAMS = 'false';
  process.env.LLM_BASE_URL = 'https://api.openai.com/v1';
  expect(isOpenAI()).toBe(false);
});
