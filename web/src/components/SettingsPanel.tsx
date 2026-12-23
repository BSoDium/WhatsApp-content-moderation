import { useEffect, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { ErrorBanner } from './ErrorBanner';
import { Page } from './Page';
import { GlassSwitch } from './GlassSwitch';
import { SettingRow } from './SettingRow';
import { ModelSelect } from './ModelSelect';
import { MissingModelHint } from './MissingModelHint';
import { MODEL_SETTINGS, isModelMissing } from '@/lib/modelSettings';
import { useInstalledModels, type InstalledModel } from '@/lib/useInstalledModels';
import { useSettingsList, type SaveStatus } from '@/lib/useSettings';
import type { Setting } from '@/lib/types';

interface SettingsPanelProps {
  isDesktop: boolean;
  // The status is shown under the page title, which belongs to the app's header.
  onSaveStatusChange: (status: SaveStatus) => void;
}

const SECTION_TITLES: Record<Setting['section'], string> = {
  general: 'General',
  classifier: 'Classifier',
  warning: 'Warning messages',
  strikes: 'Strikes & blocking',
  calls: 'Nuisance calls',
};

// Stacked, or side by side on a wide page. Fixed rather than balanced by CSS columns, so an error message can't push a section across while it is being edited.
const SECTION_COLUMNS: Setting['section'][][] = [
  ['general', 'classifier', 'warning'],
  ['strikes', 'calls'],
];

// Mirrors validateValue() in src/store/settings.ts; the server's check stays authoritative.
function clientValidationError(setting: Setting, raw: string): string | undefined {
  if (setting.type === 'string') {
    if (setting.required && raw.trim() === '') return `${setting.label} must not be empty`;
    return undefined;
  }
  const num = Number(raw);
  if (raw.trim() === '' || Number.isNaN(num) || !Number.isFinite(num)) return `${setting.label} must be a number`;
  if (setting.type === 'int' && !Number.isInteger(num)) return `${setting.label} must be an integer`;
  if (setting.min !== undefined && num < setting.min) return `${setting.label} must be at least ${setting.min}`;
  return undefined;
}

interface SettingFieldProps {
  setting: Setting;
  pending: boolean;
  installedModels: InstalledModel[] | null;
  onSave: (key: string, value: string) => Promise<boolean>;
  onValidationChange: (key: string, error: string | undefined) => void;
}

function SettingField({ setting, pending, installedModels, onSave, onValidationChange }: SettingFieldProps) {
  const [draft, setDraft] = useState(setting.value);
  const lastSyncedValue = useRef(setting.value);

  // A live update from elsewhere only applies while there's no unsaved local edit.
  useEffect(() => {
    if (draft === lastSyncedValue.current) setDraft(setting.value);
    lastSyncedValue.current = setting.value;
  }, [setting.value]);

  async function commit(next: string) {
    const ok = await onSave(setting.key, next);
    // A rejected value was never applied, so revert instead of leaving invalid text with no other sign the edit failed.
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
      className="w-40 bg-background"
      onChange={(e) => {
        setDraft(e.target.value);
        onValidationChange(setting.key, undefined);
      }}
      onBlur={() => {
        if (draft === setting.value) return;
        const validationError = clientValidationError(setting, draft);
        onValidationChange(setting.key, validationError);
        if (validationError) return;
        commit(draft);
      }}
    />
  );
}

export function SettingsPanel({ isDesktop, onSaveStatusChange }: SettingsPanelProps) {
  const { settings, loading, error, pendingKeys, saveStatus, refresh, save } = useSettingsList();
  const installedModels = useInstalledModels();
  const [validationErrors, setValidationErrors] = useState<Record<string, string | undefined>>({});

  useEffect(() => {
    onSaveStatusChange(saveStatus);
    return () => onSaveStatusChange('idle');
  }, [saveStatus, onSaveStatusChange]);

  function setValidationError(key: string, validationError: string | undefined) {
    setValidationErrors((prev) => (prev[key] === validationError ? prev : { ...prev, [key]: validationError }));
  }

  function renderSection(section: Setting['section']) {
    const sectionSettings = settings.filter((s) => s.section === section);
    if (sectionSettings.length === 0) return null;
    return (
      <section key={section}>
        <h2 className="px-4 pb-2 font-semibold">{SECTION_TITLES[section]}</h2>
        <div className="rounded-2xl bg-group px-4">
          {sectionSettings.map((setting, i) => (
            <div key={setting.key}>
              {i > 0 && <Separator />}
              <SettingRow
                title={setting.label}
                description={setting.description}
                control={<SettingField setting={setting} pending={pendingKeys.has(setting.key)} installedModels={installedModels} onSave={save} onValidationChange={setValidationError} />}
                error={validationErrors[setting.key] ?? (isModelMissing(setting, installedModels) ? <MissingModelHint model={setting.value} /> : undefined)}
              />
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <Page label="Settings" isDesktop={isDesktop}>
      {error && <ErrorBanner error={{ ...error, retry: refresh }} onDismiss={() => {}} />}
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
