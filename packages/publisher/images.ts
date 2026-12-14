import type { Registration } from './channel';

export async function cacheLocalFile(uri: string, options: Registration) {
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
  if (!file.exists) {
    try {
      await source.copy(file);
    } catch (error) {
      if (!file.exists || (await file.digest('SHA-256')) !== hash) throw error;
    }
  }
  if (file.size !== source.size) throw new Error('Incomplete widget image cache entry');
  return file.uri;
}

export async function prepareUri(uri: string, options: Registration) {
  return (options.cacheImage ?? ((value: string) => cacheLocalFile(value, options)))(uri);
}