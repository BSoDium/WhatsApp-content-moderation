// A generous ceiling on a contact's moderation-context textarea — real guidance, not a payload budget.
export const MAX_CONTEXT_LENGTH = 10_000;
// Shorter, because it is a few sentences of background that goes with every message.
export const MAX_ABOUT_LENGTH = 2_000;
// Same idea for the global policy editor.
export const MAX_POLICY_LENGTH = 50_000;
