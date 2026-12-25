import type { Meta, StoryObj } from '@storybook/react-vite';
import { RuleBeingWritten } from './RuleBeingWritten';

const meta = {
  title: 'Components/RuleBeingWritten',
  component: RuleBeingWritten,
} satisfies Meta<typeof RuleBeingWritten>;

export default meta;

export const Default: StoryObj<typeof meta> = {};
