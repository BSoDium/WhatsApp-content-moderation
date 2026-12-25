import type { Meta, StoryObj } from '@storybook/react-vite';
import { AdvancedSection } from './AdvancedSection';
import { RowGroup } from './RowGroup';
import { SettingRow } from './SettingRow';

const meta = {
  title: 'Components/AdvancedSection',
  component: AdvancedSection,
  args: {
    description: 'Timeouts, fallbacks and fine-tuning.',
    children: (
      <RowGroup title="Calls">
        <SettingRow title="Call strikes before a block" description="Counted separately from message strikes." control="3" />
      </RowGroup>
    ),
  },
} satisfies Meta<typeof AdvancedSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};

export const NeedsALook: Story = { args: { attention: "Warning model: gemma2:9b isn't installed." } };
