import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

function source(url) {
  return ts.createSourceFile(
    fileURLToPath(url),
    readFileSync(url, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
}

/**
 * Read a named top-level function declaration from a TypeScript source file and
 * return it as source text for inlining into a generated widget entry.
 */
export function inlineFunction(url, name) {
  const file = source(url);
  const fn = file.statements.find((item) => ts.isFunctionDeclaration(item) && item.name?.text === name);
  if (!fn?.body) throw new Error('Missing function ' + name);
  return fn.getText(file).replace(/^export /, '');
}

const EXTENSION_MODULES = new Set([
  'expo-widget-ui/core',
  'expo-widget-ui/scene',
  'expo-widget-ui/jsx',
]);

/**
 * Load a trusted, build-time extension module for generic widget entries.
 * It must export `renderCustom(name, context)` and may export `icons` plus
 * helper functions/constants. Runtime imports are rejected because the
 * generated entry runs in an isolated runtime.
 */
export function loadExtension(url) {
  const file = source(url);
  const statements = [];
  const typeImports = [];
  const jsxImports = new Set();
  let hasRender = false;
  let hasIcons = false;
  for (const statement of file.statements) {
    if (ts.isImportDeclaration(statement)) {
      const moduleName = statement.moduleSpecifier.text;
      const bindings = statement.importClause?.namedBindings;
      if (!bindings || !ts.isNamedImports(bindings))
        throw new Error('Extension imports must be named imports');
      if (statement.importClause?.isTypeOnly) {
        if (!EXTENSION_MODULES.has(moduleName))
          throw new Error('Unsupported extension import: ' + moduleName);
        typeImports.push({
          module: moduleName,
          names: bindings.elements.map((element) => {
            const imported = element.propertyName?.text ?? element.name.text;
            const local = element.name.text;
            return imported === local ? imported : imported + ' as ' + local;
          }),
        });
        continue;
      }
      if (moduleName !== 'expo-widget-ui/jsx')
        throw new Error(
          'Only expo-widget-ui/jsx supports runtime imports in extension modules',
        );
      for (const element of bindings.elements) {
        if (element.propertyName)
          throw new Error('Extension JSX imports cannot be aliased; use createTemplate and Scene');
        const imported = element.name.text;
        if (imported !== 'createTemplate' && imported !== 'Scene')
          throw new Error(
            'Extension JSX imports are limited to createTemplate and Scene; use Scene.' +
              imported,
          );
        jsxImports.add(imported);
      }
      continue;
    }
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      if (statement.name.text === 'renderCustom') {
        if (!statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword))
          throw new Error('Extension renderCustom must be exported');
        hasRender = true;
      }
      statements.push(statement.getText(file).replace(/^export\s+/, ''));
      continue;
    }
    if (ts.isVariableStatement(statement)) {
      const exported = statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name)) continue;
        if (declaration.name.text === 'renderCustom') {
          if (!exported) throw new Error('Extension renderCustom must be exported');
          hasRender = true;
        }
        if (declaration.name.text === 'icons') hasIcons = true;
      }
      statements.push(statement.getText(file).replace(/^export\s+/, ''));
      continue;
    }
    if (
      ts.isTypeAliasDeclaration(statement) ||
      ts.isInterfaceDeclaration(statement)
    ) {
      statements.push(statement.getText(file).replace(/^export\s+/, ''));
      continue;
    }
    if (ts.isEmptyStatement(statement)) continue;
    throw new Error('Unsupported top-level statement in extension module');
  }
  if (!hasRender) throw new Error('Extension module must export renderCustom');
  return { statements, typeImports, jsxImports: [...jsxImports], hasIcons };
}

const TEMPLATE_MODULES = new Map([
  ['./scene', 'expo-widget-ui/scene'],
  ['../protocol/actions', 'expo-widget-ui/core'],
  ['react', 'react'],
]);
let templateRuntimeCache;

/** React-free template runtime inlined when extensions import createTemplate/Scene. */
export function loadTemplateRuntime() {
  if (templateRuntimeCache) return templateRuntimeCache;
  const file = source(new URL('../core/template.ts', import.meta.url));
  const statements = [];
  const typeImports = [];
  for (const statement of file.statements) {
    if (ts.isImportDeclaration(statement)) {
      if (!statement.importClause?.isTypeOnly)
        throw new Error('Template runtime must use type-only imports');
      const moduleName = TEMPLATE_MODULES.get(statement.moduleSpecifier.text);
      if (!moduleName)
        throw new Error('Unsupported template runtime import: ' + statement.moduleSpecifier.text);
      const bindings = statement.importClause.namedBindings;
      if (!bindings || !ts.isNamedImports(bindings))
        throw new Error('Template runtime type imports must be named');
      typeImports.push({
        module: moduleName,
        names: bindings.elements.map((element) =>
          element.propertyName
            ? element.propertyName.text + ' as ' + element.name.text
            : element.name.text,
        ),
      });
      continue;
    }
    if (
      ts.isFunctionDeclaration(statement) ||
      ts.isVariableStatement(statement) ||
      ts.isTypeAliasDeclaration(statement) ||
      ts.isInterfaceDeclaration(statement)
    ) {
      statements.push(statement.getText(file).replace(/^export\s+/, ''));
      continue;
    }
    if (ts.isEmptyStatement(statement)) continue;
    throw new Error('Unsupported top-level statement in template runtime');
  }
  templateRuntimeCache = { statements, typeImports };
  return templateRuntimeCache;
}

function checkIcons(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('icons must be an object');
  for (const glyph of Object.values(value))
    if (typeof glyph !== 'string' || !glyph)
      throw new Error('icons values must be non-empty strings');
  return value;
}

function rendererEntry(platform, extraModifiers = []) {
  const url = new URL('../renderer-expo/' + platform + '/render.tsx', import.meta.url);
  const renderer = source(url);
  const additions = ['containerBackground', ...extraModifiers];
  const imports = renderer.statements
    .filter((s) => ts.isImportDeclaration(s) && !s.importClause?.isTypeOnly)
    .map((s) => {
      const declaration = s.getText(renderer);
      if (s.moduleSpecifier.text !== '@expo/ui/swift-ui/modifiers') return declaration;
      return declaration.replace('{', '{ ' + additions.join(', ') + ',');
    })
    .join('\n');
  return { url, imports };
}

// Trusted build-time extensions can provide their own props/selection/reducer.
// No strings from a WidgetDocument are ever spliced into source code.
/**
 * Generate a JSON document entry (or a trusted custom entry). Used by
 * `--document`; the default CLI uses {@link generateSceneEntry}.
 *
 * `extension` is produced by {@link loadExtension} and inlines custom component
 * rendering plus icon maps into the isolated runtime.
 */
export function generateEntry({ kind, platform, custom, extension, icons }) {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(kind) || !['ios', 'android'].includes(platform))
    throw new Error('Invalid widget target');
  const ios = platform === 'ios';
  const generic = !custom;
  if (!generic && (extension || icons !== undefined))
    throw new Error('Custom entries do not accept extension or icons');
  if (generic && extension && !Array.isArray(extension.statements))
    throw new Error('Pass loadExtension(url) as extension');
  if (icons !== undefined) checkIcons(icons);
  const { url, imports } = rendererEntry(platform, custom ? ['widgetURL'] : []);
  const core = {
    binding: ['pathParts', 'lookup', 'interpolate'],
    tokens: ['resolveToken'],
    family: ['familyForSize'],
    normalize: ['selectRoot', 'commonStyles', 'lowerDocument'],
    reducer: ['reduceAction'],
  };
  const templateRuntime =
    generic && extension?.jsxImports?.length ? loadTemplateRuntime() : undefined;
  const runtimeBlock = templateRuntime
    ? `const { ${extension.jsxImports.join(', ')} } = (() => {\n${templateRuntime.statements.join('\n')}\n  return { createTemplate, Scene };\n})();`
    : undefined;
  // Keep extension helpers isolated so they cannot shadow or be shadowed by
  // the inlined core/renderer functions.
  const extensionNames = extension?.hasIcons ? ['renderCustom', 'icons'] : ['renderCustom'];
  const extensionBlock = extension
    ? `const { ${extensionNames.join(', ')} } = (() => {\n${extension.statements.join('\n')}\n  return { ${extensionNames.join(', ')} };\n})();`
    : undefined;
  const functions = custom
    ? custom.functions
    : [
        ...Object.entries(core).flatMap(([file, names]) =>
          names.map((name) => inlineFunction(new URL('../core/' + file + '.ts', import.meta.url), name)),
        ),
        ...(runtimeBlock ? [runtimeBlock] : []),
        ...(extensionBlock ? [extensionBlock] : []),
      ];
  const code = [inlineFunction(url, 'renderScene'), ...functions]
    .join('\n\n')
    .split('\n')
    .map((line) => (line ? '  ' + line : ''))
    .join('\n');

  const iconsExpression = extension?.hasIcons ? 'icons' : icons ? JSON.stringify(icons) : undefined;
  const renderExpression = generic && extension ? 'renderCustom' : undefined;
  const extensionFields = [
    ...(renderExpression ? ['render: ' + renderExpression] : []),
    ...(iconsExpression ? ['icons: ' + iconsExpression] : []),
  ];
  const extensionArg = extensionFields.length ? 'extensions' : 'undefined';
  const extensionSetup = extensionFields.length
    ? `\n  const extensions: WidgetExtensions = { ${extensionFields.join(', ')} };\n`
    : '';

  const body =
    custom?.body ??
    `
  if (!props?.snapshot) return <Text>{${JSON.stringify(kind)}}</Text>;
  let snapshot: WidgetSnapshot;
  try {
    snapshot = JSON.parse(props.snapshot) as WidgetSnapshot;
  } catch {
    return <Text>Invalid widget snapshot</Text>;
  }
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot))
    return <Text>Invalid widget snapshot</Text>;
  ${ios ? 'const family = host.widgetFamily;' : 'const size = host.widgetSize;'}
  const env: RenderEnvironment = {
    platform: '${platform}', host: 'widget', appearance: host.colorScheme ?? 'light',
    renderingMode: host.widgetRenderingMode,
    ${ios ? "family: family === 'systemSmall' ? 'compact' : family === 'systemMedium' ? 'regular' : family === 'systemLarge' || family === 'systemExtraLarge' ? 'expanded' : snapshot.family," : "size, family: familyForSize(size) ?? snapshot.family,"}
  };
  ${extensionSetup}
  let tree: NormalizedWidgetNode;
  try {
    tree = lowerDocument(snapshot.document, snapshot.data, env, ${extensionArg});
  } catch (error) {
    if (typeof console !== 'undefined') console.warn('[expo-widget-ui] invalid widget document', error);
    return <Text>Invalid widget document</Text>;
  }
  // Android reports the exact dp bounds, so relative frames use the same
  // canvas-based math as the in-app preview instead of fill-only fallbacks.
  const body = renderScene(tree, ${ios ? 'undefined' : 'size'}, new Date(), action => {
    try {
      const data = reduceAction(snapshot.document, snapshot.data, action);
      return { snapshot: JSON.stringify({ ...snapshot, data }) };
    } catch {
      return undefined;
    }
  });
  return ${ios ? '<ZStack modifiers={[containerBackground(tree.background, "widget"), frame({ maxWidth: Infinity, maxHeight: Infinity })]}>{body}</ZStack>' : '<Box>{body}</Box>'};
`;

  let types;
  if (custom?.types) types = custom.types;
  else {
    const merged = new Map();
    const add = (module, names) => {
      if (!merged.has(module)) merged.set(module, new Set());
      for (const name of names) merged.get(module).add(name);
    };
    add('react', ['ComponentProps', 'JSX']);
    add('expo-widget-ui/scene', ['WidgetSpec', 'SceneStyle', 'SceneNode', 'CustomSceneTemplate']);
    add('expo-widget-ui/core', [
      'JsonObject',
      'JsonValue',
      'WidgetAction',
      'WidgetDocument',
      'WidgetSnapshot',
      'DesignTokens',
      'RenderEnvironment',
      'NormalizedWidgetNode',
      'WidgetNode',
      'WidgetExtensions',
    ]);
    for (const item of extension?.typeImports ?? []) add(item.module, item.names);
    for (const item of templateRuntime?.typeImports ?? []) add(item.module, item.names);
    types = [...merged]
      .map(([module, names]) => `import type { ${[...names].join(', ')} } from '${module}';`)
      .join('\n');
    types += `\ntype Props = { snapshot: string };\ntype Configuration = undefined;`;
  }

  return `// Generated by expo-widget-ui. Do not edit.
${custom ? "import type { ComponentProps, JSX } from 'react';" : ''}
${custom ? "import type { WidgetSpec, SceneStyle } from 'expo-widget-ui/scene';" : ''}
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
${imports}
${types}

function WidgetLayout(props: Props | undefined, host: WidgetEnvironment<Configuration>${ios ? '' : ' & { widgetSize?: { width: number; height: number } }'}) {
  'widget';

${code}
${body}
}

export default createWidget<Props, Configuration>('${kind}', WidgetLayout);
`;
}

/**
 * Generate the default scene entry. It inlines `renderScene` only and renders
 * the published `{ scene, data }` snapshot without document lowering.
 *
 * CLI: `expo-widget-ui Kind ios|android output.tsx`
 */
export function generateSceneEntry({ kind, platform }) {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(kind) || !['ios', 'android'].includes(platform))
    throw new Error('Invalid widget target');
  const ios = platform === 'ios';
  const { url, imports } = rendererEntry(platform);
  const code = inlineFunction(url, 'renderScene')
    .split('\n')
    .map((line) => (line ? '  ' + line : ''))
    .join('\n');
  const body = `
  if (!props?.snapshot) return <Text>{${JSON.stringify(kind)}}</Text>;
  let snapshot: Snapshot;
  try {
    snapshot = JSON.parse(props.snapshot) as Snapshot;
  } catch {
    return <Text>Invalid widget scene</Text>;
  }
  if (
    !snapshot ||
    typeof snapshot !== 'object' ||
    !snapshot.scene ||
    snapshot.scene.version !== 1 ||
    typeof snapshot.scene.background !== 'string'
  )
    return <Text>Invalid widget scene</Text>;
  ${ios ? '' : 'const size = host.widgetSize;'}
  const body = renderScene(snapshot.scene, ${ios ? 'undefined' : 'size'}, new Date());
  return ${ios ? '<ZStack modifiers={[containerBackground(snapshot.scene.background, "widget"), frame({ maxWidth: Infinity, maxHeight: Infinity })]}>{body}</ZStack>' : '<Box modifiers={[fillMaxWidth(), fillMaxHeight(), background(snapshot.scene.background)]}>{body}</Box>'};
`;
  return `// Generated by expo-widget-ui. Do not edit.
import type { ComponentProps, JSX } from 'react';
import type { WidgetSpec, SceneStyle } from 'expo-widget-ui/scene';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
${imports}
type Snapshot = {
  revision?: number;
  publishedAt?: number;
  family?: 'compact' | 'regular' | 'expanded';
  scene: WidgetSpec<object>;
  data?: Record<string, unknown>;
};
type Props = { snapshot: string };
type Configuration = undefined;

function WidgetLayout(props: Props | undefined, host: WidgetEnvironment<Configuration>${ios ? '' : ' & { widgetSize?: { width: number; height: number } }'}) {
  'widget';

${code}
${body}
}

export default createWidget<Props, Configuration>('${kind}', WidgetLayout);
`;
}

function writeGenerated(output, source, check) {
  const file = output instanceof URL ? fileURLToPath(output) : String(output);
  if (!check) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, source);
    return;
  }
  let current;
  try {
    current = readFileSync(file, 'utf8');
  } catch {
    throw new Error(file + ' is missing. Generate widget entries.');
  }
  if (current !== source) throw new Error(file + ' is stale. Regenerate widget entries.');
}

/** Write a scene entry. With `check`, throw when the existing file is stale. */
export function writeSceneEntry(output, options, check = false) {
  writeGenerated(output, generateSceneEntry(options), check);
}

/** Write a JSON/custom entry. With `check`, throw when the existing file is stale. */
export function writeEntry(output, options, check = false) {
  writeGenerated(output, generateEntry(options), check);
}