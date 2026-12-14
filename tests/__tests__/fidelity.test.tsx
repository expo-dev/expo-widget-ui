import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { act } from 'react';
import { Text } from 'react-native';
import { createRoot } from 'test-renderer';
import sample from '../../fixtures/counter.json';
import { capabilities, importDocument, lowerDocument, type WidgetDocument } from '../../packages/core';
import { WidgetView, type RendererAdapter } from '../../packages/preview/WidgetView';

const document = importDocument(JSON.stringify(sample));

test('preview infers the widget family from its size so variants resolve like the desktop host', async () => {
  const variants: WidgetDocument = {
    schemaVersion: 1,
    id: 'families',
    root: { type: 'text', id: 'base', text: 'base' },
    variants: [
      { when: { family: 'compact' }, root: { type: 'text', id: 'small', text: 'small' } },
      { when: { family: 'regular' }, root: { type: 'text', id: 'medium', text: 'medium' } },
      { when: { family: 'expanded' }, root: { type: 'text', id: 'large', text: 'large' } },
    ],
  };
  let family: string | undefined;
  let text = '';
  const adapter: RendererAdapter = {
    platform: 'ios',
    capabilities: capabilities({ platform: 'ios', host: 'widget', appearance: 'light' }),
    render(scene, env) {
      family = env.family;
      for (const node of Object.values(scene.elements)) {
        if (node.type === 'Text') text = node.text;
      }
      return <Text>{text}</Text>;
    },
  };
  const root = createRoot();
  for (const [size, expectedFamily, expectedText] of [
    [{ width: 160, height: 160 }, 'compact', 'small'],
    [{ width: 340, height: 160 }, 'regular', 'medium'],
    [{ width: 340, height: 340 }, 'expanded', 'large'],
  ] as const) {
    await act(async () => root.render(<WidgetView document={variants} adapter={adapter} size={size} />));
    expect(text).toBe(expectedText);
    expect(family).toBe(expectedFamily);
  }
  await act(async () => root.unmount());
});

test('preview and widget hosts lower the same document to an identical scene', () => {
  const base = {
    platform: 'ios' as const,
    appearance: 'light' as const,
    family: 'regular' as const,
    size: { width: 340, height: 160 },
  };
  const data = { count: 4 };
  expect(lowerDocument(document, data, { ...base, host: 'preview' })).toEqual(
    lowerDocument(document, data, { ...base, host: 'widget' }),
  );
});

test('font sizes stay fixed even if an unknown scale reaches lowering', () => {
  const env = { host: 'preview' as const, platform: 'ios' as const, appearance: 'light' as const };
  const pick = (fontScale?: number) => {
    const scene = lowerDocument(document, {}, { ...env, fontScale } as typeof env);
    const title = scene.elements.title;
    return title?.type === 'Text' ? title.styles?.find((style) => style[0] === 'font') : undefined;
  };
  expect(pick(2)).toEqual(pick());
  expect(pick()).toEqual(['font', { size: 18, weight: 'bold' }]);
});

test('generated entries inline the shared renderer and use the same canvas rules', () => {
  const dir = mkdtempSync(join(tmpdir(), 'expo-widget-ui-'));
  const clip = fileURLToPathSafe();
  try {
    for (const platform of ['ios', 'android'] as const) {
      const output = join(dir, platform + '.tsx');
      execFileSync(
        process.execPath,
        [join(clip, 'packages/compiler/cli.mjs'), 'CounterWidget', platform, output, '--document'],
        { cwd: clip },
      );
      const entry = readFileSync(output, 'utf8');
      if (platform === 'ios') {
        expect(entry).toContain('renderScene(tree, undefined, new Date(),');
        expect(entry).toContain('An aspect-filled image reports the size it needs at the');
        expect(entry).toContain("systemExtraLarge");
        expect(entry).toContain('frame({ maxWidth: Infinity, maxHeight: Infinity })');
      } else {
        expect(entry).toContain('renderScene(tree, size, new Date(),');
        expect(entry).toContain('Glance has no weight modifier');
      }
      expect(entry).toContain('Invalid widget snapshot');
      expect(entry).toContain('Invalid widget document');
      expect(entry).toContain('function lowerDocument(');
      expect(entry).toContain('function familyForSize(');
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function fileURLToPathSafe() {
  return join(__dirname, '../..');
}