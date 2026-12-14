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
  const entries = tokens?.[group as keyof DesignTokens];
  if (!entries || !Object.hasOwn(entries, key)) throw new Error('Unknown token ' + input);
  const value = entries[key];
  return typeof value === 'object' ? value[appearance] : value;
}
