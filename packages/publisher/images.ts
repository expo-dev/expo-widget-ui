import { validateImageUri } from '../protocol/safety';
import type { Registration } from './channel';

interface CacheFileLike {
  uri: string;
  size: number;
  digest(algorithm: 'SHA-256'): Promise<string>;
}

const verifiedCacheFiles = new Set<string>();

/** Verify a cached bitmap once per process before it is referenced by a snapshot. */
export async function verifyCachedFile(
  file: CacheFileLike,
  hash: string,
  sourceSize: number,
  copied: boolean,
) {
  if (file.size !== sourceSize) throw new Error('Incomplete widget image cache entry');
  if (copied) {
    verifiedCacheFiles.add(file.uri);
    return;
  }
  if (verifiedCacheFiles.has(file.uri)) return;
  if ((await file.digest('SHA-256')) !== hash) throw new Error('Corrupt widget image cache entry');
  verifiedCacheFiles.add(file.uri);
}

export async function cacheLocalFile(uri: string) {
  if (!uri.startsWith('file:'))
    throw new Error('Provide a cacheImage downloader for allowlisted remote images');
  const { File, Directory } = await import('expo-file-system');
  const { widgetsDirectory } = await import('expo-widgets');
  if (!widgetsDirectory) throw new Error('Missing widget directory');
  const source = new File(uri);
  if (!source.exists || !source.size || !/\.(png|jpe?g|webp)$/i.test(source.name))
    throw new Error('Invalid widget bitmap');
  const folder = new Directory(widgetsDirectory, 'expo-widget-ui');
  folder.create({ intermediates: true, idempotent: true });
  // Never overwrite files referenced by a successful snapshot.
  const hash = await source.digest('SHA-256');
  const file = new File(folder, hash + source.extension.toLowerCase());
  let copied = false;
  if (!file.exists) {
    try {
      await source.copy(file);
      copied = true;
    } catch (error) {
      if (!file.exists || (await file.digest('SHA-256')) !== hash) throw error;
      copied = true;
    }
  }
  await verifyCachedFile(file, hash, source.size, copied);
  return file.uri;
}

/**
 * Create a per-publication URI resolver that deduplicates concurrent caching
 * work and guarantees every returned URI is a local bitmap.
 */
export function createImagePreparer(options: Registration) {
  const cached = new Map<string, Promise<string>>();
  const download = options.cacheImage ?? cacheLocalFile;
  return (uri: string) => {
    let prepared = cached.get(uri);
    if (!prepared) {
      prepared = Promise.resolve()
        .then(() => {
          validateImageUri(uri, { allowedImageOrigins: options.allowedImageOrigins });
          return download(uri);
        })
        .then((result) => {
          validateImageUri(result);
          return result;
        });
      cached.set(uri, prepared);
    }
    return prepared;
  };
}
