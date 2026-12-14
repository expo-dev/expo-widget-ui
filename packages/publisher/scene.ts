import type { JsonObject, WidgetAction } from '../protocol/actions';
import type { RenderEnvironment } from '../protocol/nodes';
import type { WidgetScene } from '../core/scene';
import { assertJson, validateImageUri } from '../protocol/safety';
import { getChannel, type Registration } from './channel';
import { prepareUri } from './images';

const families: NonNullable<RenderEnvironment['family']>[] = ['compact', 'regular', 'expanded'];
const MAX_SCENE_BYTES = 512 * 1024;

/** Last accepted scene publication for a kind, as stored by the native host. */
export interface SceneSnapshot<A = WidgetAction> {
  revision: number;
  scene: WidgetScene<A>;
  data?: JsonObject;
  family?: RenderEnvironment['family'];
  publishedAt: number;
}

interface ScenePublication<A = WidgetAction> {
  scene: WidgetScene<A>;
  data?: JsonObject;
  family?: RenderEnvironment['family'];
}

function normalizeScene<A>(scene: WidgetScene<A>): WidgetScene<A> {
  let serialized: string;
  try {
    serialized = JSON.stringify(scene);
  } catch {
    throw new Error('Scene must be JSON-serializable');
  }
  if (serialized.length > MAX_SCENE_BYTES) throw new Error('Scene exceeds 512 KB');
  const detached = JSON.parse(serialized) as WidgetScene<A>;
  if (
    !detached ||
    typeof detached !== 'object' ||
    detached.version !== 1 ||
    typeof detached.background !== 'string' ||
    typeof detached.root !== 'string' ||
    !detached.elements ||
    typeof detached.elements !== 'object'
  )
    throw new Error('Invalid scene');
  const ids = Object.keys(detached.elements);
  if (!ids.length || ids.length > 384) throw new Error('Scene node budget exceeded');
  if (!Object.hasOwn(detached.elements, detached.root)) throw new Error('Scene root is missing');
  const seen = new Set<string>();
  function visit(id: string, depth: number) {
    if (depth > 24) throw new Error('Scene nesting limit exceeded');
    if (seen.has(id)) throw new Error('Scene contains a cycle or shared node');
    if (!Object.hasOwn(detached.elements, id)) throw new Error('Scene child is missing: ' + id);
    seen.add(id);
    const node = detached.elements[id];
    if ('children' in node) node.children.forEach((child) => visit(child, depth + 1));
  }
  visit(detached.root, 1);
  if (seen.size !== ids.length) throw new Error('Scene contains unreachable nodes');
  return detached;
}

async function prepareSceneImages(scene: WidgetScene<unknown>, options: Registration) {
  const cached = new Map<string, Promise<string>>();
  for (const node of Object.values(scene.elements)) {
    if ((node.type === 'Image' || node.type === 'Icon') && node.uri) {
      let prepared = cached.get(node.uri);
      if (!prepared) {
        prepared = prepareUri(node.uri, options);
        cached.set(node.uri, prepared);
      }
      node.uri = await prepared;
      validateImageUri(node.uri);
    }
  }
}

/**
 * Publish a prebuilt `WidgetScene` to a registered desktop widget.
 *
 * The scene is serialized, validated against node/depth budgets, image URIs are
 * cached, and work is queued per kind. Scene entries render statically; use the
 * JSON/custom route for desktop reducers.
 *
 * @example
 * ```ts
 * await publishScene('CounterWidget', {
 *   scene: createScene(<Scene.Text>Hello</Scene.Text>),
 *   family: 'compact',
 * });
 * ```
 */
export async function publishScene<A extends object = WidgetAction>(
  kind: string,
  input: ScenePublication<A>,
): Promise<SceneSnapshot<A>> {
  const channel = getChannel(kind);
  if (!channel) throw new Error('Widget kind not registered: ' + kind);
  if (input.family !== undefined && !families.includes(input.family))
    throw new Error('Invalid widget family: ' + String(input.family));
  if (input.data !== undefined) {
    if (!input.data || Array.isArray(input.data) || typeof input.data !== 'object')
      throw new Error('Expected data object');
    assertJson(input.data);
  }
  const snapshot = JSON.parse(
    JSON.stringify({
      scene: normalizeScene(input.scene),
      ...(input.data === undefined ? {} : { data: input.data }),
      ...(input.family === undefined ? {} : { family: input.family }),
    }),
  ) as SceneSnapshot<A>;
  const result = channel.pending.then(async () => {
    await prepareSceneImages(snapshot.scene as WidgetScene<unknown>, channel.options);
    snapshot.publishedAt = Date.now();
    snapshot.revision = (channel.last ? JSON.parse(channel.last).revision : 0) + 1;
    const serialized = JSON.stringify(snapshot);
    await channel.host.updateSnapshot({ snapshot: serialized });
    channel.last = serialized;
    return snapshot;
  });
  channel.pending = result.then(
    () => {},
    () => {},
  );
  return result;
}

/** Last successful scene snapshot from this registration period, if any. */
export function getPublishedSceneSnapshot<A = WidgetAction>(
  kind: string,
): SceneSnapshot<A> | undefined {
  const serialized = getChannel(kind)?.last;
  if (!serialized) return undefined;
  const snapshot = JSON.parse(serialized);
  return snapshot && snapshot.scene ? snapshot : undefined;
}