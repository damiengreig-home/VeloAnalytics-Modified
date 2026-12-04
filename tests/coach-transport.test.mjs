import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareCoachRequest, streamCoachResponse, discardCoachRequest } from '../src/services/intelligenceService.ts';

const base = {
  provider: 'openai', systemPrompt: 'Synthetic coaching prompt',
  openaiModel: 'synthetic-openai', geminiModel: 'synthetic-gemini',
  anthropicModel: 'synthetic-anthropic', groqModel: 'synthetic-groq',
  ollamaModel: 'synthetic-ollama', lmStudioModel: 'synthetic-lmstudio', omlxModel: 'synthetic-omlx',
  ollamaUrl: 'http://127.0.0.1:11434', lmStudioUrl: 'http://127.0.0.1:1234', omlxUrl: 'http://127.0.0.1:8000',
  openaiApiKey: 'legacy-secret',
};
const turns = [{ role: 'user', content: 'Synthetic question' }];
const credentials = Object.fromEntries(['openai','gemini','anthropic','groq','ollama','lm-studio','omlx'].map(id => [id, 'synthetic-session-token']));
const sse = (lines) => new Response(lines.map(line => 'data: ' + (typeof line === 'string' ? line : JSON.stringify(line)) + '\n\n').join(''), { headers: { 'Content-Type': 'text/event-stream' } });
const callbacks = () => ({ signal: new AbortController().signal, onToken: () => {} });

test('preparation builds exact bounded provider payloads without credentials in the preview', () => {
  for (const provider of Object.keys(credentials)) {
    const request = prepareCoachRequest({ ...base, provider }, credentials, turns, '{"activity":{"duration":3600}}');
    assert.equal(request.provider, provider);
    assert.ok(request.body.includes('Synthetic question'));
    assert.ok(request.body.includes('3600'));
    assert.doesNotMatch(JSON.stringify(request), /synthetic-session-token|legacy-secret/);
    assert.ok(Object.isFrozen(request));
  }
  assert.throws(() => prepareCoachRequest({ ...base, provider: 'apple-fm' }, credentials, turns, ''));
  const preview = prepareCoachRequest(base, {}, turns, '');
  assert.ok(preview.sendBlockReason);
  assert.ok(preview.body.includes('Synthetic question'));
  assert.throws(() => prepareCoachRequest(base, credentials, turns, 'x'.repeat(65000)));
  assert.throws(() => prepareCoachRequest(base, credentials, [{ role: 'assistant', content: 'wrong first turn' }], ''));
});

test('single-use dispatch sends reviewed body, no automatic retry or redirect, supported mock streams', async () => {
  globalThis.window = { location: { hostname: '127.0.0.1', protocol: 'http:' } };
  try {
    for (const provider of Object.keys(credentials)) {
      const request = prepareCoachRequest({ ...base, provider }, credentials, turns, '');
      let count = 0;
      const fetcher = async (url, init) => {
        count++;
        assert.equal(url, request.destination);
        assert.equal(init.body, request.body);
        assert.equal(init.redirect, 'error');
        assert.equal(init.credentials, 'omit');
        assert.equal(init.headers['x-api-key'] ?? init.headers['x-goog-api-key'] ?? init.headers.Authorization, provider === 'gemini' || provider === 'anthropic' ? 'synthetic-session-token' : 'Bearer synthetic-session-token');
        if (provider === 'gemini') return sse([{ candidates: [{ content: { parts: [{ text: 'Coach response' }] }, finishReason: 'STOP' }] }]);
        if (provider === 'anthropic') return sse([{ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Coach response' } }, { type: 'message_stop' }]);
        return sse([{ choices: [{ delta: { content: 'Coach response' }, finish_reason: null }] }, '[DONE]']);
      };
      assert.equal(await streamCoachResponse(request, callbacks(), fetcher), 'Coach response');
      await assert.rejects(streamCoachResponse(request, callbacks(), fetcher), /Review a new request/);
      assert.equal(count, 1);
    }
  } finally { delete globalThis.window; }
});

test('forged, cancelled, non-loopback and native requests never dispatch', async () => {
  let count = 0;
  const fetcher = async () => { count++; throw Error('must not reach transport'); };
  globalThis.window = { location: { hostname: 'example.com', protocol: 'https:' } };
  try {
    const request = prepareCoachRequest(base, credentials, turns, '');
    await assert.rejects(streamCoachResponse({ ...request }, callbacks(), fetcher));
    await assert.rejects(streamCoachResponse(request, callbacks(), fetcher), /loopback/);
    globalThis.window.location.hostname = 'localhost';
    globalThis.window.__TAURI_INTERNALS__ = {};
    await assert.rejects(streamCoachResponse(prepareCoachRequest(base, credentials, turns, ''), callbacks(), fetcher), /loopback/);
    delete globalThis.window.__TAURI_INTERNALS__;
    const abort = new AbortController();
    abort.abort();
    await assert.rejects(streamCoachResponse(prepareCoachRequest(base, credentials, turns, ''), { signal: abort.signal, onToken: () => {} }, fetcher), { name: 'AbortError' });
    assert.equal(count, 0);
  } finally { delete globalThis.window; }
});

test('provider errors and incomplete responses are not echoed or retried', async () => {
  globalThis.window = { location: { hostname: 'localhost', protocol: 'http:' } };
  try {
    let count = 0;
    const failing = async () => { count++; return new Response('synthetic-private-error', { status: 403 }); };
    await assert.rejects(streamCoachResponse(prepareCoachRequest(base, credentials, turns, ''), callbacks(), failing), error => !error.message.includes('synthetic-private-error'));
    assert.equal(count, 1);
    await assert.rejects(streamCoachResponse(prepareCoachRequest(base, credentials, turns, ''), callbacks(), async () => sse([{ choices: [{ delta: { content: 'partial' } }] }])), /Coach request failed/);
  } finally { delete globalThis.window; }
});

test('credential-free preview, cancellation and invalid credentials cannot dispatch', async () => {
  globalThis.window = { location: { hostname: 'localhost', protocol: 'http:' } };
  let calls = 0;
  const fetcher = async () => { calls++; throw Error('must not reach transport'); };
  try {
    const preview = prepareCoachRequest(base, {}, turns, '');
    assert.ok(preview.sendBlockReason);
    assert.doesNotMatch(JSON.stringify(preview), /legacy-secret/);
    await assert.rejects(streamCoachResponse(preview, callbacks(), fetcher));
    const invalid = prepareCoachRequest(base, { openai: 'bad\nkey' }, turns, '');
    assert.ok(invalid.sendBlockReason);
    await assert.rejects(streamCoachResponse(invalid, callbacks(), fetcher));
    const reviewed = prepareCoachRequest(base, credentials, turns, '');
    assert.equal(reviewed.sendBlockReason, null);
    discardCoachRequest(reviewed);
    await assert.rejects(streamCoachResponse(reviewed, callbacks(), fetcher));
    assert.equal(calls, 0);
  } finally { delete globalThis.window; }
});
