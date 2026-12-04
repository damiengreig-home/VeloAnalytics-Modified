import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AISettings, ChatMessage } from '../../types';
import { prepareCoachRequest, streamCoachResponse } from '../../services/intelligenceService';
import type { PreparedCoachRequest } from '../../services/intelligenceService';
import { coachProvider } from '../../lib/coachConfiguration';
import type { CoachSessionCredentials } from '../../lib/coachConfiguration';
import { COACH_CONTEXT_CATEGORIES, selectedCoachContext } from '../../lib/coachContext';
import type { CoachContext, CoachContextCategory } from '../../lib/coachContext';
import { saveAs } from '../../lib/fileSystem';

interface IntelligenceDrawerProps {
  onClose: () => void;
  onConfigure: () => void;
  aiSettings: AISettings;
  credentials: CoachSessionCredentials;
  context: CoachContext;
}

interface Review {
  request: PreparedCoachRequest;
  messages: ChatMessage[];
  contextKey: string;
  configurationKey: string;
  credentials: CoachSessionCredentials;
}

const button = 'rounded-full border border-app-border px-3 py-2 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500 disabled:opacity-40';
const primary = button + ' bg-orange-500 text-black';

export function IntelligenceDrawer({ onClose, onConfigure, aiSettings, credentials, context }: IntelligenceDrawerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [selected, setSelected] = useState<CoachContextCategory[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [error, setError] = useState('');
  const provider = coachProvider(aiSettings.provider);
  const contextKey = selectedCoachContext(context, selected);
  const configurationKey = JSON.stringify([aiSettings.provider, provider ? aiSettings[provider.modelKey] : null,
    provider && 'urlKey' in provider ? aiSettings[provider.urlKey] : null, aiSettings.systemPrompt, aiSettings.providerPrompts]);
  const cancel = () => {
    const controller = activeRequest.current;
    activeRequest.current = null;
    controller?.abort();
    setBusy(false);
    setStreamText('');
    setReview(null);
  };
  useEffect(() => {
    dialog.current?.showModal();
    return () => {
      const controller = activeRequest.current;
      activeRequest.current = null;
      controller?.abort();
      dialog.current?.close();
    };
  }, []);
  useLayoutEffect(() => {
    cancel();
    setMessages([]);
    setError('');
  }, [contextKey, configurationKey, credentials]);
  useLayoutEffect(() => {
    setEnabled(false);
  }, [configurationKey, credentials]);
  const clearChat = () => {
    cancel();
    setMessages([]);
    setInput('');
    setError('');
  };
  function reviewRequest() {
    if (!enabled || busy || !input.trim() || activeRequest.current) return;
    setError('');
    setReview(null);
    try {
      const turns: ChatMessage[] = [...messages, { id: crypto.randomUUID(), role: 'user', content: input.trim(), timestamp: new Date() }];
      const request = prepareCoachRequest(aiSettings, credentials, turns, contextKey);
      setReview({ request, messages: turns, contextKey, configurationKey, credentials });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to prepare a request.');
    }
  }
  async function sendReviewed() {
    if (!review || !enabled || busy || activeRequest.current || review.contextKey !== contextKey || review.configurationKey !== configurationKey || review.credentials !== credentials) return;
    const approved = review;
    const controller = new AbortController();
    activeRequest.current = controller;
    setReview(null);
    setBusy(true);
    setStreamText('');
    setError('');
    const timer = window.setTimeout(() => controller.abort(), 120000);
    try {
      const response = await streamCoachResponse(approved.request, {
        signal: controller.signal,
        onToken: (_delta, fullText) => {
          if (activeRequest.current === controller && !controller.signal.aborted) setStreamText(fullText);
        },
      });
      if (activeRequest.current !== controller || controller.signal.aborted) return;
      setMessages([...approved.messages, { id: crypto.randomUUID(), role: 'assistant', content: response, timestamp: new Date() }]);
      setInput('');
    } catch {
      if (activeRequest.current === controller) {
        setError(controller.signal.aborted ? 'Request cancelled or timed out. Nothing was added to the conversation.' :
          'Coach request failed. Check the model, authentication and provider/browser connection. No automatic retry.');
      }
    } finally {
      window.clearTimeout(timer);
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setBusy(false);
        setStreamText('');
      }
    }
  }
  return (
    <dialog ref={dialog} aria-labelledby="coach-heading" onCancel={event => { event.preventDefault(); onClose(); }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-full max-h-none w-full max-w-xl border-l border-app-border bg-app-card text-app-text p-0 shadow-2xl backdrop:bg-black/40">
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-app-border p-4">
          <div><h2 id="coach-heading" className="font-bold text-lg">Velo Coach</h2>
            <p className="text-xs text-app-muted">{provider?.label ?? 'No supported provider selected'}</p></div>
          <div className="flex gap-2">
            <button className={button} onClick={onConfigure}>Configure</button>
            <button className={button} onClick={onClose}>Close</button>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
          <p className="text-xs text-app-muted">Coaching advice is model-generated, not verified scientific or medical advice. Browser-held keys remain exposed to scripts in this origin. Providers may retain data or incur costs, including servers forwarding local requests.</p>
          <label className="flex gap-2 text-sm items-start">
            <input type="checkbox" checked={enabled} onChange={event => {
              setEnabled(event.target.checked);
              if (!event.target.checked) clearChat();
            }} />
            Enable Coach for this conversation and acknowledge the provider and browser risks.
          </label>
          <fieldset className="rounded-2xl border border-app-border p-3 space-y-2" disabled={busy || !enabled}>
            <legend className="text-sm font-bold">Analytical context</legend>
            <p className="text-xs text-app-muted">None selected by default. Changing selected data clears the conversation to prevent resending previous context.</p>
            {COACH_CONTEXT_CATEGORIES.map(({ id, label }) => <label key={id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" disabled={!context[id]} checked={selected.includes(id) && !!context[id]} onChange={event => {
                clearChat();
                setSelected(previous => event.target.checked ? [...previous, id] : previous.filter(value => value !== id));
              }} />
              {label}{!context[id] && <span className="text-xs text-app-muted">(unavailable)</span>}
            </label>)}
          </fieldset>
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm">Conversation</h3>
            <button className={button} onClick={clearChat}>Clear chat</button>
          </div>
          {messages.map(message => <article key={message.id} className="rounded-xl border border-app-border p-3">
            <h4 className="text-xs font-bold text-orange-500 mb-2">{message.role === 'user' ? 'You' : 'Coach'}</h4>
            <p className="whitespace-pre-wrap break-words text-sm">{message.content}</p>
            {message.role === 'assistant' && <button className="mt-2 text-xs font-bold text-orange-500" onClick={() => void saveAs(message.content, 'velo-coach-insight-' + message.timestamp.getTime() + '.md', { description: 'Markdown File', accept: { 'text/markdown': ['.md'] } }).catch(() => setError('Unable to export insight.'))}>Export insight</button>}
          </article>)}
          {busy && <article className="rounded-xl border border-app-border p-3">
            <h4 className="text-xs font-bold text-orange-500 mb-2">Coach (streaming)</h4>
            <p className="whitespace-pre-wrap break-words text-sm" role="status">{streamText || 'Waiting for provider response...'}</p>
          </article>}
          {error && <p role="alert" className="text-sm text-orange-500">{error}</p>}
          {review && review.contextKey === contextKey && review.configurationKey === configurationKey && review.credentials === credentials && <section className="space-y-2 border border-app-border rounded-xl p-3" aria-label="Review outbound request">
            <h3 className="font-bold text-sm">Review outbound request</h3>
            <p className="text-xs break-all">{review.request.destination}</p>
            <p className="text-xs">Model: {review.request.model}. Authentication is sent only in headers, not shown here.</p>
            <pre className="whitespace-pre-wrap break-all text-xs max-h-64 overflow-auto custom-scrollbar bg-app-bg p-2 rounded">{JSON.stringify(JSON.parse(review.request.body), null, 2)}</pre>
            <div className="flex gap-2">
              <button className={primary} onClick={() => void sendReviewed()}>Send reviewed request</button>
              <button className={button} onClick={() => setReview(null)}>Cancel review</button>
            </div>
          </section>}
        </div>
        <div className="border-t border-app-border p-4 space-y-2">
          <label htmlFor="coach-input" className="text-sm font-bold">Ask Velo Coach</label>
          <textarea id="coach-input" value={input} disabled={!enabled || busy} maxLength={12000} rows={3}
            className="w-full rounded-xl border border-app-border bg-app-bg px-3 py-2 text-sm"
            onChange={event => { setInput(event.target.value); setReview(null); }} />
          {busy ? <button className={button} onClick={() => { cancel(); setError('Request cancelled. No partial response retained.'); }}>Cancel generation</button>
            : <button className={primary} disabled={!provider || !enabled || !input.trim()} onClick={reviewRequest}>Review request</button>}
        </div>
      </div>
    </dialog>
  );
}
