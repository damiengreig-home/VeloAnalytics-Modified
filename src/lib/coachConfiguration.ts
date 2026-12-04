import type { AISettings } from '../types.ts';

export const COACH_PROVIDERS = [
  { id: 'gemini', label: 'Google Gemini', modelKey: 'geminiModel', keyRequired: true },
  { id: 'openai', label: 'OpenAI', modelKey: 'openaiModel', keyRequired: true },
  { id: 'anthropic', label: 'Anthropic', modelKey: 'anthropicModel', keyRequired: true },
  { id: 'groq', label: 'Groq', modelKey: 'groqModel', keyRequired: true },
  { id: 'ollama', label: 'Ollama', modelKey: 'ollamaModel', urlKey: 'ollamaUrl', keyRequired: false },
  { id: 'lm-studio', label: 'LM Studio', modelKey: 'lmStudioModel', urlKey: 'lmStudioUrl', keyRequired: false },
  { id: 'omlx', label: 'oMLX', modelKey: 'omlxModel', urlKey: 'omlxUrl', keyRequired: false },
] as const;

export type CoachProvider = typeof COACH_PROVIDERS[number]['id'];
export type CoachSessionCredentials = Partial<Record<CoachProvider, string>>;

export const COACH_CREDENTIAL_FIELDS = [
  'geminiApiKey', 'openaiApiKey', 'anthropicApiKey', 'groqApiKey', 'ollamaApiKey', 'lmStudioApiKey', 'omlxApiKey',
] as const;

export function coachProvider(value: unknown) {
  return COACH_PROVIDERS.find(entry => entry.id === value);
}

/** Retain archive field names, but never include coach credentials in new backups. */
export function redactCoachCredentials(settings: AISettings): AISettings {
  const result = { ...settings };
  for (const field of COACH_CREDENTIAL_FIELDS) result[field] = '';
  return result;
}

/** Existing stored credentials are legacy-only. Never implicitly activate them. */
export function activeCoachSettings(settings: AISettings, credentials: CoachSessionCredentials): AISettings {
  const result = redactCoachCredentials(settings);
  const provider = coachProvider(settings.provider);
  if (!provider) throw new Error('Select a supported Velo Coach provider.');
  const key = credentials[provider.id]?.trim() ?? '';
  if (key.length > 4096 || /[\r\n]/.test(key)) throw new Error('Invalid session authentication key.');
  if (provider.keyRequired && !key) throw new Error('Enter a session authentication key in Intelligence settings.');
  switch (provider.id) {
    case 'gemini': result.geminiApiKey = key; break;
    case 'openai': result.openaiApiKey = key; break;
    case 'anthropic': result.anthropicApiKey = key; break;
    case 'groq': result.groqApiKey = key; break;
    case 'omlx': result.omlxApiKey = key; break;
    case 'ollama': result.ollamaApiKey = key; break;
    case 'lm-studio': result.lmStudioApiKey = key; break;
  }
  return result;
}

/** Only explicit loopback destinations; no userinfo, query, path or fragment. */
export function coachLoopbackEndpoint(raw: string): string {
  if (typeof raw !== 'string' || !/^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?\/?$/i.test(raw.trim())) {
    throw new Error('Use a loopback HTTP(S) server origin without a path, query or credentials.');
  }
  const url = new URL(raw.trim());
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error('Invalid loopback server origin.');
  }
  return url.origin;
}

export function coachDestination(settings: AISettings): string {
  const provider = coachProvider(settings.provider);
  if (!provider) throw new Error('Select a supported Velo Coach provider.');
  const model = settings[provider.modelKey];
  if (typeof model !== 'string' || !model.trim() || model.length > 200 || /[\r\n]/.test(model)) {
    throw new Error('Enter a valid model identifier.');
  }
  if ('urlKey' in provider) return coachLoopbackEndpoint(settings[provider.urlKey]) + '/v1/chat/completions';
  switch (provider.id) {
    case 'gemini': {
      const identifier = model.trim().replace(/^models\//, '');
      if (!/^[a-zA-Z0-9._-]+$/.test(identifier)) throw new Error('Enter a Gemini model identifier.');
      return 'https://generativelanguage.googleapis.com/v1beta/models/' + identifier + ':streamGenerateContent?alt=sse';
    }
    case 'openai': return 'https://api.openai.com/v1/chat/completions';
    case 'anthropic': return 'https://api.anthropic.com/v1/messages';
    case 'groq': return 'https://api.groq.com/openai/v1/chat/completions';
  }
}
