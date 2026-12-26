import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';

process.env.DB_PATH = 'data/test-settings.test.sqlite';

const { getRawSetting, getNumberSetting, getBoolSetting, setSetting, setModelChain, listSettings, ensureDefaultsSeeded, migrateShadowModeFromEnv, normalizeLegacyBoolSettings, getRawValue, setRawValue } =
  await import('./settings.ts');
const { getDb } = await import('./db.ts');
const { SETTINGS } = await import('./settings.ts');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

test('getRawSetting returns the manifest default when no row exists', () => {
  assert.equal(getRawSetting('STRIKE_THRESHOLD'), '3');
});

test('getRawSetting throws for a key not in the manifest', () => {
  assert.throws(() => getRawSetting('NOT_A_REAL_SETTING'));
});

test('setSetting persists a value that getRawSetting then reflects', () => {
  assert.deepEqual(setSetting('STRIKE_THRESHOLD', '5'), { ok: true });
  assert.equal(getRawSetting('STRIKE_THRESHOLD'), '5');
  assert.equal(getNumberSetting('STRIKE_THRESHOLD'), 5);
});

test('setSetting rejects an unknown key', () => {
  const result = setSetting('NOT_A_REAL_SETTING', '1');
  assert.equal(result.ok, false);
});

test('setSetting rejects a non-numeric value for an int setting', () => {
  const result = setSetting('BUFFER_WINDOW_MS', 'soon');
  assert.equal(result.ok, false);
});

test('setSetting rejects a non-integer value for an int setting', () => {
  const result = setSetting('BUFFER_WINDOW_MS', '7.5');
  assert.equal(result.ok, false);
});

test('setSetting accepts a non-integer value for a float setting', () => {
  assert.deepEqual(setSetting('WARNING_TEMPERATURE', '0.7'), { ok: true });
  assert.equal(getNumberSetting('WARNING_TEMPERATURE'), 0.7);
});

test('setSetting accepts an empty string for a blank-default string setting', () => {
  assert.deepEqual(setSetting('WARNING_MODEL', ''), { ok: true });
  assert.equal(getRawSetting('WARNING_MODEL'), '');
});

test('setSetting rejects an empty value for a required string setting', () => {
  const result = setSetting('WARNING_MESSAGE', '');
  assert.equal(result.ok, false);
  assert.equal(getRawSetting('WARNING_MESSAGE'), "That message was removed for violating this chat's policy.");
});

test('setSetting rejects a value below a setting\'s declared minimum', () => {
  const result = setSetting('CLASSIFIER_TIMEOUT_MS', '-1');
  assert.equal(result.ok, false);
});

test('setSetting rejects Infinity for a float setting', () => {
  const result = setSetting('WARNING_TEMPERATURE', 'Infinity');
  assert.equal(result.ok, false);
});

test('setSetting accepts a setting\'s declared minimum value itself', () => {
  assert.deepEqual(setSetting('BUFFER_WINDOW_MS', '0'), { ok: true });
  assert.equal(getNumberSetting('BUFFER_WINDOW_MS'), 0);
});

test('SHADOW_MODE defaults to on', () => {
  assert.equal(getBoolSetting('SHADOW_MODE'), true);
});

test('setSetting accepts "0"/"1" for a bool setting and rejects anything else', () => {
  assert.deepEqual(setSetting('SHADOW_MODE', '0'), { ok: true });
  assert.equal(getBoolSetting('SHADOW_MODE'), false);
  const result = setSetting('SHADOW_MODE', 'false');
  assert.equal(result.ok, false);
  assert.equal(getBoolSetting('SHADOW_MODE'), false); // rejected value never applied
  setSetting('SHADOW_MODE', '1');
});

function clearRow(key) {
  getDb().prepare('DELETE FROM settings WHERE key = ?').run(key);
}

test('migrateShadowModeFromEnv is a no-op when SHADOW_MODE is unset in the environment', () => {
  clearRow('SHADOW_MODE');
  delete process.env.SHADOW_MODE;
  migrateShadowModeFromEnv();
  assert.equal(getRawValue('SHADOW_MODE'), undefined);
});

test('migrateShadowModeFromEnv carries over SHADOW_MODE=1 from the environment when no row exists yet', () => {
  clearRow('SHADOW_MODE');
  process.env.SHADOW_MODE = '1';
  migrateShadowModeFromEnv();
  assert.equal(getRawValue('SHADOW_MODE'), '1');
  delete process.env.SHADOW_MODE;
});

test('migrateShadowModeFromEnv carries over any non-"1" env value as "0", matching the old env-var contract', () => {
  clearRow('SHADOW_MODE');
  process.env.SHADOW_MODE = '0';
  migrateShadowModeFromEnv();
  assert.equal(getRawValue('SHADOW_MODE'), '0');
  delete process.env.SHADOW_MODE;
});

test('migrateShadowModeFromEnv never overwrites an existing row, even if the env var disagrees', () => {
  clearRow('SHADOW_MODE');
  setRawValue('SHADOW_MODE', '0');
  process.env.SHADOW_MODE = '1';
  migrateShadowModeFromEnv();
  assert.equal(getRawValue('SHADOW_MODE'), '0');
  delete process.env.SHADOW_MODE;
  setRawValue('SHADOW_MODE', '1'); // restore for tests after this one
});

test('normalizeLegacyBoolSettings turns a seeded "true" into "1" so the switch reads on', () => {
  setRawValue('NUISANCE_CALL_AUTO_REJECT', 'true');
  assert.equal(getBoolSetting('NUISANCE_CALL_AUTO_REJECT'), false);

  normalizeLegacyBoolSettings();

  assert.equal(getRawValue('NUISANCE_CALL_AUTO_REJECT'), '1');
  assert.equal(getBoolSetting('NUISANCE_CALL_AUTO_REJECT'), true);
});

test('normalizeLegacyBoolSettings turns "false" into "0" and leaves valid values alone', () => {
  setRawValue('NUISANCE_CALL_AUTO_REJECT', 'false');
  setRawValue('SHADOW_MODE', '0');

  normalizeLegacyBoolSettings();

  assert.equal(getRawValue('NUISANCE_CALL_AUTO_REJECT'), '0');
  assert.equal(getRawValue('SHADOW_MODE'), '0');
});

test('a fresh install defaults nuisance-call auto-reject to on', () => {
  assert.equal(SETTINGS.find((def) => def.key === 'NUISANCE_CALL_AUTO_REJECT')?.default, '1');
});

test('listSettings returns every manifest key with its current value and default', () => {
  const views = listSettings();
  assert.ok(views.length > 0);
  const threshold = views.find((v) => v.key === 'STRIKE_THRESHOLD');
  assert.equal(threshold.default, '3');
  assert.equal(threshold.value, '5'); // set above
});

test('ensureDefaultsSeeded seeds every manifest key without overwriting an existing value', () => {
  ensureDefaultsSeeded();
  assert.equal(getRawSetting('STRIKE_THRESHOLD'), '5'); // untouched, set earlier in this file
  assert.equal(getRawSetting('CLASSIFIER_HISTORY_LIMIT'), '10'); // seeded default, never set
});

test('getRawValue/setRawValue work for a key outside the manifest', () => {
  assert.equal(getRawValue('GLOBAL_POLICY'), undefined);
  setRawValue('GLOBAL_POLICY', 'be nice');
  assert.equal(getRawValue('GLOBAL_POLICY'), 'be nice');
});
test('a setting with a fixed set of options rejects anything outside it', () => {
  assert.deepEqual(setSetting('LLM_PROVIDER', 'openai'), { ok: true });
  assert.equal(setSetting('LLM_PROVIDER', 'carrier-pigeon').ok, false);
  assert.equal(getRawSetting('LLM_PROVIDER'), 'openai');
  setSetting('LLM_PROVIDER', 'ollama');
});

test('moving the API to another server forgets the key saved for the old one', () => {
  setSetting('LLM_BASE_URL', '');
  setSetting('LLM_API_KEY', 'sk-one');
  setSetting('LLM_BASE_URL', 'https://one.example/v1');
  assert.equal(getRawSetting('LLM_API_KEY'), 'sk-one', 'a key entered before the first URL is kept');

  setSetting('LLM_BASE_URL', 'https://one.example/api/v1');
  assert.equal(getRawSetting('LLM_API_KEY'), 'sk-one', 'a new path on the same server keeps it');

  setSetting('LLM_BASE_URL', 'https://two.example/v1');
  assert.equal(getRawSetting('LLM_API_KEY'), '');
});

test('a secret setting is stored but only ever listed as a mask, and the mask never overwrites it', () => {
  const view = () => listSettings().find((s) => s.key === 'LLM_API_KEY');
  assert.equal(view()?.value, '');

  setSetting('LLM_API_KEY', 'sk-test-123');
  assert.equal(getRawSetting('LLM_API_KEY'), 'sk-test-123');
  assert.equal(view()?.value, '••••••••');
  assert.equal(view()?.secret, true);

  assert.deepEqual(setSetting('LLM_API_KEY', '••••••••'), { ok: true });
  assert.equal(getRawSetting('LLM_API_KEY'), 'sk-test-123');

  setSetting('LLM_API_KEY', '');
  assert.equal(view()?.value, '');
});

// Deliberately the last test in this file: it breaks the shared connection
// on purpose and node:sqlite/db.ts have no clean way to recover it (closeDb()
// itself calls .close() again on an already-closed handle and throws before
// resetting its module state), so every test after this one would fail too.
test('the model chain is stored as a first model and its backups, without blanks or repeats', () => {
  assert.deepEqual(setModelChain([' gpt-oss-120b ', 'qwen3.8-27b', '', 'gpt-oss-120b', 'auto']), { ok: true });
  assert.equal(getRawSetting('LLM_MODEL'), 'gpt-oss-120b');
  assert.equal(getRawSetting('LLM_BACKUP_MODELS'), 'qwen3.8-27b, auto');
});

test('a model name with a comma is refused, and the saved chain stays', () => {
  setModelChain(['gpt-oss-120b', 'auto']);
  assert.equal(setModelChain(['a,b']).ok, false);
  assert.equal(getRawSetting('LLM_MODEL'), 'gpt-oss-120b');
  assert.equal(getRawSetting('LLM_BACKUP_MODELS'), 'auto');
});

test('an empty model chain clears both settings', () => {
  assert.deepEqual(setModelChain([]), { ok: true });
  assert.equal(getRawSetting('LLM_MODEL'), '');
  assert.equal(getRawSetting('LLM_BACKUP_MODELS'), '');
});

test('a settings read failure fails open to the manifest default instead of throwing', () => {
  setSetting('STRIKE_THRESHOLD', '5');
  getDb().close(); // simulates a DB failure (e.g. a locked/corrupt file) for the next read
  assert.doesNotThrow(() => getRawSetting('STRIKE_THRESHOLD'));
  assert.equal(getRawSetting('STRIKE_THRESHOLD'), '3'); // falls back to the default, not the '5' just persisted
});
