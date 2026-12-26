import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Disclosure } from './Disclosure';
import { DurationInput } from './DurationInput';
import { ErrorBanner } from './ErrorBanner';
import { FieldNote } from './FieldNote';
import { GhostSwap } from './GhostSwap';
import { Page } from './Page';
import { SettingsGhost } from './PageGhosts';
import { GlassSwitch } from './GlassSwitch';
import { RowGroup, Rows } from './RowGroup';
import { SettingRow } from './SettingRow';
import { StrikeSteps } from './StrikeSteps';
import { PushAlertsRow } from './PushAlertsRow';
import { ModelSelect } from './ModelSelect';
import { ModelChain } from './ModelChain';
import { SegmentedChoice } from './SegmentedChoice';
import { MissingModelHint } from './MissingModelHint';
import { MODEL_SETTINGS, isModelMissing, type LlmProvider } from '@/lib/modelSettings';
import { useInstalledModels, type ModelList } from '@/lib/useInstalledModels';
import { usePushAlerts } from '@/lib/usePushAlerts';
import { useSaveFailure } from '@/lib/useSaveFeedback';
import { modelChainOf } from '@/lib/modelChain';
import { useModelChain } from '@/lib/useModelChain';
import { MODEL_CHAIN_SAVE_KEY, settingSaveKey, useSettingsList } from '@/lib/useSettings';
import { layOutSettings, NOTIFICATIONS_TITLE, type SettingsGroup } from '@/lib/settingsLayout';
import { SHADOW_MODE_KEY } from '@/lib/useShadowMode';
import type { Setting } from '@/lib/types';

interface SettingsPanelProps {
  isDesktop: boolean;
  // See `GhostSwap`.
  ghosted?: boolean;
}

const DURATION_SUFFIX = '_MS';

// Mirrors validateValue() in src/store/settings.ts; the server's check stays authoritative.
function clientValidationError(setting: Setting, raw: string): string | undefined {
  if (setting.type === 'string') {
    if (setting.required && raw.trim() === '') return "Can't be empty.";
    return undefined;
  }
  const num = Number(raw);
  if (raw.trim() === '' || Number.isNaN(num) || !Number.isFinite(num)) return 'Must be a number.';
  if (setting.type === 'int' && !Number.isInteger(num)) return 'Must be a whole number.';
  if (setting.key.endsWith(DURATION_SUFFIX) && setting.min !== undefined && num < setting.min) return setting.min === 0 ? "Can't be negative." : 'Must be longer than 0.';
  if (setting.min !== undefined && num < setting.min) return `Must be at least ${setting.min}.`;
  return undefined;
}

// How the server words the API's 401 and 403.
const KEY_REFUSED = /returned 40[13]/;

const OPTION_LABELS: Record<string, string> = {
  ollama: 'This machine',
  openai: 'Online service',
};

// The server only sends a mask for a secret, and typing after a mask would save the mask as part of the key, so its field starts empty.
function editableValue(setting: Setting, value: string): string {
  return setting.secret ? '' : value;
}

const STRIKE_LIMIT_KEYS = ['STRIKE_THRESHOLD', 'NUISANCE_CALL_STRIKE_THRESHOLD'];

interface FirstBlock {
  ms: number;
  grows: boolean;
}

interface SettingItemProps {
  setting: Setting;
  pending: boolean;
  modelLists: Record<'ollama' | 'api', ModelList>;
  firstBlock: FirstBlock;
  onSave: (setting: Setting, value: string) => Promise<boolean>;
}

interface SettingFieldProps extends Omit<SettingItemProps, 'firstBlock'> {
  invalid: boolean;
  noteId: string;
  onValidationChange: (error: string | undefined) => void;
}

function SettingField({ setting, pending, modelLists, invalid, noteId, onSave, onValidationChange }: SettingFieldProps) {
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
      <SegmentedChoice
        label={setting.label}
        value={draft}
        options={setting.options.map((option) => ({ value: option, label: OPTION_LABELS[option] ?? option }))}
        disabled={pending}
        // Past the row's text on both sides: narrower than the settings it switches, it would not look like it controls them.
        className="-mx-2 mt-3 w-[calc(100%+1rem)]"
        onValueChange={(next) => {
          setDraft(next);
          commit(next);
        }}
      />
    );
  }

  const modelSetting = MODEL_SETTINGS[setting.key];
  const { ollama } = modelLists;
  // While the list loads, the saved model stands for it, so the control doesn't turn from a text field into a picker.
  const ollamaModels = ollama.models ?? (ollama.loading ? [{ name: setting.value, sizeBytes: null }] : null);
  if (modelSetting && ollamaModels) {
    return (
      <ModelSelect
        label={setting.label}
        describedBy={noteId}
        value={draft}
        models={ollamaModels}
        inheritsClassifier={modelSetting.inheritsClassifier}
        disabled={pending || ollama.models === null}
        onChange={(next) => {
          setDraft(next);
          commit(next);
        }}
      />
    );
  }

  if (setting.key.endsWith(DURATION_SUFFIX)) {
    return (
      <DurationInput
        label={setting.label}
        ms={Number(setting.value)}
        disabled={pending}
        invalid={invalid}
        describedBy={noteId}
        onEdit={() => onValidationChange(undefined)}
        onCommit={async (ms) => {
          const next = ms === null ? '' : String(ms);
          const validationError = clientValidationError(setting, next);
          onValidationChange(validationError);
          return validationError === undefined && onSave(setting, next);
        }}
      />
    );
  }

  const input = (
    <Input
      value={draft}
      type={setting.secret ? 'password' : setting.type === 'string' ? 'text' : 'number'}
      autoComplete={setting.secret ? 'new-password' : undefined}
      placeholder={setting.secret && setting.value !== '' ? 'Saved' : undefined}
      step={setting.type === 'float' ? 'any' : undefined}
      min={setting.min}
      disabled={pending}
      aria-label={setting.label}
      aria-invalid={invalid || undefined}
      aria-describedby={noteId}
      className={setting.type === 'string' ? 'w-48 bg-background sm:w-56' : 'w-18 bg-background tabular-nums'}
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
  if (!setting.secret || setting.value === '') return input;

  return (
    <div className="relative">
      {input}
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="absolute top-1/2 right-1 -translate-y-1/2"
        aria-label={`Remove the saved ${setting.label}`}
        disabled={pending}
        // Or a half-typed key would lose focus, be saved, and swallow the click.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => commit('')}
      >
        <X />
      </Button>
    </div>
  );
}

function SettingItem({ setting, pending, modelLists, firstBlock, onSave }: SettingItemProps) {
  const [validationError, setValidationError] = useState<string | undefined>(undefined);
  const saveFailure = useSaveFailure(settingSaveKey(setting.key));
  const noteId = `${setting.key}-note`;

  function renderNote() {
    if (validationError) return <FieldNote tone="error" id={noteId}>{validationError}</FieldNote>;
    // The reason is in the save pill, which also offers the retry.
    if (saveFailure) return <FieldNote tone="error" id={noteId}>Not saved, so the previous value is back.</FieldNote>;
    if (setting.key === 'LLM_BASE_URL' && setting.value.trim() === '') return <FieldNote tone="caution" id={noteId}>Enter an address, or the API can't be used.</FieldNote>;
    if (modelLists.api.error && setting.key === (KEY_REFUSED.test(modelLists.api.error) ? 'LLM_API_KEY' : 'LLM_BASE_URL')) {
      return <FieldNote tone="caution" id={noteId}>{`Couldn't list this API's models: ${modelLists.api.error}`}</FieldNote>;
    }
    if (isModelMissing(setting, modelLists.ollama.models)) {
      return (
        <FieldNote tone="caution" id={noteId}>
          <MissingModelHint model={setting.value} />
        </FieldNote>
      );
    }
    if (setting.key === SHADOW_MODE_KEY && setting.value === '1') return <FieldNote tone="caution">No messages are being moderated.</FieldNote>;
    return undefined;
  }

  const field = (
    <SettingField
      setting={setting}
      pending={pending}
      modelLists={modelLists}
      invalid={validationError !== undefined}
      noteId={noteId}
      onSave={onSave}
      onValidationChange={setValidationError}
    />
  );
  const fullWidth = setting.options !== undefined;

  return (
    <SettingRow
      title={setting.label}
      description={setting.description}
      control={fullWidth ? undefined : field}
      note={renderNote()}
    >
      {fullWidth && field}
      {STRIKE_LIMIT_KEYS.includes(setting.key) && <StrikeSteps limit={Number(setting.value)} blockMs={firstBlock.ms} blocksGrow={firstBlock.grows} />}
    </SettingRow>
  );
}

interface ModelChainItemProps {
  setting: Setting;
  models: string[];
  list: ModelList;
  hasAddress: boolean;
  fallsBack: boolean;
  onChange: (models: string[]) => void;
}

function ModelChainItem({ setting, models, list, hasAddress, fallsBack, onChange }: ModelChainItemProps) {
  const saveFailure = useSaveFailure(MODEL_CHAIN_SAVE_KEY);

  function renderNote() {
    if (saveFailure) return <FieldNote tone="error">Not saved, so the previous list is back.</FieldNote>;
    if (!hasAddress) return <FieldNote tone="caution">Enter the API address first.</FieldNote>;
    if (models.length === 0) return <FieldNote tone="caution">{fallsBack ? 'Until you add a model, this machine checks messages.' : 'Until you add a model, messages go through unchecked.'}</FieldNote>;
    return undefined;
  }

  return (
    <SettingRow title={setting.label} description={setting.description} note={renderNote()}>
      {(hasAddress || models.length > 0) && <ModelChain models={models} list={list} saveFailed={saveFailure !== undefined} onChange={onChange} />}
    </SettingRow>
  );
}

const SHARED_LIMIT_KEY = 'LLM_TIMEOUT_MS';
const MS_PER_SECOND = 1000;

/** How the server splits the limit: evenly, over the models still to be asked. */
function withSharedLimit(setting: Setting, modelCount: number): Setting {
  if (setting.key !== SHARED_LIMIT_KEY || modelCount < 2) return setting;
  const seconds = Math.floor(Number(setting.value) / modelCount / MS_PER_SECOND);
  return seconds < 1 ? setting : { ...setting, description: `${setting.description} With ${modelCount} models, the first gets about ${seconds} second${seconds === 1 ? '' : 's'}.` };
}

export function SettingsPanel({ isDesktop, ghosted = false }: SettingsPanelProps) {
  const { settings, loading, error, pendingKeys, secretSaves, refresh, save, saveModelChain } = useSettingsList();
  const valueOf = (key: string) => settings.find((setting) => setting.key === key)?.value ?? '';
  const provider: LlmProvider = valueOf('LLM_PROVIDER') === 'openai' ? 'openai' : 'ollama';
  const usesApi = provider === 'openai' && valueOf('LLM_BASE_URL') !== '';
  const modelLists = {
    ollama: useInstalledModels('ollama', valueOf('OLLAMA_HOST') || null),
    api: useInstalledModels('api', usesApi ? [valueOf('LLM_BASE_URL'), valueOf('LLM_API_KEY'), secretSaves].join('\n') : null),
  };
  const blocksGrow = valueOf('BLOCK_BACKOFF') === '1';
  const firstBlock = { ms: Number(valueOf(blocksGrow ? 'BLOCK_BACKOFF_BASE_MS' : 'BLOCK_DURATION_MS')), grows: blocksGrow };
  const modelChain = useModelChain(modelChainOf(settings), saveModelChain);
  const pushAlerts = usePushAlerts();

  function renderItem(setting: Setting) {
    if (setting.key === 'LLM_MODEL') {
      return <ModelChainItem key={setting.key} setting={setting} models={modelChain.models} list={modelLists.api} hasAddress={usesApi} fallsBack={valueOf('LLM_FALLBACK') === '1'} onChange={modelChain.change} />;
    }
    return <SettingItem key={setting.key} setting={withSharedLimit(setting, modelChain.models.length)} pending={pendingKeys.has(setting.key)} modelLists={modelLists} firstBlock={firstBlock} onSave={save} />;
  }

  function renderGroup({ title, settings: mainSettings, more, moreAbout }: SettingsGroup) {
    const pushRow = title === NOTIFICATIONS_TITLE && pushAlerts.status !== 'hidden' && <PushAlertsRow {...pushAlerts} status={pushAlerts.status} />;
    // Nothing to fold away under.
    if (!pushRow && mainSettings.length === 0) return <RowGroup key={title} title={title}>{more.map(renderItem)}</RowGroup>;

    const missingModel = more.find((setting) => isModelMissing(setting, modelLists.ollama.models));
    return (
      <RowGroup key={title} title={title}>
        {pushRow}
        {mainSettings.map(renderItem)}
        {more.length > 0 && (
          <Disclosure title="More options" about={title} description={moreAbout} attention={missingModel && `${missingModel.label}: ${missingModel.value} isn't installed.`}>
            <Rows>{more.map(renderItem)}</Rows>
          </Disclosure>
        )}
      </RowGroup>
    );
  }

  return (
    <Page label="Settings" isDesktop={isDesktop}>
      {error && <ErrorBanner error={{ title: "Couldn't load settings", description: error, retry: refresh }} />}
      <GhostSwap ghosted={ghosted} ready={!loading} ghost={<SettingsGhost />}>
        {!loading && (
          <div className="grid flex-none animate-in duration-200 fade-in-0 items-start gap-6 @min-[75rem]:grid-cols-2 @min-[75rem]:gap-3">
            {layOutSettings(settings).map((groups) => (
              <div key={groups[0].title} className="flex min-w-0 flex-col gap-6">
                {groups.map(renderGroup)}
              </div>
            ))}
          </div>
        )}
      </GhostSwap>
    </Page>
  );
}
