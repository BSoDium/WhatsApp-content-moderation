import type { Meta, StoryObj } from '@storybook/react-vite';
import { FIXTURE_SOURCE_FALLBACK, FIXTURE_SOURCE_LOCAL, FIXTURE_SOURCE_NAMED, FIXTURE_SOURCE_ROUTED } from '@/lib/fixtures';
import { ModelSourceLabel } from './ModelSourceLabel';

const meta = {
  title: 'Components/ModelSourceLabel',
  component: ModelSourceLabel,
} satisfies Meta<typeof ModelSourceLabel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Local: Story = { args: { source: FIXTURE_SOURCE_LOCAL } };

export const NamedModel: Story = { args: { source: FIXTURE_SOURCE_NAMED } };

export const PickedByRouter: Story = { args: { source: FIXTURE_SOURCE_ROUTED } };

export const OtherApi: Story = { args: { source: { ...FIXTURE_SOURCE_NAMED, router: null, host: 'openrouter.ai' } } };

export const Fallback: Story = { args: { source: FIXTURE_SOURCE_FALLBACK } };
