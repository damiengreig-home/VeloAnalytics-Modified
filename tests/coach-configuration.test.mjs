import test from 'node:test';
import assert from 'node:assert/strict';
import { COACH_PROVIDERS, coachProvider, coachLoopbackEndpoint, coachDestination, redactCoachCredentials, activeCoachSettings } from '../src/lib/coachConfiguration.ts';

const settings = { provider: 'openai', openaiModel: 'synthetic-model', openaiApiKey: 'legacy-secret', geminiApiKey: 'legacy-gemini', anthropicApiKey: 'legacy-anthropic', groqApiKey: 'legacy-groq', omlxApiKey: 'legacy-local', googleMapsApiKey: 'retained-map', openWeatherMapApiKey: 'retained-weather' };

test('only seven non-Apple providers are selectable', () => {
  assert.deepEqual(COACH_PROVIDERS.map(p => p.id), ['gemini','openai','anthropic','groq','ollama','lm-studio','omlx']);
  assert.equal(coachProvider('apple-fm'), undefined);
  assert.throws(() => activeCoachSettings({ ...settings, provider: 'apple-fm' }, {}));
});

test('coach keys are not exported or silently activated; unrelated keys and input survive', () => {
  const redacted = redactCoachCredentials(settings);
  for (const field of ['openaiApiKey','geminiApiKey','anthropicApiKey','groqApiKey','omlxApiKey','ollamaApiKey','lmStudioApiKey']) assert.equal(redacted[field], '');
  assert.equal(redacted.googleMapsApiKey, 'retained-map');
  assert.equal(redacted.openWeatherMapApiKey, 'retained-weather');
  assert.equal(settings.openaiApiKey, 'legacy-secret');
  assert.throws(() => activeCoachSettings(settings, {}));
  const active = activeCoachSettings(settings, { openai: 'session-only', gemini: 'other-session' });
  assert.equal(active.openaiApiKey, 'session-only');
  assert.equal(active.geminiApiKey, '');
  assert.equal(settings.openaiApiKey, 'legacy-secret');
});

test('provider destination is fixed for cloud and strict loopback for local', () => {
  assert.equal(coachDestination(settings), 'https://api.openai.com/v1/chat/completions');
  assert.equal(coachDestination({ ...settings, provider: 'gemini', geminiModel: 'models/test-model' }), 'https://generativelanguage.googleapis.com/v1beta/models/test-model:streamGenerateContent?alt=sse');
  assert.throws(() => coachDestination({ ...settings, provider: 'gemini', geminiModel: '../test' }));
  assert.equal(coachDestination({ ...settings, provider: 'ollama', ollamaModel: 'test', ollamaUrl: 'http://127.0.0.1:11434/' }), 'http://127.0.0.1:11434/v1/chat/completions');
  assert.equal(coachLoopbackEndpoint('https://[::1]:1234'), 'https://[::1]:1234');
  for (const bad of ['https://example.com','http://localhost.evil.test','http://localhost@evil.test','http://localhost/path','http://localhost?key=secret','http://localhost/#x','http://127.1','http://2130706433','ftp://localhost','http://localhost:99999']) assert.throws(() => coachLoopbackEndpoint(bad), bad);
  assert.throws(() => coachDestination({ ...settings, openaiModel: '' }));
});
