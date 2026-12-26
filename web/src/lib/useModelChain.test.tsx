import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { useModelChain } from './useModelChain';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Chain = ReturnType<typeof useModelChain>;

function mount(saved: string[]) {
  const sent: string[][] = [];
  const answers: ((ok: boolean) => void)[] = [];
  const chain: { current: Chain | null } = { current: null };
  const save = (models: string[]) => {
    sent.push(models);
    return new Promise<boolean>((resolve) => answers.push(resolve));
  };
  function Probe({ onRender }: { onRender: (latest: Chain) => void }) {
    onRender(useModelChain(saved, save));
    return null;
  }
  act(() => createRoot(document.createElement('div')).render(createElement(Probe, { onRender: (latest) => (chain.current = latest) })));
  const change = (models: string[]) => act(async () => void chain.current?.change(models));
  const answer = (ok: boolean) => act(async () => answers.shift()?.(ok));
  return { sent, change, answer, shown: () => chain.current?.models };
}

describe('useModelChain', () => {
  it('shows a change at once, and sends quick ones one by one, skipping those already replaced', async () => {
    const { sent, change, answer, shown } = mount(['a']);
    await change(['a', 'b']);
    await change(['a', 'b', 'c']);
    await change(['a', 'b', 'c', 'd']);
    expect(shown()).toEqual(['a', 'b', 'c', 'd']);
    expect(sent).toEqual([['a', 'b']]);
    await answer(true);
    expect(sent).toEqual([['a', 'b'], ['a', 'b', 'c', 'd']]);
    expect(shown()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('goes back to the saved chain when the save fails', async () => {
    const { change, answer, shown } = mount(['a']);
    await change(['b']);
    await answer(false);
    expect(shown()).toEqual(['a']);
  });
});
