/**
 * Derive `compact` / `regular` / `expanded` from measured point or dp bounds.
 *
 * Width below 240 is compact; height at least 240 and at least 70% of width is
 * expanded; everything else is regular. Returns `undefined` for invalid sizes.
 */
export function familyForSize(size?: { width: number; height: number }) {
  if (!size || !(size.width > 0 && size.height > 0)) return undefined;
  if (size.width < 240) return 'compact' as const;
  return size.height >= 240 && size.height >= size.width * 0.7
    ? ('expanded' as const)
    : ('regular' as const);
}