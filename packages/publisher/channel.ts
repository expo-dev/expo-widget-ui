import type { RenderEnvironment, ValidationOptions, WidgetExtensions } from '../core';

/** Platform and SDK/OS target used by capability checks and snapshots. */
export type Target = Pick<RenderEnvironment, 'platform' | 'sdkVersion' | 'osVersion'>;

/** Minimal Expo Widgets host contract used by publishers. */
export interface SnapshotHost {
  updateSnapshot(props: { snapshot: string }): void | Promise<void>;
}

/**
 * Options for `registerWidget`.
 *
 * `extensions` is only needed by the JSON/custom-node route. The scene route
 * only uses `cacheImage` when publishing local or remote images.
 */
export interface Registration extends ValidationOptions, Target {
  cacheImage?: (uri: string) => Promise<string>;
  extensions?: WidgetExtensions;
}

export interface Channel {
  host: SnapshotHost;
  options: Registration;
  revision: number;
  lastScene?: string;
  lastDocument?: string;
  pending: Promise<void>;
}

const channels = new Map<string, Channel>();

export function checkKind(kind: string) {
  if (typeof kind !== 'string' || !/^[A-Za-z][A-Za-z0-9_]*$/.test(kind))
    throw new Error('Invalid widget kind: ' + String(kind));
}

export function getChannel(kind: string) {
  return channels.get(kind);
}

/** Serialize publication work per registered kind; failures do not block later work. */
export function enqueue<T>(channel: Channel, task: () => Promise<T>): Promise<T> {
  const result = channel.pending.then(task);
  channel.pending = result.then(
    () => {},
    () => {},
  );
  return result;
}

/**
 * Connect a widget kind that is already installed by the Expo config plugin.
 *
 * @example
 * ```ts
 * const unregister = registerWidget('CounterWidget', widget, {
 *   platform: Platform.OS === 'android' ? 'android' : 'ios',
 *   osVersion: Number(Platform.Version),
 * });
 * ```
 *
 * @returns A function that removes the in-memory channel registration.
 */
export function registerWidget(kind: string, host: SnapshotHost, options: Registration) {
  checkKind(kind);
  if (options.platform !== 'ios' && options.platform !== 'android')
    throw new Error('Unsupported widget platform: ' + String(options.platform));
  if (options.osVersion !== undefined && (!Number.isInteger(options.osVersion) || options.osVersion < 1))
    throw new Error('Invalid OS version');
  if (options.sdkVersion !== undefined && (!Number.isInteger(options.sdkVersion) || options.sdkVersion < 1))
    throw new Error('Invalid SDK version');
  if (options.cacheImage !== undefined && typeof options.cacheImage !== 'function')
    throw new Error('Invalid cacheImage');
  for (const key of ['allowedUrls', 'allowedImageOrigins'] as const) {
    const value = options[key];
    if (
      value !== undefined &&
      (!Array.isArray(value) || value.some((item) => typeof item !== 'string'))
    ) {
      throw new Error('Invalid ' + key);
    }
  }
  const channel: Channel = { host, options, revision: 0, pending: Promise.resolve() };
  channels.set(kind, channel);
  return () => {
    if (channels.get(kind) === channel) channels.delete(kind);
  };
}
