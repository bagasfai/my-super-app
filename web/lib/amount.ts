/** Appends a keypad key to the typed digits: no leading zeros, at most 12 digits. */
export function pressKey(digits: string, key: string): string {
  return (digits + key).replace(/^0+/, "").slice(0, 12);
}

export function digitsToAmount(digits: string): number {
  return parseInt(digits || "0", 10);
}
