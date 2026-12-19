/** One section of copy in both languages; Indonesian must have exactly the English shape. */
export function pair<T>(en: T, id: NoInfer<T>): { en: T; id: T } {
  return { en, id };
}
