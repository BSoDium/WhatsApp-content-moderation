import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import type { SaveResult } from '@/lib/saveFeedback';
import { useTextDraft } from '@/lib/useTextDraft';
import { TextDraftField } from './TextDraftField';

function Field({ saved, result }: { saved: string; result: SaveResult<void> }) {
  const draft = useTextDraft(saved, async () => result);
  return (
    <div className="max-w-md rounded-2xl bg-group px-4 py-3.5">
      <TextDraftField title="Who is this person?" description="Who they are to you, and what you have already told them." placeholder="A former neighbour." rows={2} draft={draft} />
    </div>
  );
}

const meta = {
  title: 'Components/TextDraftField',
  component: Field,
  args: { saved: '', result: { ok: true, value: undefined } },
} satisfies Meta<typeof Field>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Filled: Story = {
  args: { saved: 'My former neighbour. I asked them twice to stop writing about the garage.' },
};

export const NotSaved: Story = {
  args: { result: { ok: false, reason: 'the server is unreachable' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole('textbox'), 'A former neighbour');
    await userEvent.click(canvas.getByRole('button'));
    await expect(await canvas.findByRole('alert')).toHaveTextContent('Not saved. the server is unreachable');
  },
};
