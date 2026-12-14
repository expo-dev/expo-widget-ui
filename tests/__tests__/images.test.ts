import { verifyCachedFile } from '../../packages/publisher/images';

function file(uri: string, size: number, digest: string, calls: { count: number }) {
  return {
    uri,
    size,
    async digest() {
      calls.count += 1;
      return digest;
    },
  };
}

test('existing cache entries are verified once per process', async () => {
  const calls = { count: 0 };
  const cache = file('file:///widgets/expo-widget-ui/hash123.png', 3, 'hash123', calls);
  await verifyCachedFile(cache, 'hash123', 3, false);
  expect(calls.count).toBe(1);
  await verifyCachedFile(cache, 'hash123', 3, false);
  expect(calls.count).toBe(1);
});

test('new copies and corrupt/incomplete cache entries are handled', async () => {
  const calls = { count: 0 };
  const copied = file('file:///widgets/expo-widget-ui/new.png', 3, 'hash', calls);
  await verifyCachedFile(copied, 'hash', 3, true);
  expect(calls.count).toBe(0);

  const corrupt = file('file:///widgets/expo-widget-ui/corrupt.png', 3, 'bad', calls);
  await expect(verifyCachedFile(corrupt, 'hash', 3, false)).rejects.toThrow(
    'Corrupt widget image cache entry',
  );
  const incomplete = file('file:///widgets/expo-widget-ui/short.png', 2, 'hash', calls);
  await expect(verifyCachedFile(incomplete, 'hash', 3, false)).rejects.toThrow(
    'Incomplete widget image cache entry',
  );
});
