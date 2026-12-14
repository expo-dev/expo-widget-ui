import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  capabilities,
  diagnose,
  lowerDocument,
  type RenderEnvironment,
  type WidgetDocument,
  type WidgetExtensions,
} from '../../packages/core';
import { Scene, createTemplate } from '../../packages/core/jsx';

const preview: RenderEnvironment = { host: 'preview', platform: 'ios', appearance: 'light' };
const androidWidget: RenderEnvironment = { host: 'widget', platform: 'android', appearance: 'light' };

test('custom nodes merge binding props, expand scene templates and keep style/action wrappers', () => {
  const document: WidgetDocument = {
    schemaVersion: 1,
    id: 'custom',
    initialData: { weather: { temp: 21 } },
    actions: { refresh: { operation: 'set', path: 'weather.temp', value: 22 } },
    root: {
      type: 'custom',
      id: 'weather',
      component: 'weather',
      props: { unit: 'C' },
      binding: 'weather',
      style: { padding: 4, width: 'fill' },
      action: { type: 'dispatch', name: 'refresh' },
    },
  };
  const extensions: WidgetExtensions = {
    manifest: { weather: { label: 'Weather' } },
    icons: { 'sun.max.fill': '☀' },
    render(name, context) {
      if (name !== 'weather') return null;
      return {
        type: 'Row',
        gap: 2,
        children: [
          { type: 'Text', text: String(context.props.temp) + '°' + context.props.unit },
          { type: 'Icon', name: 'sun.max.fill', size: 12, color: '#FF9900' },
        ],
      };
    },
  };

  const scene = lowerDocument(document, document.initialData!, preview, extensions);
  const root = scene.elements.weather;
  expect(root).toMatchObject({ type: 'Button', target: 'weather' });
  const content = scene.elements['weather:content'];
  expect(content).toMatchObject({ type: 'Row', gap: 2, styles: [['padding', { all: 4 }], ['frame', { maxWidth: 'fill' }]] });
  if (content?.type !== 'Row') throw new Error('Expected row');
  expect(content.children).toHaveLength(2);
  expect(scene.elements[content.children[0]]).toMatchObject({ type: 'Text', text: '21°C' });
  expect(scene.elements[content.children[1]]).toMatchObject({
    type: 'Icon',
    name: 'sun.max.fill',
    fallback: '☀',
  });
});

test('createTemplate output lowers like hand-written scene templates', () => {
  const document: WidgetDocument = {
    schemaVersion: 1,
    id: 'jsx-template',
    root: {
      type: 'custom',
      id: 'weather',
      component: 'weather',
      props: { unit: 'C' },
      binding: 'weather',
    },
  };
  const extensions: WidgetExtensions = {
    render(name, context) {
      if (name !== 'weather') return null;
      const { Row, Text, Icon } = Scene;
      return createTemplate(
        <Row spacing={3}>
          <Icon name="sun.max.fill" size={14} color="#FF9900" fallback="☀" />
          <Text>{String(context.props.temp) + '°' + String(context.props.unit)}</Text>
        </Row>,
      );
    },
  };
  const scene = lowerDocument(document, { weather: { temp: 21 } }, preview, extensions);
  expect(scene.elements.weather).toMatchObject({ type: 'Row', gap: 3 });
});

test('icons resolve through uri, fallback, icon maps and component overrides', () => {
  const base: WidgetDocument = {
    schemaVersion: 1,
    id: 'icons',
    root: { type: 'icon', id: 'icon', name: 'heart.fill' },
  };
  expect(diagnose(base, capabilities(androidWidget))).toEqual([
    expect.stringContaining('cannot resolve on Android'),
  ]);
  expect(diagnose(base, capabilities(androidWidget), { icons: { 'heart.fill': '♥' } })).toEqual([]);

  const glyph = lowerDocument(base, {}, androidWidget, { icons: { 'heart.fill': '♥' } });
  expect(glyph.elements.icon).toMatchObject({ type: 'Icon', fallback: '♥', size: 16, color: '#000000' });

  const overridden = lowerDocument(base, {}, androidWidget, {
    manifest: { icon: { platforms: ['android'], support: { android: 'native' } } },
    render(name, context) {
      return name === 'icon'
        ? { type: 'Shape', shape: 'circle', styles: [['fill', '#FF0000']], action: undefined }
        : null;
    },
  });
  expect(overridden.elements.icon).toMatchObject({ type: 'Shape', shape: 'circle' });
});

test('custom components require a manifest and respect platform support', () => {
  const document: WidgetDocument = {
    schemaVersion: 1,
    id: 'manifest',
    root: { type: 'custom', id: 'weather', component: 'weather' },
  };
  const capability = capabilities(androidWidget);
  expect(diagnose(document, capability)).toEqual([
    expect.stringContaining('custom component weather is not registered'),
  ]);
  expect(diagnose(document, capability, { manifest: { weather: {} } })).toEqual([]);
  expect(
    diagnose(document, capability, {
      manifest: { weather: { platforms: ['ios'] } },
    }),
  ).toEqual([expect.stringContaining('unsupported on android')]);
  expect(
    diagnose(document, capability, {
      manifest: { weather: { support: { android: 'unsupported' } } },
    }),
  ).toEqual([expect.stringContaining('custom component weather unsupported')]);
});

test('CLI inlines extension functions, type imports and icon maps', () => {
  const root = join(__dirname, '../..');
  const dir = mkdtempSync(join(tmpdir(), 'expo-widget-ui-ext-'));
  try {
    const extension = join(dir, 'extension.tsx');
    writeFileSync(
      extension,
      `import { createTemplate, Scene } from 'expo-widget-ui/jsx';
import type { CustomComponentContext } from 'expo-widget-ui/core';
import type { CustomSceneTemplate } from 'expo-widget-ui/scene';
export const icons = { sun: '☀' };
function bump(value: number) { return value + 1; }
export function renderCustom(_name: string, context: CustomComponentContext): CustomSceneTemplate | null {
  const { Row, Text, Icon } = Scene;
  return createTemplate(
    <Row spacing={4}>
      <Icon name="sun" size={12} color="#FF9900" />
      <Text>{String(bump(Number(context.props.temp)))}</Text>
    </Row>,
  );
}
`,
    );
    const output = join(dir, 'CustomWidget.ios.tsx');
    const result = spawnSync(
      process.execPath,
      [join(root, 'packages/compiler/cli.mjs'), 'CustomWidget', 'ios', output, '--document', '--extensions', extension],
      { cwd: root, encoding: 'utf8' },
    );
    expect(result.status).toBe(0);
    const entry = readFileSync(output, 'utf8');
    expect(entry).not.toContain("from 'expo-widget-ui/jsx'");
    expect(entry).toContain('const { createTemplate, Scene } = (() => {');
    expect(entry).toContain('function createTemplate(');
    expect(entry).toContain('const Scene = {');
    expect(entry).toContain('const { renderCustom, icons } = (() => {');
    expect(entry).toContain('const extensions: WidgetExtensions = { render: renderCustom, icons: icons };');
    expect(entry).toContain('function renderCustom(');
    expect(entry).toContain('createTemplate(');
    expect(entry).toContain('<Row spacing={4}>');
    expect(entry).toContain('function bump(');
    expect(entry).toContain('const icons = { sun: \'☀\' };');
    expect(entry).toContain('CustomComponentContext');
    expect(entry).toContain('lowerDocument(snapshot.document, snapshot.data, env, extensions)');

    const runtimeImport = join(dir, 'runtime.ts');
    writeFileSync(
      runtimeImport,
      `import { Text } from '@expo/ui/swift-ui';
export function renderCustom() { return null; }
`,
    );
    const rejected = spawnSync(
      process.execPath,
      [join(root, 'packages/compiler/cli.mjs'), 'CustomWidget', 'ios', join(dir, 'Bad.ios.tsx'), '--document', '--extensions', runtimeImport],
      { cwd: root, encoding: 'utf8' },
    );
    expect(rejected.status).toBe(1);
    expect(rejected.stderr).toContain('Only expo-widget-ui/jsx supports runtime imports');

    const forbidden = join(dir, 'forbidden.tsx');
    writeFileSync(
      forbidden,
      `import { Text, Scene } from 'expo-widget-ui/jsx';
export function renderCustom() { return Scene ? null : Text; }
`,
    );
    const unsafe = spawnSync(
      process.execPath,
      [join(root, 'packages/compiler/cli.mjs'), 'CustomWidget', 'ios', join(dir, 'Unsafe.ios.tsx'), '--document', '--extensions', forbidden],
      { cwd: root, encoding: 'utf8' },
    );
    expect(unsafe.status).toBe(1);
    expect(unsafe.stderr).toContain('use Scene.Text');

    const unexported = join(dir, 'unexported.tsx');
    writeFileSync(
      unexported,
      `const icons = {};
function renderCustom() { return null; }
`,
    );
    const notExported = spawnSync(
      process.execPath,
      [join(root, 'packages/compiler/cli.mjs'), 'CustomWidget', 'ios', join(dir, 'Unexported.ios.tsx'), '--document', '--extensions', unexported],
      { cwd: root, encoding: 'utf8' },
    );
    expect(notExported.status).toBe(1);
    expect(notExported.stderr).toContain('must be exported');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});