import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Scene, createScene } from '../../packages/core/jsx';
import { writeFileSync } from 'node:fs';
import { registerWidget } from '../../packages/publisher';
import { getPublishedSceneSnapshot, publishScene } from '../../packages/publisher/scene';
import type { WidgetScene } from '../../packages/core/scene';

test('createScene builds a serializable WidgetScene from JSX', () => {
  const scene = createScene(
    <Scene.Column spacing={4}>
      <Scene.Text>Hello</Scene.Text>
      <Scene.Icon name="star.fill" fallback="★" />
    </Scene.Column>,
    { background: '#FFFFFF' },
  );
  expect(scene).toMatchObject({ version: 1, background: '#FFFFFF' });
  const root = scene.elements[scene.root];
  expect(root).toMatchObject({ type: 'Column', gap: 4 });
  const nodes = Object.values(scene.elements);
  expect(nodes.some((node) => node.type === 'Text' && node.text === 'Hello')).toBe(true);
  expect(nodes.some((node) => node.type === 'Icon' && node.fallback === '★')).toBe(true);

  const pressable = createScene(
    <Scene.Pressable action={{ type: 'refresh' }}>
      <Scene.Text>Tap</Scene.Text>
    </Scene.Pressable>,
  );
  expect(
    Object.values(pressable.elements).some(
      (node) => node.type === 'Button' && node.action.type === 'refresh',
    ),
  ).toBe(true);
});

test('publishScene queues, caches images, versions and returns the latest scene snapshot', async () => {
  const updateSnapshot = jest.fn().mockResolvedValue(undefined);
  const cacheImage = jest.fn().mockResolvedValue('file:///cached.png');
  const unregister = registerWidget('SceneWidget', { updateSnapshot }, {
    platform: 'android',
    osVersion: 36,
    cacheImage,
  });
  const scene = createScene(
    <Scene.Column>
      <Scene.Text>Hello</Scene.Text>
      <Scene.Image uiImage="file:///photo.png" />
    </Scene.Column>,
  );
  const snapshot = await publishScene('SceneWidget', { scene, data: { count: 1 } });
  expect(snapshot.revision).toBe(1);
  expect(cacheImage).toHaveBeenCalledWith('file:///photo.png');
  const remoteScene = createScene(<Scene.Image uiImage="https://cdn.example.com/a.png" />);
  await expect(publishScene('SceneWidget', { scene: remoteScene })).rejects.toThrow(
    'Image URI not allowed',
  );
  const remoteCache = jest.fn().mockResolvedValue('file:///remote.png');
  const allowRemote = registerWidget('SceneOrigin', { updateSnapshot: jest.fn() }, {
    platform: 'ios',
    allowedImageOrigins: ['https://cdn.example.com'],
    cacheImage: remoteCache,
  });
  const remoteSnapshot = await publishScene('SceneOrigin', { scene: remoteScene });
  expect(remoteCache).toHaveBeenCalledWith('https://cdn.example.com/a.png');
  expect(
    Object.values(remoteSnapshot.scene.elements).some(
      (node) => node.type === 'Image' && node.uri === 'file:///remote.png',
    ),
  ).toBe(true);
  allowRemote();
  const sent = JSON.parse(updateSnapshot.mock.calls[0][0].snapshot);
  expect(sent.scene).toEqual(snapshot.scene);
  expect(
    Object.values(snapshot.scene.elements).some(
      (node) => node.type === 'Image' && node.uri === 'file:///cached.png',
    ),
  ).toBe(true);
  expect(getPublishedSceneSnapshot('SceneWidget')).toEqual(snapshot);
  unregister();
  await expect(publishScene('SceneWidget', { scene })).rejects.toThrow('not registered');
});

test('publishScene rejects invalid scenes, family and data', async () => {
  const unregister = registerWidget('SceneChecks', { updateSnapshot: jest.fn() }, {
    platform: 'ios',
  });
  const scene = createScene(<Scene.Text>Hello</Scene.Text>);
  await expect(
    publishScene('SceneChecks', { scene: { ...scene, root: 'missing' } as WidgetScene }),
  ).rejects.toThrow('root is missing');
  const cyclic = {
    version: 1,
    background: '#00000000',
    root: 'root',
    elements: { root: { type: 'Column', children: ['root'] } },
  } as unknown as WidgetScene;
  await expect(publishScene('SceneChecks', { scene: cyclic })).rejects.toThrow('cycle');
  await expect(
    publishScene('SceneChecks', { scene, family: 'huge' as never }),
  ).rejects.toThrow('Invalid widget family');
  await expect(
    publishScene('SceneChecks', { scene, data: { bad: () => 1 } as never }),
  ).rejects.toThrow();
  unregister();
});

test('CLI generates scene entries by default and document entries with --document', () => {
  const root = join(__dirname, '../..');
  const dir = mkdtempSync(join(tmpdir(), 'expo-widget-ui-scene-'));
  try {
    const output = join(dir, 'SceneWidget.ios.tsx');
    const result = spawnSync(
      process.execPath,
      [join(root, 'packages/compiler/cli.mjs'), 'SceneWidget', 'ios', output],
      { cwd: root, encoding: 'utf8' },
    );
    expect(result.status).toBe(0);
    const entry = readFileSync(output, 'utf8');
    expect(entry).toContain('renderScene(snapshot.scene, undefined, new Date())');
    expect(entry).not.toContain('lowerDocument(');
    expect(entry).not.toContain('expo-widget-ui/core');

    const documentOutput = join(dir, 'DocumentWidget.ios.tsx');
    const documentResult = spawnSync(
      process.execPath,
      [
        join(root, 'packages/compiler/cli.mjs'),
        'DocumentWidget',
        'ios',
        documentOutput,
        '--document',
      ],
      { cwd: root, encoding: 'utf8' },
    );
    expect(documentResult.status).toBe(0);
    expect(readFileSync(documentOutput, 'utf8')).toContain('lowerDocument(');

    const extension = join(dir, 'extension.tsx');
    writeFileSync(extension, `import { createTemplate, Scene } from 'expo-widget-ui/jsx';\nexport function renderCustom() { return null; }\n`);
    const rejected = spawnSync(
      process.execPath,
      [
        join(root, 'packages/compiler/cli.mjs'),
        'BadWidget',
        'ios',
        join(dir, 'Bad.ios.tsx'),
        '--extensions',
        extension,
      ],
      { cwd: root, encoding: 'utf8' },
    );
    expect(rejected.status).toBe(1);
    expect(rejected.stderr).toContain('require --document');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});