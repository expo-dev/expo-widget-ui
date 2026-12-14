import type {
  WidgetDocument,
  WidgetNode,
  RenderEnvironment,
  WidgetSnapshot,
  JsonObject,
} from '../core';
import {
  assertJson,
  validateDocument,
  validateImageUri,
  capabilities,
  diagnose,
  lowerDocument,
  selectRoot,
} from '../core';
import { getChannel, type Registration, type Target } from './channel';
import { prepareUri } from './images';

export { registerWidget } from './channel';

interface Publication {
  document: WidgetDocument;
  data?: JsonObject;
  family?: RenderEnvironment['family'];
  mode?: 'strict' | 'fallback';
  fallback?: WidgetDocument;
}
const families: NonNullable<Publication['family']>[] = ['compact', 'regular', 'expanded'];

/** Last successful JSON document snapshot from this registration period. */
export function getPublishedSnapshot(kind: string): WidgetSnapshot | undefined {
  const serialized = getChannel(kind)?.last;
  return serialized ? JSON.parse(serialized) : undefined;
}

async function prepareImages(document: WidgetDocument, options: Registration) {
  const cached = new Map<string, Promise<string>>();
  async function visit(node: WidgetNode): Promise<void> {
    if ((node.type === 'image' || node.type === 'icon') && node.uri) {
      let prepared = cached.get(node.uri);
      if (!prepared) {
        prepared = prepareUri(node.uri, options);
        cached.set(node.uri, prepared);
      }
      node.uri = await prepared;
      validateImageUri(node.uri);
    }
    if ('children' in node) await Promise.all(node.children.map(visit));
  }
  await visit(document.root);
  for (const variant of document.variants ?? []) await visit(variant.root);
}

function preflight(
  document: WidgetDocument,
  target: Target,
  family: Publication['family'],
  data: JsonObject,
  extensions?: Registration['extensions'],
) {
  const result = new Set<string>();
  const checked = new Set<string>();
  const families: RenderEnvironment['family'][] = ['compact', 'regular', 'expanded', family];
  for (const size of families) {
    for (const appearance of ['light', 'dark'] as const) {
      for (const renderingMode of ['fullColor', 'accented', 'vibrant', undefined] as const) {
        const matrix = capabilities({
          platform: target.platform,
          sdkVersion: target.sdkVersion,
          osVersion: target.osVersion,
          host: 'widget',
          family: size,
          appearance,
          renderingMode,
        });
        // Validate bindings in every reachable variant before replacing the
        // previous snapshot, including changes of appearance while the app is closed.
        const id = selectRoot(document, matrix.environment).id + ':' + appearance;
        if (checked.has(id)) continue;
        checked.add(id);
        diagnose(document, matrix, extensions).forEach((issue) => result.add(issue));
        lowerDocument(document, { ...document.initialData, ...data }, matrix.environment, {
          icons: extensions?.icons,
        });
      }
    }
  }
  return [...result];
}

/**
 * Publish a JSON `WidgetDocument` through the document route.
 *
 * Import from `expo-widget-ui/json`. The default TSX route uses
 * `publishScene` instead.
 */
export async function publishWidget(kind: string, input: Publication): Promise<WidgetSnapshot> {
  const channel = getChannel(kind);
  if (!channel) throw new Error('Widget kind not registered: ' + kind);
  if (input.family !== undefined && !families.includes(input.family))
    throw new Error('Invalid widget family: ' + String(input.family));
  if (input.mode !== undefined && input.mode !== 'strict' && input.mode !== 'fallback')
    throw new Error('Invalid publication mode: ' + String(input.mode));
  const { options, host } = channel;
  validateDocument(input.document, options);
  const data = input.data ?? {};
  assertJson(data);
  if (Array.isArray(data) || typeof data !== 'object') throw new Error('Expected data object');
  let draft = input.document;
  let diagnostics = preflight(draft, options, input.family, data, options.extensions);
  if (diagnostics.length && input.mode === 'fallback' && input.fallback) {
    validateDocument(input.fallback, options);
    draft = input.fallback;
    diagnostics = preflight(draft, options, input.family, data, options.extensions);
  }
  if (diagnostics.length) throw new Error(diagnostics.join('\n'));
  const snapshot: WidgetSnapshot = JSON.parse(
    JSON.stringify({
      document: draft,
      data: { ...draft.initialData, ...data },
      family: input.family,
    }),
  );
  const result = channel.pending.then(async () => {
    await prepareImages(snapshot.document, options);
    validateDocument(snapshot.document, options);
    snapshot.publishedAt = Date.now();
    snapshot.revision = (channel.last ? JSON.parse(channel.last).revision : 0) + 1;
    // A string round-trips JSON null even through iOS property lists.
    const serialized = JSON.stringify(snapshot);
    await host.updateSnapshot({ snapshot: serialized });
    channel.last = serialized;
    return snapshot;
  });
  channel.pending = result.then(
    () => {},
    () => {},
  );
  return result;
}

export { publishTimeline } from './timeline';
