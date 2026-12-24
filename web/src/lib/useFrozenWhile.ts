import { useState } from 'react';

/** `value`, except that while `frozen` it stays what it was when that began. */
export function useFrozenWhile<Value>(value: Value, frozen: boolean): Value {
  const [kept, setKept] = useState(value);
  if (!frozen && kept !== value) setKept(value);
  return frozen ? kept : value;
}
