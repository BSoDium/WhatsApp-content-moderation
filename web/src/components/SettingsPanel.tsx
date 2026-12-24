import { useEffect, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { ErrorBanner } from './ErrorBanner';
import { FieldNote } from './FieldNote';
import { Page } from './Page';
import { GlassSwitch } from './GlassSwitch';
import { SettingRow } from './SettingRow';
import { ModelSelect } from './ModelSelect';
import { ModelInput } from './ModelInput';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MissingModelHint } from './MissingModelHint';
import { API_SETTINGS, MODEL_SETTINGS, isModelMissing, modelSource, type LlmProvider } from '@/lib/modelSettings';
import { useInstalledModels, type ModelList } from '@/lib/useInstalledModels';
import { useSaveFailure } from '@/lib/useSaveFeedback';
import { settingSaveKey, useSettingsList } from '@/lib/useSettings';
import { SHADOW_MODE_KEY } from '@/lib/useShadowMode';
import type { Setting } from '@/lib/types';

interface SettingsPanelProps {
  isDesktop: boolean;
}

const SECTION_TITLES: Record<Setting['section'], string> = {
  general: 'General',
  classifier: 'Classifier',
  warning: 'Warning messages',
  strikes: 'Strikes & blocking',
  calls: 'Nuisance calls',
};

// Stacked, or side by side on a wide page. Fixed rather than balanced by CSS columns, so a note can't push a section across while it is being edited.
const SECTION_COLUMNS: Setting['section'][][] = [
  ['general', 'classifier', 'warning'],
  ['strikes', 'calls'],
];

// Mirrors validateValue() in src/store/settings.ts; the server's check stays authoritative.
function clientValidationError(setting: Setting, raw: string): string | undefined {
  if (setting.type === 'string') {
    if (setting.required && raw.trim() === '') return "Can't be empty.";
    return undefined;
  }
  const num = Number(raw);
  if (raw.trim() === '' || Number.isNaN(num) || !Number.isFinite(num)) return 'Must be a number.';
  if (setting.type === 'int' && !Number.isInteger(num)) return 'Must be a whole number.';
  if (setting.min !== undefined && num < setting.min) return `Must be at least ${setting.min}.`;
  return undefined;
}

const OPTION_LABELS: Record<string, string> = {
  ollama: 'Ollama (local)',
  openai: 'API',
};

// The server only sends a mask for a secret, and typing after a mask would save the mask as part of the key, so its field starts empty.
function editableValue(setting: Setting, value: string): string {
  return setting.secret ? '' : value;
}

interface SettingItemProps {
  setting: Setting;
  pending: boolean;
  provider: LlmProvider;
  modelLists: Record<'ollama' | 'api', ModelList>;
  onSave: (setting: Setting, value: string) => Promise<boolean>;
}

interface SettingFieldProps extends SettingItemProps {
  invalid: boolean;
  noteId: string;
  onValidationChange: (error: string | undefined) => void;
}

function SettingField({ setting, pending, provider, modelLists, invalid, noteId, onSave, onValidationChange }: SettingFieldProps) {
  const [draft, setDraft] = useState(editableValue(setting, setting.value));
  const lastSyncedValue = useRef(editableValue(setting, setting.value));

  // A live update from elsewhere only applies while there's no unsaved local edit.
  useEffect(() => {
    const next = editableValue(setting, setting.value);
    if (draft === lastSyncedValue.current) setDraft(next);
    lastSyncedValue.current = next;
  }, [setting.value]);

  async function commit(next: string) {
    const ok = await onSave(setting, next);
    // A rejected value was never applied, so the field goes back to what the server holds.
    const synced = editableValue(setting, ok ? next : setting.value);
    lastSyncedValue.current = synced;
    setDraft(synced);
  }

  if (setting.type === 'bool') {
    return (
      <GlassSwitch
        label={setting.label}
        checked={draft === '1'}
        disabled={pending}
        onCheckedChange={(checked) => {
          const next = checked ? '1' : '0';
          setDraft(next);
          return commit(next);
        }}
      />
    );
  }

  if (setting.options) {
    return (
      <Select
        value={draft}
        disabled={pending}
        onValueChange={(next) => {
          setDraft(next);
          commit(next);
        }}
      >
        <SelectTrigger className="w-40 bg-background" aria-label={setting.label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {setting.options.map((option) => (
            <SelectItem key={option} value={option}>
              {OPTION_LABELS[option] ?? option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  const modelSetting = MODEL_SETTINGS[setting.key];
  const source = modelSource(setting.key, provider);
  const { models } = modelLists[source];
  if (modelSetting && source === 'api') {
    return (
      <ModelInput
        value={draft}
        models={models ?? []}
        label={setting.label}
        placeholder={modelSetting.inheritsClassifier ? 'Same as classifier' : undefined}
        disabled={pending}
        onChange={setDraft}
        onCommit={() => draft !== setting.value && commit(draft)}
      />
    );
  }

  if (modelSetting && models) {
    return (
      <ModelSelect
        value={draft}
        models={models}
        inheritsClassifier={modelSetting.inheritsClassifier}
        disabled={pending}
        onChange={(next) => {
          setDraft(next);
          commit(next);
        }}
      />
    );
  }

  return (
    <Input
      value={draft}
      type={setting.secret ? 'password' : setting.type === 'string' ? 'text' : 'number'}
      autoComplete={setting.secret ? 'off' : undefined}
      placeholder={setting.secret && setting.value !== '' ? 'Saved' : undefined}
      step={setting.type === 'float' ? 'any' : undefined}
      min={setting.min}
      disabled={pending}
      aria-label={setting.label}
      aria-invalid={invalid || undefined}
      aria-describedby={noteId}
      className={setting.type === 'string' ? 'w-40 bg-background sm:w-56' : 'w-40 bg-background'}
      onChange={(e) => {
        setDraft(e.target.value);
        onValidationChange(undefined);
      }}
      onBlur={() => {
        const unchanged = draft === editableValue(setting, setting.value);
        const validationError = unchanged ? undefined : clientValidationError(setting, draft);
        onValidationChange(validationError);
        if (unchanged || validationError) return;
        commit(draft);
      }}
    />
  );
}

function SettingItem({ setting, pending, provider, modelLists, onSave }: SettingItemProps) {
  const [validationError, setValidationError] = useState<string | undefined>(undefined);
  const saveFailure = useSaveFailure(settingSaveKey(setting.key));
  const noteId = `${setting.key}-note`;

  function renderNote() {
    if (validationError) return <FieldNote tone="error" id={noteId}>{validationError}</FieldNote>;
    // The reason is in the save pill, which also offers the retry.
    if (saveFailure) return <FieldNote tone="error" id={noteId}>Not saved, so the previous value is back.</FieldNote>;
    const source = modelSource(setting.key, provider);
    if (setting.key === 'LLM_MODEL' && setting.value === '') return <FieldNote tone="caution" id={noteId}>Pick a model, or the API can't be used.</FieldNote>;
    if (setting.key === 'LLM_BASE_URL' && modelLists.api.error) {
      return <FieldNote tone="caution" id={noteId}>{`Couldn't list this API's models: ${modelLists.api.error}`}</FieldNote>;
    }
    if (source === 'ollama' && isModelMissing(setting, modelLists.ollama.models)) {
      return (
        <FieldNote tone="caution" id={noteId}>
          <MissingModelHint model={setting.value} />
        </FieldNote>
      );
    }
    if (setting.key === SHADOW_MODE_KEY && setting.value === '1') return <FieldNote tone="caution">No messages are being moderated.</FieldNote>;
    return undefined;
  }

  return (
    <SettingRow
      title={setting.label}
      description={setting.description}
      control={
        <SettingField
          setting={setting}
          pending={pending}
          provider={provider}
          modelLists={modelLists}
          invalid={validationError !== undefined}
          noteId={noteId}
          onSave={onSave}
          onValidationChange={setValidationError}
        />
      }
      note={renderNote()}
    />
  );
}

export function SettingsPanel({ isDesktop }: SettingsPanelProps) {
  const { settings, loading, error, pendingKeys, refresh, save } = useSettingsList();
  // The key is only ever listed as a mask, so replacing it leaves the settings unchanged; counting saves still reloads the models.
  const [apiSaves, setApiSaves] = useState(0);
  const valueOf = (key: string) => settings.find((setting) => setting.key === key)?.value ?? '';
  const provider: LlmProvider = valueOf('LLM_PROVIDER') === 'openai' ? 'openai' : 'ollama';
  const usesApi = provider === 'openai' && valueOf('LLM_BASE_URL') !== '';
  const modelLists = {
    ollama: useInstalledModels('ollama', loading ? null : valueOf('OLLAMA_HOST')),
    api: useInstalledModels('api', usesApi ? [valueOf('LLM_BASE_URL'), valueOf('LLM_API_KEY'), apiSaves].join('\n') : null),
  };

  async function saveSetting(setting: Setting, value: string): Promise<boolean> {
    const ok = await save(setting, value);
    if (ok && setting.key === 'LLM_API_KEY') setApiSaves((count) => count + 1);
    return ok;
  }

  function renderSection(section: Setting['section']) {
    const sectionSettings = settings.filter((s) => s.section === section && (provider === 'openai' || !API_SETTINGS.includes(s.key)));
    if (sectionSettings.length === 0) return null;
    return (
      <section key={section}>
        <h2 className="px-4 pb-2 font-semibold">{SECTION_TITLES[section]}</h2>
        <div className="rounded-2xl bg-group px-4">
          {sectionSettings.map((setting, i) => (
            <div key={setting.key}>
              {i > 0 && <Separator />}
              <SettingItem setting={setting} pending={pendingKeys.has(setting.key)} provider={provider} modelLists={modelLists} onSave={saveSetting} />
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <Page label="Settings" isDesktop={isDesktop}>
      {error && <ErrorBanner error={{ title: "Couldn't load settings", description: error, retry: refresh }} />}
      {!loading && (
        <div className="grid flex-none items-start gap-6 @min-[75rem]:grid-cols-2 @min-[75rem]:gap-3">
          {SECTION_COLUMNS.map((sections) => (
            <div key={sections[0]} className="flex min-w-0 flex-col gap-6">
              {sections.map(renderSection)}
            </div>
          ))}
        </div>
      )}
    </Page>
  );
}
