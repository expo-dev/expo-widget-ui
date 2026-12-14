/**
 * Publish a trusted template timeline. iOS receives every entry; Android
 * receives only the first entry as a snapshot.
 *
 * Entries must be non-empty, have finite dates and be strictly increasing.
 */
export async function publishTimeline<T extends object>(
  host: { updateTimeline(entries: { date: Date; props: T }[]): void; updateSnapshot(props: T): void },
  platform: 'ios' | 'android',
  entries: { date: Date; props: T }[],
) {
  if (platform !== 'ios' && platform !== 'android')
    throw new Error('Unsupported widget platform: ' + String(platform));
  if (
    !entries.length ||
    entries.some(
      ({ date }, i) => !Number.isFinite(date.getTime()) || (i > 0 && date <= entries[i - 1].date),
    )
  ) {
    throw new Error('Invalid timeline');
  }
  if (platform === 'ios') await host.updateTimeline(entries);
  else await host.updateSnapshot(entries[0].props);
}