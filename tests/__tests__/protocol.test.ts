import sample from '../../fixtures/counter.json';
import {
  capabilities,
  diagnose,
  exportDocument,
  importDocument,
  normalizeDocument,
  reduceAction,
  validateDocument,
  type WidgetDocument,
  type RenderEnvironment,
} from '../../packages/core';
import { changeNode, edit, editorState } from '../../packages/editor/state';
import {
  registerWidget,
  publishWidget,
  getPublishedSnapshot,
  publishTimeline,
} from '../../packages/publisher';

const doc = importDocument(JSON.stringify(sample));
const env: RenderEnvironment = { host: 'widget', platform: 'ios', appearance: 'dark' };
const image: WidgetDocument = {
  schemaVersion: 1,
  id: 'images',
  root: { type: 'image', id: 'photo', uri: 'file:///a.png' },
};

test('round trip resolves light/dark tokens and preserves inner-to-outer operations', () => {
  const next = importDocument(exportDocument(doc));
  expect(next).toEqual(doc);
  const scene = normalizeDocument(next, { count: 14, show: false }, env);
  expect(scene.elements.root).toMatchObject({
    gap: 4,
    children: ['title', 'actions'],
    styles: [
      ['padding', { all: 12 }],
      ['frame', { maxWidth: 'fill', maxHeight: 'fill' }],
      ['background', '#10334A'],
    ],
  });
  expect(scene.elements.title).toMatchObject({ text: 'Count 14' });
  expect(scene.elements.bar).toBeUndefined();
  expect(
    normalizeDocument(doc, {}, { ...env, appearance: 'light' }).elements.root.styles?.at(-1),
  ).toEqual(['background', '#EBF7FF']);
});

test('typed paths, conditions, variants, pure nested actions', () => {
  const nested: WidgetDocument = {
    ...doc,
    actions: { step: { operation: 'increment', path: '$.items[0].n' } },
    root: { type: 'text', id: 'a', binding: 'items[0].n', defaultValue: 'empty' },
    variants: [{ when: { family: 'regular' }, root: { type: 'text', id: 'b', text: 'wide' } }],
  };
  const data = { items: [{ n: 1 }] };
  const next = reduceAction(nested, data, { type: 'dispatch', name: 'step' });
  expect(data.items[0].n).toBe(1);
  expect(normalizeDocument(nested, next, env).elements.a).toMatchObject({ text: '2' });
  expect(normalizeDocument(nested, {}, env).elements.a).toMatchObject({ text: 'empty' });
  expect(normalizeDocument(nested, {}, { ...env, family: 'regular' }).root).toBe('b');
  let current = doc.initialData!;
  for (const name of ['increment', 'increment', 'decrement', 'toggle'])
    current = reduceAction(doc, current, { type: 'dispatch', name });
  expect(current).toEqual({ count: 1, show: false });
  expect(reduceAction(doc, current, { type: 'dispatch', name: 'reset' }).count).toBe(0);
  expect(() => reduceAction(doc, current, { type: 'dispatch', name: 'constructor' })).toThrow();
});

test('rejects non-JSON, unknown fields, malicious paths, actions and invalid tree budgets', () => {
  const cycle: Record<string, unknown> = {};
  cycle.self = cycle;
  for (const data of [
    cycle,
    { x: () => null },
    { x: new Date() },
    { x: NaN },
    { x: undefined },
    { x: '猫'.repeat(24000) },
  ]) {
    expect(() => validateDocument({ ...doc, initialData: data })).toThrow();
  }
  const text = { type: 'text', id: 't', text: 'ok' };
  let deep: unknown = text;
  for (let i = 0; i < 10; i++) deep = { type: 'column', id: 'd' + i, children: [deep] };
  for (const root of [
    deep,
    { type: 'row', id: 'r' },
    { type: 'column', id: 'c' },
    { type: 'stack', id: 's' },
    { type: 'row', id: 'r', children: [text, text] },
    {
      type: 'stack',
      id: 's',
      children: Array.from({ length: 100 }, (_, i) => ({ ...text, id: 'x' + i })),
    },
    { ...text, style: { padding: -1 } },
    { ...text, style: { background: '$colors.no' } },
    { ...text, style: { position: 'absolute' } },
    { ...text, binding: '__proto__.x' },
    { ...text, text: '{{run()}}' },
    { ...text, action: { type: 'dispatch', name: 'evil' } },
    { ...text, action: { type: 'eval' } },
    { type: 'image', id: 'i', uri: 'file:///../bad' },
    { type: 'image', id: 'i', uri: 'https://evil.org/x' },
  ])
    expect(() => validateDocument({ ...doc, root })).toThrow();
  expect(() => validateDocument({ ...doc, schemaVersion: 2 })).toThrow();
});

test('accepts icon and custom nodes and rejects invalid node fields', () => {
  const extended: WidgetDocument = {
    schemaVersion: 1,
    id: 'extended',
    root: {
      type: 'column',
      id: 'root',
      children: [
        { type: 'icon', id: 'icon', name: 'heart.fill', size: 16, color: '#FF0000', fallback: '♥' },
        { type: 'custom', id: 'weather', component: 'weather', props: { temp: 21 } },
      ],
    },
  };
  expect(() => validateDocument(extended)).not.toThrow();
  for (const root of [
    { type: 'icon', id: 'icon', name: '' },
    { type: 'icon', id: 'icon', name: 'bad name' },
    { type: 'icon', id: 'icon', name: 'heart.fill', size: 0 },
    { type: 'icon', id: 'icon', name: 'heart.fill', fallback: 1 },
    { type: 'icon', id: 'icon', name: 'heart.fill', uri: 'https://evil.org/x.png' },
    { type: 'custom', id: 'custom', component: '1bad' },
    { type: 'custom', id: 'custom', component: 'weather', props: [] },
    { type: 'custom', id: 'custom', component: 'weather', binding: '__proto__.x' },
    { type: 'custom', id: 'custom', component: 'weather', extra: true },
  ])
    expect(() => validateDocument({ ...doc, root: root as never })).toThrow();
});

test('publishes icon and custom nodes only when extensions are registered', async () => {
  const host = { updateSnapshot: jest.fn() };
  const unregister = registerWidget('Extensions', host, {
    platform: 'android',
    extensions: {
      manifest: { weather: { label: 'Weather' } },
      icons: { 'heart.fill': '♥' },
    },
  });
  const extended: WidgetDocument = {
    schemaVersion: 1,
    id: 'extended',
    root: {
      type: 'column',
      id: 'root',
      children: [
        { type: 'icon', id: 'icon', name: 'heart.fill' },
        { type: 'custom', id: 'weather', component: 'weather' },
      ],
    },
  };
  await expect(publishWidget('Extensions', { document: extended })).resolves.toBeDefined();
  expect(host.updateSnapshot).toHaveBeenCalledTimes(1);
  unregister();

  const missing = registerWidget('MissingExtensions', { updateSnapshot: jest.fn() }, { platform: 'android' });
  await expect(publishWidget('MissingExtensions', { document: extended })).rejects.toThrow(
    'not registered',
  );
  missing();
});

test('navigation is allowlisted and capabilities distinguish host, SDK and OS', () => {
  const url = 'demo://open';
  const nav: WidgetDocument = { ...doc, root: { ...doc.root, action: { type: 'navigate', url } } };
  expect(() => validateDocument(nav)).toThrow();
  const safe = {
    ...nav,
    root: { type: 'text' as const, id: 'go', text: 'go', action: { type: 'navigate' as const, url } },
  };
  validateDocument(safe, { allowedUrls: [url] });
  const target = { ...env, platform: 'android' as const };
  expect(diagnose(safe, capabilities(target))).toHaveLength(1);
  expect(diagnose(safe, capabilities({ ...target, host: 'preview' }))).toHaveLength(0);
  expect(capabilities({ ...target, osVersion: 29 }).properties.radius).toBe('unsupported');
  expect(capabilities({ ...target, osVersion: 31 }).properties.radius).toBe('native');
  expect(capabilities(target).components.spacer).toBe('emulated');
  expect(capabilities(env).components.spacer).toBe('native');
  expect(diagnose(doc, capabilities({ ...env, sdkVersion: 59 })).length).toBeGreaterThan(0);
});

test('editor edits only documents, validates and truncates redo history', () => {
  const initial = editorState(doc);
  const moved = edit(initial, changeNode(doc, 'actions', 'up'));
  expect(normalizeDocument(moved.document, {}, env).elements.root).toMatchObject({
    children: ['actions', 'title', 'bar'],
  });
  expect(edit(edit(moved, 'undo'), 'redo')).toEqual(moved);
  const next = edit(edit(moved, 'undo'), changeNode(doc, 'bar', 'remove'));
  expect(edit(next, 'redo')).toBe(next);
  expect(() => edit(next, changeNode(doc, 'bar', { type: 'spacer', id: 'title' }))).toThrow();
});

test('serializes writes, detaches drafts, prepares images and retains last successful snapshot', async () => {
  const updateSnapshot = jest.fn().mockResolvedValue(undefined);
  const cacheImage = jest.fn().mockResolvedValue('file:///shared.png');
  const unregister = registerWidget('Images', { updateSnapshot }, { platform: 'android', cacheImage });
  const draft = importDocument(exportDocument(image));
  const pending = publishWidget('Images', { document: draft });
  draft.id = 'mutated';
  const first = await pending;
  expect(first.document).toMatchObject({ id: 'images', root: { uri: 'file:///shared.png' } });
  expect(JSON.parse(updateSnapshot.mock.calls[0][0].snapshot)).toEqual(first);
  updateSnapshot.mockRejectedValueOnce(new Error('native failure'));
  await expect(publishWidget('Images', { document: doc })).rejects.toThrow('native failure');
  cacheImage.mockResolvedValueOnce('http://notlocal');
  await expect(publishWidget('Images', { document: image })).rejects.toThrow();
  expect(getPublishedSnapshot('Images')).toEqual(first);
  const incompatible: WidgetDocument = { ...doc, root: { ...doc.root, style: { radius: 20 } } };
  await expect(publishWidget('Images', { document: incompatible })).rejects.toThrow('radius');
  const both = await Promise.all([
    publishWidget('Images', { document: incompatible, mode: 'fallback', fallback: doc }),
    publishWidget('Images', { document: doc }),
  ]);
  expect(both.map((s) => s.revision)).toEqual([2, 3]);
  unregister();
  await expect(publishWidget('Images', { document: doc })).rejects.toThrow('not registered');
});

test('PawDays uses a timeline on iOS and one current snapshot on Android', async () => {
  const host = { updateSnapshot: jest.fn(), updateTimeline: jest.fn() };
  const entries = [0, 1].map((i) => ({ date: new Date(i), props: { i } }));
  await publishTimeline(host, 'ios', entries);
  await publishTimeline(host, 'android', entries);
  expect(host.updateTimeline).toHaveBeenCalledWith(entries);
  expect(host.updateSnapshot).toHaveBeenCalledWith({ i: 0 });
  await expect(publishTimeline(host, 'ios', entries.reverse())).rejects.toThrow();
});

test('rejects invalid kinds, platforms, families and publication modes', async () => {
  expect(() =>
    registerWidget('bad kind', { updateSnapshot: jest.fn() }, { platform: 'ios' }),
  ).toThrow('Invalid widget kind');
  expect(() =>
    registerWidget('Harmony', { updateSnapshot: jest.fn() }, { platform: 'harmony' }),
  ).toThrow('Unsupported widget platform');
  const unregister = registerWidget('Checks', { updateSnapshot: jest.fn() }, { platform: 'ios' });
  await expect(
    publishWidget('Checks', { document: doc, family: 'huge' as never }),
  ).rejects.toThrow('Invalid widget family');
  await expect(
    publishWidget('Checks', { document: doc, mode: 'loose' as never }),
  ).rejects.toThrow('Invalid publication mode');
  unregister();
});

test('Glance checks real gaps and validates all resize variants before publishing', async () => {
  const android = { ...env, platform: 'android' as const };
  const row: WidgetDocument = {
    schemaVersion: 1,
    id: 'sizes',
    root: {
      type: 'row',
      id: 'strip',
      style: { gap: '$spacing.none' },
      children: Array.from({ length: 6 }, (_, i) => ({ id: 'x' + i, type: 'spacer' })),
    },
    tokens: { spacing: { none: 0 } },
    variants: [
      {
        when: { family: 'expanded' },
        root: { type: 'text', id: 'wide', text: '{{title}}{{title}}' },
      },
    ],
  };
  expect(diagnose(row, capabilities(android))).toEqual([]);
  const size = { width: 338, height: 355 };
  expect(normalizeDocument(row, {}, { ...android, size }).root).toBe('wide');
  expect(normalizeDocument(row, {}, { ...android, size: { ...size, height: 166 } }).root).toBe('strip');
  const updateSnapshot = jest.fn();
  const unregister = registerWidget('Variants', { updateSnapshot }, android);
  const first = await publishWidget('Variants', { document: row, family: 'regular' });
  await expect(
    publishWidget('Variants', {
      document: row,
      family: 'regular',
      data: { title: 'a'.repeat(33000) },
    }),
  ).rejects.toThrow('Expanded text too large');
  await expect(
    publishWidget('Variants', {
      document: { ...row, tokens: { spacing: { none: 1 } } },
    }),
  ).rejects.toThrow('Glance child limit');
  expect(getPublishedSnapshot('Variants')).toEqual(first);
  expect(updateSnapshot).toHaveBeenCalledTimes(1);
  unregister();
});
