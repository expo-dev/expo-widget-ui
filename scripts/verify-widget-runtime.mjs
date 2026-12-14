#!/usr/bin/env node
/**
 * Verify the three generated widget routes in Expo's isolated widget runtime.
 *
 * - scene entry:     SceneWidget
 * - document entry:  CounterWidget
 * - JSX extension:   ExtensionWidget
 *
 * The script first checks that the checked-in example entries match the
 * generator, then builds the ExpoWidgets bundle and layout registry with the
 * package-local expo-widgets install, and finally renders each entry from a
 * cold VM context. No parent Expo app is required.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const expoWidgetsRoot = path.dirname(require.resolve('expo-widgets/package.json'));
const buildBundleScript = path.join(expoWidgetsRoot, 'scripts/build-bundle.mjs');
const buildRegistryScript = path.join(expoWidgetsRoot, 'scripts/build-layout-registry.mjs');
const cli = path.join(packageRoot, 'packages/compiler/cli.mjs');
const runtimeRoot = path.join(packageRoot, '.widget-runtime');
const counterFixture = path.join(packageRoot, 'fixtures/counter.json');

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(
    'Usage: node scripts/verify-widget-runtime.mjs [--platform ios|android] [--keep]',
  );
  process.exit(0);
}
const keep = args.includes('--keep');
const platformFlag = args.indexOf('--platform');
const platforms = platformFlag === -1 ? ['ios', 'android'] : [args[platformFlag + 1]];
if (platforms.some((platform) => !['ios', 'android'].includes(platform))) {
  console.error('--platform must be ios or android');
  process.exit(1);
}

const entries = (platform) => [
  {
    name: 'CounterWidget',
    file: `examples/expo-playground/CounterWidget.${platform}.tsx`,
    cliArgs: ['--document'],
  },
  {
    name: 'ExtensionWidget',
    file: `examples/expo-playground/ExtensionWidget.${platform}.tsx`,
    cliArgs: [
      '--document',
      '--extensions',
      'examples/expo-playground/widget-extension.tsx',
    ],
  },
  {
    name: 'SceneWidget',
    file: `examples/expo-playground/SceneWidget.${platform}.tsx`,
    cliArgs: [],
  },
];

function run(file, fileArgs) {
  execFileSync(process.execPath, [file, ...fileArgs], {
    cwd: packageRoot,
    stdio: 'inherit',
  });
}

function checkGeneratedEntries(platform) {
  for (const entry of entries(platform)) {
    run(cli, [entry.name, platform, entry.file, ...entry.cliArgs, '--check']);
  }
}

function buildRuntime(platform) {
  const directory = path.join(runtimeRoot, platform);
  rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });

  const widgets = entries(platform).map(({ name, file }) => ({
    name,
    initialLayout: file,
  }));
  const configFile = path.join(directory, 'config.json');
  const registryFile = path.join(directory, 'registry.json');
  const bundleFile = path.join(directory, 'ExpoWidgets.bundle');
  writeFileSync(configFile, JSON.stringify({ widgets }));

  run(buildBundleScript, [packageRoot, platform, bundleFile]);
  run(buildRegistryScript, [packageRoot, platform, registryFile, configFile]);

  const registry = JSON.parse(readFileSync(registryFile, 'utf8'));
  const layouts = {};
  for (const { name } of widgets) {
    const layout = registry.widgets?.[name]?.layout;
    assert.equal(
      typeof layout,
      'string',
      `${name}.${platform}: missing layout in the Expo Widgets registry`,
    );
    layouts[name] = layout;
  }
  return { bundleFile, layouts };
}

function createRuntime(bundleFile) {
  const context = vm.createContext({ console });
  vm.runInContext(readFileSync(bundleFile, 'utf8'), context, { filename: bundleFile });
  assert.equal(typeof context.__expoWidgetRender, 'function', 'missing __expoWidgetRender');
  assert.equal(
    typeof context.__expoWidgetHandlePress,
    'function',
    'missing __expoWidgetHandlePress',
  );
  return context;
}

function setLayout(context, layouts, name) {
  assert(layouts[name], `missing ${name} layout`);
  context.__expoWidgetLayout = vm.runInContext(`(${layouts[name]})`, context, {
    filename: `${name}.layout.js`,
  });
}

function renderAs(context, layouts, name, props, environment) {
  setLayout(context, layouts, name);
  return context.__expoWidgetRender(props, environment);
}

function pressAs(context, layouts, name, props, environment, target) {
  setLayout(context, layouts, name);
  return context.__expoWidgetHandlePress(props, { ...environment, target });
}

function flatten(value) {
  if (Array.isArray(value)) return value.flatMap(flatten);
  if (value && typeof value === 'object') {
    return [value, ...flatten(value.props?.children)];
  }
  return [];
}

function texts(tree) {
  return flatten(tree)
    .map((node) => node.props?.text)
    .filter((text) => typeof text === 'string');
}

function environment(platform, overrides = {}) {
  const env = { configuration: {}, colorScheme: 'light', ...overrides };
  if (platform === 'ios') {
    env.widgetFamily = overrides.widgetFamily ?? 'systemSmall';
  } else {
    env.widgetSize = overrides.widgetSize ?? { width: 155, height: 164 };
  }
  return env;
}

function checkScene(context, layouts, platform) {
  const scene = {
    version: 1,
    background: '#FFFFFF',
    root: 'root',
    elements: {
      root: { type: 'Column', children: ['text', 'styled', 'frame'], alignment: 'center' },
      text: {
        type: 'Text',
        text: 'Scene OK',
        styles: [
          ['font', { size: 16, weight: 'regular' }],
          ['lines', 1],
        ],
      },
      styled: {
        type: 'Text',
        text: 'Styled',
        styles: [
          ['font', { size: 12, weight: 'regular' }],
          ['lines', 1],
          ['fill', '#FF0000'],
          ['opacity', 0.5],
          ['frame', { maxWidth: 100 }],
        ],
      },
      frame: {
        type: 'Column',
        alignment: 'center',
        children: ['frameText'],
        styles: [['frame', { width: 120, height: 80, alignment: 'topLeading' }]],
      },
      frameText: { type: 'Text', text: 'Framed', styles: [['font', { size: 12, weight: 'regular' }], ['lines', 1]] },
    },
  };
  const snapshot = { revision: 1, publishedAt: 1, scene };
  const tree = renderAs(
    context,
    layouts,
    'SceneWidget',
    { snapshot: JSON.stringify(snapshot) },
    environment(platform),
  );
  assert(
    texts(tree).includes('Scene OK'),
    `${platform}: scene entry did not render Scene OK`,
  );
  const nodes = flatten(tree);
  const styled = nodes.find((node) => node.props?.text === 'Styled');
  assert(styled, `${platform}: styled scene text missing`);
  if (platform === 'android') {
    assert.equal(styled.props?.color, '#FF000080', 'android: scene opacity was not applied');
    assert(
      (styled.props?.modifiers ?? []).some(
        (modifier) => modifier.$type === 'width' && modifier.width === 100,
      ),
      'android: numeric frame maxWidth was not applied',
    );
    const frame = nodes.find(
      (node) =>
        node.type === 'BoxView' &&
        (node.props?.modifiers ?? []).some(
          (modifier) => modifier.$type === 'width' && modifier.width === 120,
        ),
    );
    assert(frame, 'android: frame alignment wrapper missing');
    assert.equal(frame.props?.contentAlignment, 'topStart', 'android: frame alignment was not applied');
  } else {
    const modifiers = styled.props?.modifiers ?? [];
    assert(
      modifiers.some((modifier) => modifier.$type === 'opacity')
        && modifiers.some((modifier) => modifier.$type === 'frame'),
      'ios: scene opacity/frame modifiers missing',
    );
  }
}

function checkDocument(context, layouts, platform, bundleFile) {
  const document = JSON.parse(readFileSync(counterFixture, 'utf8'));
  document.root.children.push(
    {
      type: 'stack',
      id: 'stack',
      children: [
        { type: 'image', id: 'photo', uri: 'file:///example-1.jpg', style: { width: 24, height: 24 } },
        { type: 'spacer', id: 'space', style: { width: 3 } },
      ],
    },
    { type: 'divider', id: 'divider' },
  );
  const snapshot = {
    revision: 1,
    document,
    data: document.initialData,
    publishedAt: 1,
  };
  const props = { snapshot: JSON.stringify(snapshot) };
  const android = platform === 'android';
  const required = android
    ? [
        'ColumnView',
        'RowView',
        'BoxView',
        'TextView',
        'ImageView',
        'Button',
        'SpacerView',
        'LinearProgressIndicatorView',
      ]
    : [
        'VStackView',
        'HStackView',
        'ZStackView',
        'TextView',
        'ImageView',
        'Button',
        'SpacerView',
        'DividerView',
        'ProgressView',
      ];

  for (const colorScheme of ['light', 'dark']) {
    const tree = renderAs(
      context,
      layouts,
      'CounterWidget',
      props,
      environment(platform, { colorScheme }),
    );
    const nodes = flatten(tree);
    const types = new Set(nodes.map((node) => node.type));
    for (const type of required) {
      assert(types.has(type), `${platform}/${colorScheme}: missing ${type} (${[...types].join(', ')})`);
    }
    assert(
      texts(tree).includes('Count 0'),
      `${platform}/${colorScheme}: document text did not render`,
    );

    const root = nodes.find((node) => node.type === (android ? 'ColumnView' : 'VStackView'));
    assert(root, `${platform}/${colorScheme}: missing document root`);
    const modifiers = root.props?.modifiers ?? [];
    const panel = modifiers.find((modifier) => modifier.$type === 'background');
    const panelColor = android ? panel?.color : panel?.style?.color;
    assert.equal(
      panelColor,
      colorScheme === 'light' ? '#EBF7FF' : '#10334A',
      `${platform}/${colorScheme}: wrong document background`,
    );
    assert.equal(
      modifiers.map((modifier) => modifier.$type).join(','),
      android ? 'background,fillMaxWidth,fillMaxHeight,padding' : 'padding,frame,background',
      `${platform}/${colorScheme}: unexpected root modifiers`,
    );
    if (android) {
      assert(
        nodes.some(
          (node) =>
            node.type === 'BoxView' &&
            (node.props?.modifiers ?? []).some(
              (modifier) => modifier.$type === 'height' && modifier.height === 1,
            ),
        ),
        `${platform}/${colorScheme}: divider did not render as a 1dp box`,
      );
    }
  }

  let current = snapshot;
  for (const [target, expected] of [
    ['more', 1],
    ['more', 2],
    ['less', 1],
    ['less', 0],
  ]) {
    const result = pressAs(
      context,
      layouts,
      'CounterWidget',
      { snapshot: JSON.stringify(current) },
      environment(platform, { colorScheme: 'light' }),
      target,
    );
    assert(result?.snapshot, `${platform}: ${target} did not return a snapshot`);
    current = JSON.parse(result.snapshot);
    const tree = renderAs(
      context,
      layouts,
      'CounterWidget',
      { snapshot: JSON.stringify(current) },
      environment(platform, { colorScheme: 'light' }),
    );
    assert(
      texts(tree).includes(`Count ${expected}`),
      `${platform}: ${target} produced the wrong count`,
    );
  }

  // The action result must be a serializable snapshot that a cold runtime can
  // restore without any application globals.
  const cold = createRuntime(bundleFile);
  const coldTree = renderAs(
    cold,
    layouts,
    'CounterWidget',
    { snapshot: JSON.stringify(current) },
    environment(platform, { colorScheme: 'light' }),
  );
  assert(
    texts(coldTree).includes('Count 0'),
    `${platform}: cold snapshot restoration failed`,
  );
}

function checkExtension(context, layouts, platform) {
  const document = {
    schemaVersion: 1,
    id: 'extension',
    root: {
      type: 'row',
      id: 'row',
      children: [
        {
          type: 'custom',
          id: 'weather',
          component: 'weather',
          props: { unit: 'C' },
          binding: 'weather',
        },
        { type: 'icon', id: 'icon', name: 'star.fill', fallback: '★' },
      ],
    },
  };
  const snapshot = {
    revision: 1,
    document,
    data: { weather: { temp: 21 } },
    publishedAt: 1,
  };
  const tree = renderAs(
    context,
    layouts,
    'ExtensionWidget',
    { snapshot: JSON.stringify(snapshot) },
    environment(platform, { widgetFamily: 'systemSmall' }),
  );
  assert(
    texts(tree).includes('21°C'),
    `${platform}: JSX custom template text missing`,
  );
  if (platform === 'android') {
    assert(texts(tree).includes('☀'), `${platform}: custom icon fallback missing`);
    assert(texts(tree).includes('★'), `${platform}: document icon fallback missing`);
  } else {
    assert(
      flatten(tree).some((node) => node.type === 'ImageView'),
      `${platform}: custom icon image missing`,
    );
  }
}

let failed = false;
try {
  for (const platform of platforms) {
    console.log(`\n== expo-widget-ui isolated ${platform} runtime ==`);
    checkGeneratedEntries(platform);
    const { bundleFile, layouts } = buildRuntime(platform);
    const context = createRuntime(bundleFile);
    checkScene(context, layouts, platform);
    checkDocument(context, layouts, platform, bundleFile);
    checkExtension(context, layouts, platform);
    console.log(`Verified scene, document and JSX extension entries on ${platform}`);
  }
  console.log('\nIsolated widget runtime verification passed.');
} catch (error) {
  failed = true;
  console.error(`\nRuntime artifacts kept at ${runtimeRoot}`);
  throw error;
} finally {
  if (!keep && !failed) rmSync(runtimeRoot, { recursive: true, force: true });
  else if (existsSync(runtimeRoot)) console.log(`Runtime artifacts: ${runtimeRoot}`);
}