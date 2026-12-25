import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_TRACE } from '@/lib/fixtures';
import { ModelExchangeCard } from './ModelExchangeCard';

const [VERDICT] = FIXTURE_TRACE;

const meta = {
  title: 'Components/ModelExchangeCard',
  component: ModelExchangeCard,
  args: { exchange: VERDICT },
} satisfies Meta<typeof ModelExchangeCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Verdict: Story = {};

export const PickedByARouter: Story = {
  args: { exchange: { ...VERDICT, backend: 'api', answeredBy: 'gpt-oss-120b', reasoning: 'The newest line says "you owe me", so it addresses the user.', request: { ...VERDICT.request, model: 'auto:smart' } } },
};

export const NoAnswer: Story = {
  args: { exchange: { ...VERDICT, reply: null, answeredBy: null, error: 'The operation was aborted due to timeout', durationMs: 90_000 } },
};
