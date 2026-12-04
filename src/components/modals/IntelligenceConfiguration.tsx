import type { AISettings } from '../../types';
import { COACH_PROVIDERS, coachProvider, coachDestination } from '../../lib/coachConfiguration';
import type { CoachSessionCredentials } from '../../lib/coachConfiguration';
import { DEFAULT_PROMPT_PRESETS, getDefaultPromptForProvider, getDefaultPresetIdForProvider } from '../../services/promptPresets';

interface Props {
  settings: AISettings;
  updateSettings: (updates: Partial<AISettings>) => void;
  credentials: CoachSessionCredentials;
  setCredentials: (credentials: CoachSessionCredentials) => void;
}

const fieldClass = 'w-full rounded-lg border border-app-border bg-app-bg px-3 py-2 text-sm';

export function IntelligenceConfiguration({ settings, updateSettings, credentials, setCredentials }: Props) {
  const provider = coachProvider(settings.provider);
  let destination = '';
  if (provider) {
    try { destination = coachDestination(settings) ?? ''; } catch { /* Display validation below. */ }
  }
  const changePrompt = (value: string, preset = 'custom') => {
    if (!provider) return;
    updateSettings({ systemPrompt: value, activePresetByProvider: { ...settings.activePresetByProvider, [provider.id]: preset } });
  };
  return (
    <section className="space-y-5" aria-label="Intelligence configuration">
      <p className="text-sm text-app-muted">Configure Velo Coach. Settings do not connect to any provider or submit data. Cloud services may retain requests and charge for usage; local servers can also forward requests to external services.</p>
      <label className="block space-y-2 text-sm font-bold">Provider
        <select id="coach-provider" name="coachProvider" className={fieldClass} value={provider?.id ?? ''} onChange={event => {
          const selected = coachProvider(event.target.value);
          if (selected) updateSettings({ provider: selected.id });
        }}>
          <option value="" disabled>Select a provider</option>
          {COACH_PROVIDERS.map(entry => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </select>
      </label>
      {provider && <>
        <label className="block space-y-2 text-sm font-bold">Model identifier
          <input id="coach-model" name="coachModel" className={fieldClass} value={settings[provider.modelKey] ?? ''} onChange={event => updateSettings({ [provider.modelKey]: event.target.value })} />
        </label>
        {'urlKey' in provider && <label className="block space-y-2 text-sm font-bold">Server origin (loopback)
          <input id="coach-origin" name="coachOrigin" className={fieldClass} value={settings[provider.urlKey] ?? ''} onChange={event => updateSettings({ [provider.urlKey]: event.target.value })} />
        </label>}
        <div className="space-y-2">
          <label className="block text-sm font-bold">Authentication key (session only; {provider.keyRequired ? 'required' : 'optional'})
            <input id="coach-key" name="coachSessionKey" className={fieldClass} type="password" autoComplete="off" spellCheck={false} value={credentials[provider.id] ?? ''} onChange={event => setCredentials({ ...credentials, [provider.id]: event.target.value })} />
          </label>
          <button type="button" className="text-sm font-bold text-orange-500" onClick={() => setCredentials({ ...credentials, [provider.id]: '' })}>Clear key</button>
          <p className="text-xs text-app-muted">New keys are kept in memory, not browser storage or exports. Existing legacy credentials are not reused. Browser-held keys are not production-grade secret storage.</p>
        </div>
        <p className="text-xs text-app-muted">Destination: {destination || 'Invalid or incomplete configuration'}</p>
        <label className="block space-y-2 text-sm font-bold">Prompt preset
          <select id="coach-preset" name="coachPreset" className={fieldClass} value={settings.activePresetByProvider?.[provider.id] ?? 'custom'} onChange={event => {
            if (event.target.value === 'custom') {
              changePrompt(settings.providerPrompts?.[provider.id] ?? settings.systemPrompt ?? '');
              return;
            }
            const preset = (settings.promptPresets ?? DEFAULT_PROMPT_PRESETS).find(item => item.id === event.target.value);
            if (preset) changePrompt(preset.prompt, preset.id);
          }}>
            <option value="custom">Custom</option>
            {(settings.promptPresets ?? DEFAULT_PROMPT_PRESETS).map(preset => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
          </select>
        </label>
        <label className="block space-y-2 text-sm font-bold">Base system prompt
          <textarea id="coach-prompt" name="coachPrompt" className={fieldClass} rows={8} value={settings.providerPrompts?.[provider.id] ?? settings.systemPrompt ?? ''} onChange={event => changePrompt(event.target.value)} />
        </label>
        <button type="button" className="text-sm font-bold text-orange-500" onClick={() => changePrompt(getDefaultPromptForProvider(provider.id), getDefaultPresetIdForProvider(provider.id))}>Reset to default</button>
      </>}
    </section>
  );
}
