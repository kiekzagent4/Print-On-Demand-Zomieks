export function ensureArray<T>(value?: T[] | null): T[] {
  return value || [];
}
