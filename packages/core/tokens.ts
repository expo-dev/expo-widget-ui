import type { DesignTokens } from '../protocol/styles';

export function resolveToken(
  tokens: DesignTokens | undefined,
  input: string | number,
  appearance: 'light' | 'dark',
) {
  if (typeof input !== 'string' || !input.startsWith('$')) return input;
  const parts = input.slice(1).split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw new Error('Invalid token ' + input);
  const [group, key] = parts;
  if (group !== 'colors' && group !== 'spacing' && group !== 'radius') {
    throw new Error('Unknown token ' + input);
  }
  const entries = tokens?.[group];
  if (!entries || !Object.hasOwn(entries, key)) throw new Error('Unknown token ' + input);
  const value = entries[key];
  if (group === 'colors') {
    if (typeof value === 'string') return value;
    if (
      value &&
      typeof value === 'object' &&
      typeof value.light === 'string' &&
      typeof value.dark === 'string'
    ) {
      return value[appearance];
    }
    throw new Error('Invalid token ' + input);
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('Invalid token ' + input);
  }
  return value;
}
