const contactLocks = new Map<string, Promise<unknown>>();

/**
 * Runs `run` once everything queued earlier for the same contact has settled.
 * Every read-then-write on a contact's block record goes through it: a message
 * burst, a call, a manual block and the unblock scheduler can all reach the
 * same contact at once, and each awaits WhatsApp between its check and its
 * write.
 */
export function withContactLock<T>(contactId: string, run: () => Promise<T>): Promise<T> {
  const prior = contactLocks.get(contactId) ?? Promise.resolve();
  const next = prior.then(run, run);
  contactLocks.set(
    contactId,
    next.catch(() => {}),
  );
  return next;
}
