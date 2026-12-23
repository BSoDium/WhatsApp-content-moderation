export function callThresholdSaveKey(contactId: string): string {
  return `call-threshold:${contactId}`;
}

export function blockCapSaveKey(contactId: string): string {
  return `block-cap:${contactId}`;
}
