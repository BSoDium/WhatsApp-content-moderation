import { API_SETTINGS } from './modelSettings';
import type { Setting } from './types';

export interface SettingsGroup {
  title: string;
  settings: Setting[];
}

export interface SettingsLayout {
  // Side by side on a wide page, stacked otherwise.
  main: SettingsGroup[][];
  advanced: SettingsGroup[][];
}

type GroupKeys = [title: string, keys: string[]];

export const NOTIFICATIONS_TITLE = 'Notifications';
const OTHER_TITLE = 'Other';

const GROWING_BLOCK_SETTINGS = ['BLOCK_BACKOFF_BASE_MS', 'BLOCK_BACKOFF_FACTOR', 'BLOCK_BACKOFF_MAX_MS', 'BLOCK_BACKOFF_RESET_MS'];

const MAIN: GroupKeys[][] = [
  [
    ['Moderation', ['SHADOW_MODE', 'USER_NAMES']],
    ['Strikes and blocks', ['STRIKE_THRESHOLD', 'STRIKE_DECAY_MS', 'BLOCK_BACKOFF', 'BLOCK_DURATION_MS', 'BLOCK_BACKOFF_BASE_MS']],
  ],
  [
    ['Calls', ['NUISANCE_CALL_THRESHOLD', 'NUISANCE_CALL_AUTO_REJECT']],
    [NOTIFICATIONS_TITLE, []],
    ['AI model', ['LLM_PROVIDER', 'LLM_BASE_URL', 'LLM_API_KEY', 'LLM_MODEL', 'OLLAMA_MODEL']],
  ],
];

const ADVANCED: GroupKeys[][] = [
  [
    ['Checking messages', ['LLM_FALLBACK', 'OLLAMA_MODEL', 'OLLAMA_HOST', 'LLM_TIMEOUT_MS', 'CLASSIFIER_TIMEOUT_MS', 'BUFFER_WINDOW_MS', 'CLASSIFIER_HISTORY_LIMIT', 'REMOVED_CONTEXT_WINDOW_MS', 'MISSED_MESSAGE_MAX_AGE_MS', 'CLASSIFIER_DEBUG']],
    ['Rule suggestions', ['RULE_PROPOSER_MODEL', 'RULE_PROPOSER_TIMEOUT_MS']],
    [NOTIFICATIONS_TITLE, ['ALERT_NTFY_URL']],
  ],
  [
    ['Strikes and blocks', ['STRIKE_COOLDOWN_MS', 'BLOCK_BACKOFF_FACTOR', 'BLOCK_BACKOFF_MAX_MS', 'BLOCK_BACKOFF_RESET_MS', 'BLOCK_JITTER_MS', 'UNBLOCK_POLL_INTERVAL_MS']],
    ['Calls', ['NUISANCE_CALL_STRIKE_THRESHOLD', 'UNANSWERED_CALL_DECAY_MS', 'NUISANCE_CALL_WARNING_MESSAGE']],
    ['Warning messages', ['WARNING_MESSAGE', 'WARNING_GENERATED', 'WARNING_MODEL', 'WARNING_TIMEOUT_MS', 'WARNING_TEMPERATURE', 'WARNING_MAX_TOKENS', 'WARNING_REPEAT_PENALTY', 'WARNING_MAX_LENGTH']],
  ],
];

const PLACED = new Set([...MAIN, ...ADVANCED].flat().flatMap(([, keys]) => keys));

/** Sorts the settings into what a new user needs and the rest, leaving out those that currently have no effect. A setting without a place ends up last under Advanced. */
export function layOutSettings(settings: Setting[]): SettingsLayout {
  const byKey = new Map(settings.map((setting) => [setting.key, setting]));
  const usesApi = byKey.get('LLM_PROVIDER')?.value === 'openai';
  const blocksGrow = byKey.get('BLOCK_BACKOFF')?.value === '1';

  function isRelevant(key: string): boolean {
    if (API_SETTINGS.includes(key)) return usesApi;
    if (GROWING_BLOCK_SETTINGS.includes(key)) return blocksGrow;
    return key !== 'BLOCK_DURATION_MS' || !blocksGrow;
  }

  function fill(columns: GroupKeys[][], placedElsewhere: string): SettingsGroup[][] {
    return columns.map((groups) =>
      groups.map(([title, keys]) => ({
        title,
        settings: keys.filter((key) => key !== placedElsewhere && isRelevant(key)).flatMap((key) => byKey.get(key) ?? []),
      })),
    );
  }

  // The local model does the work, or only stands in for the API.
  const main = fill(MAIN, usesApi ? 'OLLAMA_MODEL' : '');
  const advanced = fill(ADVANCED, usesApi ? '' : 'OLLAMA_MODEL');
  const unplaced = settings.filter(({ key }) => !PLACED.has(key));
  if (unplaced.length > 0) advanced[advanced.length - 1].push({ title: OTHER_TITLE, settings: unplaced });
  return { main, advanced };
}
