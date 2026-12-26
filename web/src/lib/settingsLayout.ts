import { API_SETTINGS } from './modelSettings';
import type { Setting } from './types';

export interface SettingsGroup {
  title: string;
  // What most people need, always in view.
  settings: Setting[];
  // The second level, closed until asked for.
  more: Setting[];
  // What the second level is about, for someone deciding whether to look.
  moreAbout: string;
}

interface GroupPlan {
  title: string;
  main: string[];
  more: string[];
  moreAbout: string;
}

export const NOTIFICATIONS_TITLE = 'Notifications';

const GROWING_BLOCK_SETTINGS = ['BLOCK_BACKOFF_BASE_MS', 'BLOCK_BACKOFF_FACTOR', 'BLOCK_BACKOFF_MAX_MS', 'BLOCK_BACKOFF_RESET_MS'];

// Side by side on a wide page, stacked otherwise.
const COLUMNS: GroupPlan[][] = [
  [
    {
      title: 'Moderation',
      main: ['SHADOW_MODE', 'USER_NAMES'],
      more: ['BUFFER_WINDOW_MS', 'CLASSIFIER_HISTORY_LIMIT', 'REMOVED_CONTEXT_WINDOW_MS', 'MISSED_MESSAGE_MAX_AGE_MS'],
      moreAbout: 'What is read along with a message, and catching up after an outage.',
    },
    {
      title: 'AI model',
      main: ['LLM_PROVIDER', 'LLM_BASE_URL', 'LLM_API_KEY', 'LLM_MODEL', 'LLM_FALLBACK', 'OLLAMA_MODEL'],
      more: ['LLM_TIMEOUT_MS', 'CLASSIFIER_TIMEOUT_MS', 'OLLAMA_HOST', 'RULE_PROPOSER_MODEL', 'RULE_PROPOSER_TIMEOUT_MS', 'CLASSIFIER_DEBUG'],
      moreAbout: 'Time limits, rule suggestions and debugging.',
    },
  ],
  [
    {
      title: 'Strikes and blocks',
      main: ['STRIKE_THRESHOLD', 'STRIKE_DECAY_MS', 'BLOCK_BACKOFF', 'BLOCK_DURATION_MS', 'BLOCK_BACKOFF_BASE_MS'],
      more: ['STRIKE_COOLDOWN_MS', 'BLOCK_BACKOFF_FACTOR', 'BLOCK_BACKOFF_MAX_MS', 'BLOCK_BACKOFF_RESET_MS', 'BLOCK_JITTER_MS', 'UNBLOCK_POLL_INTERVAL_MS'],
      moreAbout: 'Time between strikes, and when exactly blocks end.',
    },
    {
      title: 'Calls',
      main: ['NUISANCE_CALL_THRESHOLD', 'NUISANCE_CALL_AUTO_REJECT'],
      more: ['NUISANCE_CALL_STRIKE_THRESHOLD', 'UNANSWERED_CALL_DECAY_MS', 'NUISANCE_CALL_WARNING_MESSAGE'],
      moreAbout: 'Call strikes, and the backup warning.',
    },
    {
      title: 'Warnings',
      main: ['WARNING_GENERATED'],
      more: ['WARNING_MESSAGE', 'WARNING_MODEL', 'WARNING_TIMEOUT_MS', 'WARNING_MAX_LENGTH', 'WARNING_MAX_TOKENS', 'WARNING_TEMPERATURE', 'WARNING_REPEAT_PENALTY'],
      moreAbout: 'The backup text, and how the model writes.',
    },
    { title: NOTIFICATIONS_TITLE, main: [], more: ['ALERT_NTFY_URL'], moreAbout: 'Alerts through the ntfy app.' },
  ],
];

// Edited as one list with LLM_MODEL, so it has no row of its own.
const MODEL_BACKUPS = 'LLM_BACKUP_MODELS';
const PLACED = new Set([MODEL_BACKUPS, ...COLUMNS.flat().flatMap(({ main, more }) => [...main, ...more])]);

/** Sorts the settings by subject, each with what most people need and a second level, leaving out those that currently have no effect. A setting without a place ends up in a last group of its own. */
export function layOutSettings(settings: Setting[]): SettingsGroup[][] {
  const byKey = new Map(settings.map((setting) => [setting.key, setting]));
  const usesApi = byKey.get('LLM_PROVIDER')?.value === 'openai';
  const usesLocalModel = !usesApi || byKey.get('LLM_FALLBACK')?.value === '1';
  const blocksGrow = byKey.get('BLOCK_BACKOFF')?.value === '1';

  function isRelevant(key: string): boolean {
    if (API_SETTINGS.includes(key)) return usesApi;
    if (key === 'OLLAMA_MODEL') return usesLocalModel;
    if (GROWING_BLOCK_SETTINGS.includes(key)) return blocksGrow;
    return key !== 'BLOCK_DURATION_MS' || !blocksGrow;
  }

  function pick(keys: string[]): Setting[] {
    return keys.filter(isRelevant).flatMap((key) => byKey.get(key) ?? []);
  }

  const columns = COLUMNS.map((groups) =>
    groups.map(({ title, main, more, moreAbout }) => ({
      title,
      settings: pick(main),
      more: pick(more),
      moreAbout,
    })),
  );
  const unplaced = settings.filter(({ key }) => !PLACED.has(key));
  if (unplaced.length > 0) columns[columns.length - 1].push({ title: 'Other', settings: unplaced, more: [], moreAbout: '' });
  return columns;
}

function blankSetting(key: string): Setting {
  return { key, value: '' } as Setting;
}

/** How many rows each group shows at first, column by column, before the settings are loaded: as if every choice were at its default. */
export function outlineSettings(): number[][] {
  return layOutSettings([...PLACED].map(blankSetting)).map((groups) => groups.map(({ settings, more }) => settings.length + (more.length > 0 ? 1 : 0)));
}
