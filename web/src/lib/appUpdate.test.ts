import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { builtFiles, watchForUpdate } from './appUpdate';
import { subscribeControlEvents } from './controlEvents';

vi.mock('./controlEvents', () => ({ subscribeControlEvents: vi.fn(() => () => {}) }));

const page = (hash: string) => `<link rel="stylesheet" crossorigin href="/assets/index-${hash}.css"><script type="module" crossorigin src="/assets/index-${hash}.js"></script>`;

let served: Response | Error;
let stop: () => void;
const onUpdate = vi.fn();

async function connect(): Promise<void> {
  vi.mocked(subscribeControlEvents).mock.lastCall?.[0].onLiveChange?.(true);
  await new Promise((resolve) => setTimeout(resolve));
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('document', new EventTarget());
  vi.stubGlobal('fetch', async () => {
    if (served instanceof Error) throw served;
    return served;
  });
  onUpdate.mockClear();
  stop = watchForUpdate(builtFiles(page('old')), onUpdate);
});

afterEach(() => {
  stop();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('reports another build once the connection is back', async () => {
  served = new Response(page('new'));
  await connect();
  expect(onUpdate).toHaveBeenCalledOnce();
});

test('stays silent for the same build, an error page, a page that is not the app, and a dropped request', async () => {
  for (const answer of [new Response(page('old')), new Response(page('new'), { status: 502 }), new Response('<h1>Sign in</h1>'), new Error('offline')]) {
    served = answer;
    await connect();
  }
  expect(onUpdate).not.toHaveBeenCalled();
});

test('reports nothing after it was stopped', async () => {
  served = new Response(page('new'));
  stop();
  await connect();
  expect(onUpdate).not.toHaveBeenCalled();
});
