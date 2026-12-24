import { Fragment, useEffect, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { ErrorBanner } from './ErrorBanner';
import { FieldNote } from './FieldNote';
import { Page } from './Page';
import { GlassSwitch } from './GlassSwitch';
import { SettingRow } from './SettingRow';
import { PushAlertsRow } from './PushAlertsRow';
import { ModelSelect } from './ModelSelect';
import { MissingModelHint } from './MissingModelHint';
import { MODEL_SETTINGS, isModelMissing } from '@/lib/modelSettings';
import { useInstalledModels, type InstalledModel } from '@/lib/useInstalledModels';
import { usePushAlerts } from '@/lib/usePushAlerts';
import { useSaveFailure } from '@/lib/useSaveFeedback';
import { settingSaveKey, useSettingsList } from '@/lib/useSettings';
import { SHADOW_MODE_KEY } from '@/lib/useShadowMode';
import type { Setting } from '@/lib/types';

const NTFY_URL_KEY = 'ALERT_NTFY_URL';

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

interface SettingItemProps {
  setting: Setting;
  pending: boolean;
  installedModels: InstalledModel[] | null;
  onSave: (setting: Setting, value: string) => Promise<boolean>;
}

interface SettingFieldProps extends SettingItemProps {
  invalid: boolean;
  noteId: string;
  onValidationChange: (error: string | undefined) => void;
}

function SettingField({ setting, pending, installedModels, invalid, noteId, onSave, onValidationChange }: SettingFieldProps) {
  const [draft, setDraft] = useState(setting.value);
  const lastSyncedValue = useRef(setting.value);

  // A live update from elsewhere only applies while there's no unsaved local edit.
  useEffect(() => {
    if (draft === lastSyncedValue.current) setDraft(setting.value);
    lastSyncedValue.current = setting.value;
  }, [setting.value]);

  async function commit(next: string) {
    const ok = await onSave(setting, next);
    // A rejected value was never applied, so the field goes back to what the server holds.
    const synced = ok ? next : setting.value;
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

  const modelSetting = MODEL_SETTINGS[setting.key];
  if (modelSetting && installedModels) {
    return (
      <ModelSelect
        value={draft}
        models={installedModels}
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
      type={setting.type === 'string' ? 'text' : 'number'}
      step={setting.type === 'float' ? 'any' : undefined}
      min={setting.min}
      disabled={pending}
      aria-label={setting.label}
      aria-invalid={invalid || undefined}
      aria-describedby={noteId}
      className="w-40 bg-background"
      onChange={(e) => {
        setDraft(e.target.value);
        onValidationChange(undefined);
      }}
      onBlur={() => {
        const validationError = draft === setting.value ? undefined : clientValidationError(setting, draft);
        onValidationChange(validationError);
        if (draft === setting.value || validationError) return;
        commit(draft);
      }}
    />
  );
}

function SettingItem({ setting, pending, installedModels, onSave }: SettingItemProps) {
  const [validationError, setValidationError] = useState<string | undefined>(undefined);
  const saveFailure = useSaveFailure(settingSaveKey(setting.key));
  const noteId = `${setting.key}-note`;

  function renderNote() {
    if (validationError) return <FieldNote tone="error" id={noteId}>{validationError}</FieldNote>;
    // The reason is in the save pill, which also offers the retry.
    if (saveFailure) return <FieldNote tone="error" id={noteId}>Not saved, so the previous value is back.</FieldNote>;
    if (isModelMissing(setting, installedModels)) {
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
          installedModels={installedModels}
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
  const installedModels = useInstalledModels();
  const pushAlerts = usePushAlerts();

  function renderSection(section: Setting['section']) {
    const sectionSettings = settings.filter((s) => s.section === section);
    if (sectionSettings.length === 0) return null;
    return (
      <section key={section}>
        <h2 className="px-4 pb-2 font-semibold">{SECTION_TITLES[section]}</h2>
        <div className="rounded-2xl bg-group px-4">
          {sectionSettings.map((setting, i) => (
            <Fragment key={setting.key}>
              {i > 0 && <Separator />}
              {setting.key === NTFY_URL_KEY && pushAlerts.status !== 'hidden' && (
                <>
                  <PushAlertsRow {...pushAlerts} status={pushAlerts.status} />
                  <Separator />
                </>
              )}
              <SettingItem setting={setting} pending={pendingKeys.has(setting.key)} installedModels={installedModels} onSave={save} />
            </Fragment>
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
