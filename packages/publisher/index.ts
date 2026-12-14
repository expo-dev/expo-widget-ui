import type {
  WidgetDocument,
  WidgetNode,
  RenderEnvironment,
  WidgetSnapshot,
  JsonObject,
  ValidationOptions,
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
import { enqueue, getChannel, type Registration, type Target } from './channel';
import { createImagePreparer } from './images';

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
  const serialized = getChannel(kind)?.lastDocument;
  return serialized ? JSON.parse(serialized) : undefined;
}

async function prepareImages(document: WidgetDocument, options: Registration) {
  const prepare = createImagePreparer(options);
  async function visit(node: WidgetNode): Promise<void> {
    if ((node.type === 'image' || node.type === 'icon') && node.uri) {
      node.uri = await prepare(node.uri);
    }
    if ('children' in node) await Promise.all(node.children.map(visit));
  }
  await Promise.all([
    visit(document.root),
    ...(document.variants ?? []).map((variant) => visit(variant.root)),
  ]);
}

function preflight(
  document: WidgetDocument,
  target: Target & ValidationOptions,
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
        const tree = lowerDocument(
          document,
          { ...document.initialData, ...data },
          matrix.environment,
          extensions,
        );
        for (const [nodeId, node] of Object.entries(tree.elements)) {
          if ((node.type === 'Image' || node.type === 'Icon') && node.uri) {
            validateImageUri(node.uri, target);
          }
          if (target.platform === 'android' && 'children' in node) {
            const gap = node.type === 'Row' || node.type === 'Column' ? (node.gap ?? 0) : 0;
            const count = gap > 0 ? node.children.length * 2 - 1 : node.children.length;
            if (count > 10) result.add(nodeId + ': Glance child limit exceeded');
          }
        }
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
  return enqueue(channel, async () => {
    await prepareImages(snapshot.document, options);
    validateDocument(snapshot.document, options);
    snapshot.publishedAt = Date.now();
    snapshot.revision = channel.revision + 1;
    // A string round-trips JSON null even through iOS property lists.
    const serialized = JSON.stringify(snapshot);
    await host.updateSnapshot({ snapshot: serialized });
    channel.revision = snapshot.revision;
    channel.lastDocument = serialized;
    return snapshot;
  });
}

export { publishTimeline } from './timeline';
