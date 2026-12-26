// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModelPresets } from './ModelPresets';

const OFFERED = ['auto', 'gemini-3.5-flash', 'gpt-oss-120b', 'gpt-oss-20b', 'qwen3.8-27b', 'my-model'];

function Settings({ initial, offered = OFFERED }: { initial: string[]; offered?: string[] }) {
  const [models, setModels] = useState(initial);
  return (
    <>
      <ModelPresets models={models} offered={offered} onChange={setModels} />
      <output>{models.join()}</output>
    </>
  );
}

let root: Root;
let page: HTMLElement;

const chosen = () => page.querySelector('output')?.textContent;
const choice = (title: string) => [...page.querySelectorAll('button')].find((button) => button.textContent?.startsWith(title));
const show = (ui: React.ReactNode) => act(() => root.render(ui));
const press = (title: string) => act(() => choice(title)?.click());

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  page = document.createElement('div');
  root = createRoot(page);
});

afterEach(() => {
  act(() => root.unmount());
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('ModelPresets', () => {
  it('brings back a list made by hand after a preset was tried, also after a reload', () => {
    show(<Settings initial={['my-model', 'auto']} />);
    press('Balanced');
    expect(chosen()).toBe('gpt-oss-120b,qwen3.8-27b,auto');

    show(<Settings key="reloaded" initial={['gpt-oss-120b', 'qwen3.8-27b', 'auto']} />);
    press('Your own');
    expect(chosen()).toBe('my-model,auto');
  });

  it('keeps the list when the chosen preset is pressed again', () => {
    show(<Settings initial={['gpt-oss-120b', 'qwen3.8-27b', 'auto']} />);
    press('Balanced');
    expect(chosen()).toBe('gpt-oss-120b,qwen3.8-27b,auto');
  });

  it('can be made your own before anything is changed, and back', () => {
    show(<Settings initial={['gpt-oss-120b', 'qwen3.8-27b', 'auto']} />);
    press('Your own');
    expect(choice('Your own')?.getAttribute('aria-checked')).toBe('true');
    expect(chosen()).toBe('gpt-oss-120b,qwen3.8-27b,auto');
    press('Balanced');
    expect(choice('Balanced')?.getAttribute('aria-checked')).toBe('true');
  });

  it('shows nothing for a service whose models it does not know', () => {
    show(<Settings initial={[]} offered={['my-model', 'other-model']} />);
    expect(page.querySelector('button')).toBeNull();
  });
});
