# expo-widget-ui

Write one TSX widget layout and render it both in the app and on the iOS /
Android home screen. A shared `WidgetScene` intermediate tree maps to
`@expo/ui/swift-ui` and `@expo/ui/jetpack-compose`; the same `renderScene`
implementation is inlined into the isolated Expo Widgets entry.

```text
one TSX layout
      |
  createScene (Scene.* elements)
      |
  WidgetScene  (serializable intermediate tree)
      |
  +---+---------------------+
  |                         |
SceneView               generated widget entry
@expo/ui Host           inlined renderScene
```

This is **TSX-first**. JSON `WidgetDocument`s remain available under
`expo-widget-ui/json` for remote layouts, visual editors and untrusted input.
You do not need JSON for a normal local component library.

| Entry | Purpose |
|---|---|
| `expo-widget-ui` | TSX scene API, `SceneView`, `registerWidget`, `publishScene` |
| `expo-widget-ui/json` | `WidgetDocument`, validation, `WidgetView`, editor, `publishWidget` |
| `expo-widget-ui/scene` | scene types, style tuples and icon names |
| `expo-widget-ui/jsx` | scene elements, style helpers, `createScene`, `createTemplate` |
| `expo-widget-ui/compiler` | scene/document widget entry generator |

For AI coding agents, see [AGENTS.md](AGENTS.md) for the short operating contract.

- Expo SDK: **58 only**. Other SDK versions are reported as `unverified` by the
  optional document protocol.
- Platforms: **iOS 17+**, **Android API 31+ for rounded corners**; **Web
  preview only** (no web widget hosting or publishing).
- Peers: `@expo/ui`, `expo`, `expo-widgets`, `expo-file-system`, `react`,
  `react-native`.

---

## Contents

1. [Why one layout renders twice](#why-one-layout-renders-twice)
2. [Requirements](#requirements)
3. [Install](#install)
4. [TSX quick start](#tsx-quick-start)
5. [JSON route (optional)](#json-route-optional)
6. [JSON preview API](#json-preview-api)
7. [JSON editor API](#json-editor-api)
8. [Desktop integration](#desktop-integration)
9. [Capability matrix](#capability-matrix)
10. [JSX scene API](#jsx-scene-api)
11. [Fidelity guarantees and limits](#fidelity-guarantees-and-limits)
12. [Testing](#testing)
13. [Publishing to npm](#publishing-to-npm)
14. [Export map](#export-map)
15. [Troubleshooting](#troubleshooting)

---

## Why one layout renders twice

1. `createScene()` converts TSX into a `WidgetScene` tree. Styles, children and
   serializable actions live in the scene; no React elements cross the widget
   boundary.
2. `SceneView` renders that scene in the app through `@expo/ui`.
3. The code generator inlines `renderScene()` into the widget entry and feeds it
   the same scene from a JSON snapshot.
4. `publishScene()` serializes `{ scene, data }` and sends it to Expo Widgets.

The platform-specific code is limited to two renderer adapters maintained by
this library. Application code writes one TSX tree.

The test suite guards that both hosts render the same scene and that generated
entries inline the same renderer.

---

## Requirements

- An Expo SDK 58 project with a development build. Expo Go cannot contain
  `expo-widgets` / `@expo/ui` native code.
- A widget kind registered in `app.json` through the `expo-widgets` config
  plugin. Kinds cannot be created at runtime.
- Native prebuild after changing widget configuration or the `expo-widget-ui`
  config plugin.
- Node 20+ for the CLI and build scripts.

Recommended for exact Android sizing and faster interactive reloads:

- `expo-widgets@58.0.30` plus the companion patch shipped in
  [`patches/expo-widgets@58.0.30.patch`](patches/expo-widgets@58.0.30.patch).
  It exposes the measured Glance size to widget layouts and button handlers.
  Without it, Android falls back to the `family` passed to `publishScene()` /
  `publishWidget()`.

---

## Install

```sh
npx expo install expo-widget-ui @expo/ui expo-widgets expo-file-system
```

`expo-widgets` and `expo-file-system` are optional peers at the package level:
scene rendering and preview work without them. Desktop publishing and image
caching need them.

Apply the optional patch if you want measured Android sizes:

```sh
# pnpm
pnpm add -D patch-package
# package.json: "prepare": "patch-package"
```

Copy `node_modules/expo-widget-ui/patches/expo-widgets@58.0.30.patch` into your
project's `patches/` directory, then run `npx patch-package`. With pnpm you can
instead point `pnpm.patchedDependencies` at the shipped patch file.

### app.json / app.config.js

```json
{
  "expo": {
    "plugins": [
      "expo-widget-ui",
      [
        "expo-widgets",
        {
          "enableAndroid": true,
          "widgets": [
            {
              "name": "CounterWidget",
              "displayName": "Counter",
              "description": "A local counter",
              "ios": {
                "supportedFamilies": ["systemSmall", "systemMedium", "systemLarge"],
                "contentMarginsDisabled": true,
                "initialLayout": "widgets/CounterWidget.ios.tsx"
              },
              "android": {
                "initialLayout": "widgets/CounterWidget.android.tsx",
                "targetCellWidth": 2,
                "targetCellHeight": 2,
                "resizeMode": "both"
              }
            }
          ]
        }
      ]
    ]
  }
}
```

- `name` must equal the kind passed to `createWidget` / `registerWidget`.
- Set `contentMarginsDisabled: true` on iOS. The preview draws edge to edge;
  leaving default system content margins enabled makes the real widget inset
  differently.
- The `expo-widget-ui` config plugin teaches the Expo Widgets Android Gradle
  task to track generated `initialLayout` files for both Groovy and Kotlin DSL
  build files.

---

## TSX quick start

### 1. Build one scene

```tsx
import { Scene, createScene } from 'expo-widget-ui';

export function counterScene(count: number) {
  return createScene(
    <Scene.Column spacing={8} modifiers={[Scene.padding({ all: 12 })]}>
      <Scene.Text>{`Count ${count}`}</Scene.Text>
      <Scene.Pressable action={{ type: 'refresh' }}>
        <Scene.Text>Refresh</Scene.Text>
      </Scene.Pressable>
    </Scene.Column>,
    { background: '#EBF7FF' },
  );
}
```

`Scene.*` contains `Row`, `Column`, `Box`, `Text`, `Image`, `Icon`, `Spacer`,
`Progress`, `Divider`, `Circle`, `Rectangle`, `Timer`, `RelativeDate`,
`Pressable` and style helpers such as `Scene.padding`, `Scene.frame`,
`Scene.background`, `Scene.font`, `Scene.foregroundStyle` and `Scene.shapes`.

The scene is plain serializable data. Rebuild it when data changes; no template
language or document binding is involved.

### 2. Preview in the app

```tsx
import { SceneView } from 'expo-widget-ui';

<SceneView
  scene={counterScene(3)}
  size={{ width: 160, height: 160 }}
  appearance="light"
  onAction={(action) => handleWidgetAction(action)}
/>;
```

`size` is in points on iOS and dp on Android. Use the real home-screen size for
the current device/family. `SceneView` always uses the current device's native
renderer.

### 3. Generate the widget entries

```sh
npx expo-widget-ui CounterWidget ios widgets/CounterWidget.ios.tsx
npx expo-widget-ui CounterWidget android widgets/CounterWidget.android.tsx
```

The default CLI mode generates a **scene entry**: it inlines `renderScene` and
renders the published `WidgetScene` directly. Use `--check` in CI.

### 4. Register and publish

```tsx
import { Platform } from 'react-native';
import { publishScene, registerWidget } from 'expo-widget-ui';
import widget from './widgets/CounterWidget';

registerWidget('CounterWidget', widget, {
  platform: Platform.OS === 'android' ? 'android' : 'ios',
  osVersion: Number.parseInt(String(Platform.Version), 10),
});

await publishScene('CounterWidget', {
  scene: counterScene(3),
  family: 'compact',
});
```

Publishing is explicit. The native host persists the latest successful scene
snapshot. Stateful taps on the home screen are intentionally out of scope for
this static route; use the JSON/custom route when the widget must mutate data
while the app is closed.

### JSON when you need it

```tsx
import { WidgetView, importDocument, publishWidget } from 'expo-widget-ui/json';
```

```sh
npx expo-widget-ui CounterWidget ios widgets/CounterWidget.ios.tsx --document
```

Use JSON for remote layouts, visual editing, schema validation or server
templates. The rest of this README documents that optional route in detail; the
TSX scene route remains the recommended default.

---

## JSON route (optional)

Import the APIs in this section from `expo-widget-ui/json`. All inputs are plain JSON. Functions, class instances, `Date`, `NaN`,
`undefined`, cyclic references and prototype keys are rejected.

### Document

```ts
interface WidgetDocument {
  schemaVersion: 1;
  id: string;
  root: WidgetNode;
  initialData?: JsonObject;
  actions?: Record<string, ActionDefinition>;
  tokens?: DesignTokens;
  variants?: WidgetVariant[];
}
```

Example:

```json
{
  "schemaVersion": 1,
  "id": "counter",
  "initialData": { "count": 0 },
  "actions": {
    "increment": { "operation": "increment", "path": "count", "value": 1 }
  },
  "tokens": {
    "colors": {
      "panel": { "light": "#EBF7FF", "dark": "#10334A" }
    }
  },
  "root": {
    "id": "root",
    "type": "column",
    "style": {
      "width": "fill",
      "height": "fill",
      "padding": 12,
      "background": "$colors.panel",
      "alignment": "center"
    },
    "children": [
      { "id": "title", "type": "text", "text": "Count {{count}}" },
      { "id": "more", "type": "button", "label": "+", "action": { "type": "dispatch", "name": "increment" } }
    ]
  }
}
```

### Nodes

| `type` | Fields | Notes |
|---|---|---|
| `column` | `children`, `style.alignment`, `style.gap` | Vertical stack. `alignment` is horizontal. |
| `row` | `children`, `style.alignment`, `style.gap` | Horizontal stack. `alignment` is vertical. |
| `stack` | `children`, `style.alignment` | Z-stack. `alignment` is horizontal placement. |
| `text` | `text?`, `binding?`, `defaultValue?` | One line by default. |
| `image` | `uri`, `fit?: "fit" \| "fill"` | Local file URI during preview. |
| `icon` | `name`, `size?`, `color?`, `fallback?`, `uri?` | SF Symbol on iOS; Android resolves `uri` → custom override → `icons` map → `fallback`. |
| `custom` | `component`, `props?`, `binding?` | Requires a registered manifest and `renderCustom` hook. |
| `button` | `label`, `action` | `action` is required. |
| `spacer` | none | Flexible on iOS; a fixed 6 dp gap on Android when unstyled. |
| `divider` | none | 1 unit line; emulated on Android. |
| `progress` | `value?`, `binding?`, `defaultValue?` | Value is clamped to `0..1`. |

Every node has `id`, optional `style`, optional `action`, optional
`accessibilityLabel`, and optional `visibleWhen`. `icon` and `custom` accept the
common `width` / `height` / `padding` / `background` / `radius` styles; icon
size and color use the node fields instead of text styles.

`id` must match `^[\w-]{1,128}$` and be unique across the root and all variant
roots. IDs are used for editor selection, tree updates and event targeting.

### Styles

```ts
interface WidgetStyle {
  width?: number | 'fill' | 'wrap';
  height?: number | 'fill' | 'wrap';
  padding?: number | {
    top?: number | `$spacing.${string}`;
    bottom?: number | `$spacing.${string}`;
    leading?: number | `$spacing.${string}`;
    trailing?: number | `$spacing.${string}`;
  };
  gap?: number | `$spacing.${string}`;
  alignment?: 'start' | 'center' | 'end';
  background?: string;
  radius?: number | `$radius.${string}`;
  fontSize?: number;
  fontWeight?: 'regular' | 'medium' | 'semibold' | 'bold';
  color?: string;
  maxLines?: number;
}
```

Validation is node-specific:

- `alignment` is only allowed on `column`, `row` and `stack`.
- `gap` is only allowed on `column` and `row`.
- `fontSize`, `fontWeight`, `maxLines`, `color` are only allowed on `text` and
  `button`; `progress` additionally accepts `color`.
- `width`, `height`, `padding`, `background`, `radius` are allowed everywhere.
- `maxLines` defaults to `1`. Overflow follows platform truncation.
- `radius` clips the node. Android emulates it with `cornerRadius`, which
  requires API 31 in Glance.
- `wrap` means natural content size. `fill` expands to the proposed axis.
- Sizes use points (iOS) or dp (Android), never physical pixels.
- Colors are `#RRGGBB` or `#RRGGBBAA`, or a color token reference.

Canonical layout semantics shared by both hosts:

- padding is between content and the node's outer edge;
- background covers padding;
- gap only separates adjacent children;
- containers default to a gap of `0`;
- font sizes are fixed point/sp values; the operating system applies its own
  text scaling. The library does not accept a manual font scale, so the preview
  and widget start from the same authored size.

### Design tokens

```json
{
  "colors": {
    "panel": { "light": "#EBF7FF", "dark": "#10334A" },
    "ink": "#10334A"
  },
  "spacing": { "card": 12, "row": 4 },
  "radius": { "card": 20 }
}
```

Reference tokens as strings:

```json
{
  "style": {
    "background": "$colors.panel",
    "padding": "$spacing.card",
    "radius": "$radius.card"
  }
}
```

Tokens are resolved per appearance (`light` / `dark`) during lowering. Unknown
tokens are validation errors, not silent fallbacks.

### Data binding and templates

```json
{ "id": "title", "type": "text", "text": "Hello {{pet.name}}" }
```

- Paths may be `pet.name` or `$.items[0].name`.
- At most 24 path segments; `__proto__`, `constructor` and `prototype` are
  rejected.
- Text nodes support `binding` plus `defaultValue`. Missing, `null` or object
  values use the default (`""` if omitted).
- Progress nodes support `binding` plus `defaultValue`.
- Templates use `{{path}}`. Missing values render the fallback text.
- No `eval`, function calls, operators or arbitrary expressions.

### Conditional visibility

```json
{ "id": "bar", "type": "progress", "value": 0.6, "visibleWhen": "show" }
```

The node renders only when the path resolves to boolean `true`.

### Variants

```json
{
  "variants": [
    {
      "when": { "family": "expanded" },
      "root": { "id": "wide", "type": "text", "text": "{{title}}" }
    }
  ]
}
```

`when` may contain `platform`, `family`, `appearance`, `renderingMode`,
`locale` and `layoutDirection`. The first matching variant in declaration order
wins; otherwise the document `root` is used. Match `family` against the host
family when known. Node budgets and ID uniqueness apply across all variants.

In 0.1.0 the generated desktop entry receives `platform`, `family`,
`appearance` and `renderingMode`, but not the host locale or layout direction.
`locale` / `layoutDirection` variants therefore resolve only in the app preview.
Publish a localized document (or localized data) per locale instead of relying
on those two variant keys on the home screen.

### Actions

```ts
type WidgetAction =
  | { type: 'dispatch'; name: string; payload?: JsonObject }
  | { type: 'navigate'; url: string }
  | { type: 'refresh' };

type ActionDefinition =
  | { operation: 'set'; path: string; value: JsonValue }
  | { operation: 'toggle'; path: string }
  | { operation: 'increment' | 'decrement'; path: string; value?: number };
```

`payload` is carried through to the app's `onAction` callback for business
logic. The built-in reducer ignores it; the desktop reducer has no access to
application code. Use `document.actions` for state changes that must work while
the app is closed.

- `dispatch` must name an action declared in `document.actions`. Operations are
  pure and deterministic. `increment` / `decrement` start from `0` when the
  current value is not a number. The reducer never mutates input data.
- Actions cannot nest: a node with an `action` may not contain descendants that
  also declare actions.
- `navigate` URLs must be absolute, must use a non-dangerous scheme (not
  `javascript:`, `data:`, `file:` or `intent:`) and must appear in
  `allowedUrls` at validation time. iOS desktop widgets turn navigation into a
  SwiftUI `Link`; Android desktop widgets reject navigation in strict mode.
- `refresh` asks the host to re-render with current data. Business callbacks run
  only in the app, never in the desktop widget.

In the app, `WidgetView` dispatches and optionally calls `onAction(action,
nextData)`. On the home screen, the generated entry applies the same reducer and
returns updated props to Expo Widgets.

### Limits and validation

| Limit | Value |
|---|---|
| Serialized document | 64 KiB |
| Nodes per document (including variants) | 100 |
| Nesting depth | 10 |
| Binding path segments | 24 |
| Expanded template text | 64 KiB |
| Editor history | 100 documents |

Validation budgets are library policy, not operating-system limits.

```ts
import {
  validateDocument,
  importDocument,
  exportDocument,
} from 'expo-widget-ui/json';

validateDocument(value, { allowedUrls: ['app://open'] });
const document = importDocument(json, { allowedUrls: ['app://open'] });
const json = exportDocument(document, { allowedUrls: ['app://open'] });
```

`validateDocument` asserts; it throws on the first invalid field. Use
`importDocument` for untrusted JSON.

### Environment

```ts
interface RenderEnvironment {
  host: 'preview' | 'widget';
  platform: 'ios' | 'android' | 'harmony';
  size?: { width: number; height: number };
  family?: 'compact' | 'regular' | 'expanded';
  appearance: 'light' | 'dark';
  renderingMode?: 'fullColor' | 'accented' | 'vibrant';
  locale?: string;
  layoutDirection?: 'ltr' | 'rtl';
  osVersion?: number;
  sdkVersion?: number;
}
```

The desktop host supplies the real environment. If iOS does not report a size,
the publisher's `family` is used. For Android, `familyForSize()` derives the
family from measured dp when available. Do not invent device sizes for a
desktop widget; use variants or a configured family instead.

---

### Icons and custom components

#### Icon

```json
{
  "id": "icon",
  "type": "icon",
  "name": "heart.fill",
  "size": 16,
  "color": "#FF0000",
  "fallback": "♥"
}
```

Resolution:

- iOS: `name` goes to SwiftUI `Image(systemName:)`. If `uri` is present it wins
  and renders a local image. `fallback` is ignored.
- Android widget: `uri` image → a registered `icon` custom override →
  `icons[name]` from extensions → `fallback` glyph → strict diagnostic / empty.
- The Android preview uses the same chain because it shares the renderer.
- `icons` is supplied by the application. The library does not ship a
  business-specific emoji table.

Use `fallback` when the same document should still show something on Android,
or provide `icons` in the extension. `uri` is the most faithful cross-platform
option.

#### Custom nodes

```json
{
  "id": "weather",
  "type": "custom",
  "component": "weather",
  "props": { "unit": "C" },
  "binding": "weather",
  "style": { "padding": 8 }
}
```

- `props` is a JSON object.
- `binding` must resolve to a data object; it is shallow-merged over `props`.
  Missing or non-object values are ignored.
- The library applies the node's common style to the returned template root and
  wraps `action` in the same plain Button used by built-in nodes.
- Component names must be registered in `manifest`. Unknown or unsupported
  components are rejected in strict mode.
- Renderers return `CustomSceneTemplate` scene primitives, not React elements.

#### Extensions

```ts
interface WidgetExtensions {
  manifest?: Record<string, {
    label?: string;
    platforms?: WidgetPlatform[];
    support?: Partial<Record<WidgetPlatform, SupportLevel>>;
    defaultProps?: JsonObject;
  }>;
  icons?: Record<string, string>;
  render?: (
    name: string,
    context: CustomComponentContext,
  ) => CustomSceneTemplate | null;
}

interface CustomComponentContext {
  name: string;
  props: JsonObject;
  data: JsonObject;
  environment: RenderEnvironment;
}
```

`render` is called for `custom` nodes and for `icon` nodes with the reserved name
`'icon'`. Return `null` to fall back to the built-in renderer. The context has no
`dispatch`: put actions on the returned template nodes; they use the same
document actions and reducer.

A manifest entry with no `support` defaults to `native` for that platform;
`platforms` removes the component from other targets. `support` values are the
same `native` / `emulated` / `unsupported` / `unverified` levels used by the
capability matrix.

To override a platform icon, declare an `icon` manifest entry and handle
`name === 'icon'` in `renderCustom`. Without an override, Android needs `uri`,
an `icons` entry or `fallback`.

Example extension module (`widget-extensions.tsx`):

```tsx
import { createTemplate, Scene } from 'expo-widget-ui/jsx';
import type { CustomComponentContext } from 'expo-widget-ui/core';
import type { CustomSceneTemplate } from 'expo-widget-ui/scene';

export const icons = { 'cloud.sun.fill': '⛅' };

export function renderCustom(
  name: string,
  { props }: CustomComponentContext,
): CustomSceneTemplate | null {
  if (name !== 'weather') return null;
  // Destructure inside the renderer so `Text` / `frame` etc. do not shadow
  // native renderer imports in generated entries.
  const { Row, Text, Icon, padding } = Scene;
  return createTemplate(
    <Row spacing={4} modifiers={[padding({ horizontal: 2 })]}>
      <Icon name="cloud.sun.fill" size={14} color="#FFFFFF" fallback="⛅" />
      <Text>{`${props.temp ?? 0}°${props.unit ?? 'C'}`}</Text>
    </Row>,
  );
}
```

`createTemplate` converts JSX into `CustomSceneTemplate`. The `Scene` namespace
contains scene elements and style helpers. Use `Scene.Text` or destructure inside
the renderer; do not destructure at module top level, because generated entries
already import native `Text`, `Image`, `Button`, `frame`, etc.

Preview:

```tsx
<WidgetView
  document={document}
  extensions={{ manifest, icons, render: renderCustom }}
/>
```

Publish:

```ts
registerWidget('WeatherWidget', widget, {
  platform: 'android',
  extensions: { manifest, icons },
});
```

Without `render`, the publisher uses the manifest and icon map to preflight and
rejects unknown components or unresolvable Android icons. Passing `render` in
registration options additionally lowers custom templates during publish
preflight.

#### Desktop codegen

```sh
npx expo-widget-ui WeatherWidget ios widgets/WeatherWidget.ios.tsx \
  --document --extensions widget-extensions.ts
npx expo-widget-ui WeatherWidget android widgets/WeatherWidget.android.tsx \
  --document --extensions widget-extensions.ts
```

- Extension modules may use `import type` from `expo-widget-ui/core` /
  `expo-widget-ui/scene`, plus a runtime import of exactly
  `{ createTemplate, Scene }` from `expo-widget-ui/jsx`. Aliases and other
  runtime imports are rejected.
- The module must export `renderCustom`; all top-level helper functions,
  constants and type declarations are inlined.
- `icons` can be an exported object in the module or a separate JSON file via
  `--icons icons.json`.
- If the module exports `icons`, `--icons` is ignored; use one source of truth.
- `manifest` is consumed by the app, preview and publisher; the CLI does not
  need it. Import it from the extension module when registering/previewing.
- The generator inlines a React-free `createTemplate` / `Scene` runtime, so the
  generated entry does not import `expo-widget-ui/jsx` at runtime.
- Runtime imports from `@expo/ui`, React Native or app modules are rejected
  because generated entries run in the isolated widget runtime.
- The generic CLI inlines scene hooks only. For arbitrary SwiftUI / Compose
  native components, use `generateEntry({ custom })` and write a platform entry
  (the PawDays pattern).

#### Security

- Custom component names match `^[A-Za-z][A-Za-z0-9_.-]{0,127}$`.
- Only names in `manifest` are accepted in strict mode.
- `props` are JSON and count toward the document budget.
- Extension code is trusted build-time source, never document input.
- Unknown custom nodes render an empty placeholder; diagnostics block strict
  publishing.

#### Editor

`WidgetEditor` reads `extensions.manifest` and offers custom components using
their `label` and `defaultProps`. Custom props are edited via advanced node JSON.
`icon` is a built-in addition and its name is editable in the basic inspector.

## JSON preview API

### `WidgetView`

```tsx
import { WidgetView } from 'expo-widget-ui/json';

<WidgetView
  document={document}
  data={{ count: 3 }}
  size={{ width: 160, height: 160 }}
  appearance="light"
  environment={{ family: 'compact', locale: 'en-US', layoutDirection: 'ltr' }}
  mode="interactive"
  compatibility="strict"
  allowedUrls={['app://open']}
  onAction={(action, nextData) => save(nextData)}
  onError={(error) => log(error)}
/>
```

| Prop | Type | Description |
|---|---|---|
| `document` | `WidgetDocument` | Required. Validated on every render. |
| `data` | `JsonObject` | Controlled data. When omitted, the view simulates actions internally from `initialData`. |
| `extensions` | `WidgetExtensions` | Component manifest, `renderCustom` hook and Android icon map. |
| `size` | `{ width, height }` | Preview canvas in points/dp. Also infers `family` when not set. |
| `appearance` | `'light' \| 'dark'` | Overrides the environment / system scheme. |
| `environment` | partial environment | Family, rendering mode, locale, layout direction, OS/SDK version. |
| `adapter` | `RendererAdapter` | Custom host. Defaults to Expo UI. |
| `mode` | `'native' \| 'interactive' \| 'edit' \| 'readonly' \| 'compatibility'` | Default `native`. `readonly`, `edit` and `compatibility` suppress actions. `interactive` currently behaves like `native`. |
| `compatibility` | `'strict' \| 'fallback' \| 'diagnostic'` | Default `strict`. |
| `fallback` | `WidgetDocument` | Required when `compatibility="fallback"` and the primary document has issues. |
| `allowedUrls` | `string[]` | Navigation allowlist. |
| `allowedImageOrigins` | `string[]` | HTTPS image origins allowed by validation. |
| `selectedNodeId` / `onSelectNode` | `string` / callback | Edit-mode selection helper. |
| `onAction` | `(action, nextData) => void` | Called with the reducer output. |
| `onError` | `(error) => void` | Validation, capability and rendering errors. |

Behavior:

- With `data` omitted, the preview keeps simulated data and starts from
  `document.initialData`. Pass a new `data` object to switch to controlled mode.
- `document`, `data`, `size` and `appearance` are all live. Re-render with a new
  object to update the preview without rebuilding native code.
- Default capability checks use the **widget host**, not the app host, so the
  preview cannot rely on features the desktop cannot render.
- In `strict` mode, unsupported or unverified features throw and render the
  message (plus call `onError`). `diagnostic` shows warnings while still
  rendering. `fallback` swaps in the fallback document when the primary has
  issues.
- Images must already be local `file:` URIs. Publish-time caching produces those
  URIs for the desktop snapshot; create a preview-sized local copy for the app.
- The native renderer is always the current device (`ios` or `android`).
  `environment.platform` only changes variant selection and capability checks,
  which is useful for diagnostics. Supply a custom `adapter` if you need a
  different native host.
- Rendering is wrapped in an error boundary; thrown host errors become an alert.
  Lower-level scene mapping failures return an empty scene (the iOS renderer
  logs a warning) rather than throwing.

### `SceneView`

`SceneView` is shared by both routes and is imported from `expo-widget-ui`.
It is the low-level host used by `WidgetView`. It renders a
`WidgetSpec` (the already-lowered scene) and is also the preview for JSX scenes.

```tsx
import { SceneView } from 'expo-widget-ui';

<SceneView
  scene={spec}
  size={{ width: 338, height: 158 }}
  now={new Date()}
  locale="en-US"
  appearance="light"
  layoutDirection="ltr"
  onAction={(action, currentSpec) => nextSpec(action, currentSpec)}
/>
```

- On iOS it uses `Host` from `@expo/ui` with SwiftUI. On Android it uses
  Jetpack Compose. On web it renders a DOM/CSS preview mapped to the iOS
  SwiftUI semantics. Widgets themselves remain iOS/Android only.
- `now` drives `Clock` nodes; `Timer` / `RelativeDate` update natively after the
  first render. On web, `Timer` and `RelativeDate` update with small React
  intervals; re-render once a minute if you use `Clock`.
- `onAction` receives the scene that produced the action, so trusted templates
  can return a new scene.

### Web preview

`SceneView`, `WidgetView`, and `WidgetEditor` work in Expo web for fast
development previews. The web renderer maps the scene to DOM/CSS using the iOS
renderer's layout and modifier semantics, including flex stacks, grid overlays,
frames, relative frames, padding, backgrounds/gradients, clipping, typography,
`lineLimit`, opacity, transforms, shadows, borders, progress, shapes, and button
actions.

Web preview limitations:

- Web does not host or publish widgets; `registerWidget` / `publishScene` /
  `publishWidget` remain iOS/Android only.
- Variant and capability checks default to the iOS platform on web.
- SF Symbols cannot be loaded without native APIs: `Icon` uses `uri`, then
  `fallback`, then a small built-in glyph map for common symbols; unknown names
  render empty.
- Browser security may block `file:` image URIs; use browser-loadable URLs or a
  custom preview adapter/assets when previewing images on web.
- Font metrics, shadow blur, gradient foreground fills, `minimumScaleFactor`,
  and animation modifiers (`symbolEffect`, `contentTransition`) are approximate
  or ignored in the browser.

---

## JSON editor API

```tsx
import { WidgetEditor } from 'expo-widget-ui/json';

<WidgetEditor
  document={document}
  onChange={setDocument}
  extensions={{ manifest, render: renderCustom, icons }}
  selectedNodeId={selected}
  onSelectNode={setSelected}
  size={{ width: 170, height: 170 }}
/>
```

`WidgetEditor` accepts every `WidgetView` prop plus `onChange(document)`. It
validates the document, shows an alert for invalid input, and maintains draft
history. Features:

- live preview in edit mode with diagnostic compatibility output;
- component tree selection;
- add text, icon, column, row, stack, spacer, divider, button, progress and image;
- add manifest-declared custom components with their default props;
- switch between the base root and declared variants; selecting a variant maps
  its `when` platform/family/appearance/renderingMode/locale/layoutDirection
  into the preview environment;
- edit an icon name in the basic inspector; edit custom props via node JSON;
- move up/down, remove, replace a node;
- basic inspector (text/URI, background, radius) and raw node JSON;
- undo/redo (100 documents);
- import/export the document JSON.

When a document has variants, the `root` / `v1` / `v2` buttons choose exactly
which root is previewed and edited; variant `when` values are applied to the
preview environment. The editor does not auto-select a variant from the preview
size.

The editor only edits `WidgetDocument`. It never mutates native views and does
not publish. Call `publishWidget()` only after the user confirms.

Pure helpers are exported for custom editor UIs:

```ts
import {
  editorState,
  edit,
  changeNode,
  flattenNode,
} from 'expo-widget-ui/json';

let state = editorState(document);
state = edit(state, changeNode(document, 'title', 'down'));
state = edit(state, 'undo');
```

---

## Desktop integration

### Scene entry codegen (recommended)

```sh
npx expo-widget-ui <Kind> ios|android <output.tsx> [--check]
```

The default generator mode produces a scene entry:

- inlines only `renderScene()` for the target platform;
- reads a `{ scene, data }` snapshot;
- renders the already-built `WidgetScene` directly;
- does not include `lowerDocument`, document schema validation or token/binding
  resolution;
- never splices document strings into source code.

Generated files are build artifacts. Regenerate them; do not edit them.

Scene entries are render-focused. Button taps are delivered to `SceneView` in the
app, but the static widget entry has no reducer. Use the JSON/custom route when
the home-screen widget must mutate data while the app is closed.

### JSON document codegen (optional)

```sh
npx expo-widget-ui <Kind> ios|android <output.tsx> --document [--check]
```

The document generator:

- requires the kind to match `^[A-Za-z][A-Za-z0-9_]*$`;
- inlines `renderScene()` from `packages/renderer-expo/<platform>/render.tsx`;
- inlines the pure core functions `lowerDocument`, `selectRoot`,
  `familyForSize`, token/binding helpers and `reduceAction`;
- emits a `'widget'`-directive function that reads only `props` and the host
  environment;
- imports Expo UI components and `createWidget` from `expo-widgets`;
- never splices document strings into source code.

Generated files are build artifacts. Regenerate them; do not edit them.

The generic entry expects one prop:

```ts
type Props = { snapshot: string };
```

`publishWidget()` serializes `{ revision, document, data, family, publishedAt }`
and calls `host.updateSnapshot({ snapshot })`. A missing snapshot renders the
kind name; malformed JSON or an invalid document renders an error message
instead of crashing the extension.

For trusted local templates, `generateEntry({ kind, platform, custom })` accepts
`custom.functions`, `custom.body` and `custom.types`. This is how an app can keep
custom props, pet state or photo cycling. It is not available to external JSON.

### Registration

```ts
import { registerWidget } from 'expo-widget-ui';

const unregister = registerWidget('CounterWidget', widget, {
  platform: 'ios',          // or 'android'
  sdkVersion: 58,           // optional; default 58
  osVersion: 18,            // optional; affects capability checks
  allowedUrls: ['app://open'],
  allowedImageOrigins: ['https://cdn.example.com'],
  cacheImage: async (uri) => downloadAndCache(uri), // optional
  extensions: { manifest, icons }, // required for custom nodes / Android icon names
});
```

`widget` is the default export of a generated entry. Registration only connects
a kind already installed by the config plugin. The returned function unregisters
the channel in this JS context.

Registration needs the extension `manifest` and `icons` for preflight; passing
`render` is optional and lets publish preflight lower custom templates too.
`renderCustom` may run multiple times during preflight, so it must be pure. The
preview uses `renderCustom`, and codegen inlines it into widget entries.

### Scene publishing (recommended)

```ts
const snapshot = await publishScene('CounterWidget', {
  scene,
  data: { count: 3 },
  family: 'compact',
});
```

`publishScene()`:

1. checks the scene is plain, serializable data within the node/depth budget;
2. queues work per kind;
3. caches local image URIs (or uses `cacheImage`);
4. calls `host.updateSnapshot({ snapshot })` with `{ scene, data, family }`;
5. records the snapshot and increments `revision`.

It does not validate a document, resolve bindings or choose variants. Build the
scene for the intended size/family in the app. `getPublishedSceneSnapshot(kind)`
returns the last successful scene snapshot from this registration period.

### JSON document publishing (optional)

```ts
import { publishWidget } from 'expo-widget-ui/json';

const snapshot = await publishWidget('CounterWidget', {
  document,
  data: { count: 3 },
  family: 'compact',
  mode: 'strict',        // or 'fallback'
  fallback: fallbackDocument,
});
```

`publishWidget()`:

1. deeply validates the document and data;
2. merges `initialData` with `data`;
3. preflights every family (`compact`, `regular`, `expanded` and the requested
   family), both appearances and the supported rendering modes, including every
   reachable variant;
4. applies the fallback document when `mode: 'fallback'` and diagnostics remain;
5. queues work per kind so concurrent publishes cannot interleave;
6. prepares images;
7. re-validates the detached snapshot;
8. calls `host.updateSnapshot({ snapshot })`;
9. records the successful snapshot and increments `revision`.

A failure leaves the previous successful snapshot untouched. Native calls
returning success mean the host accepted the request; the system decides when to
redraw.

`getPublishedSnapshot(kind)` returns the last successful JSON document snapshot
**from this registration period only**. The native host persists the real snapshot; the app
copy is not durable.

### Images

- `SceneView` / `WidgetView` previews require `file:` URIs.
- By default, `publishScene` and `publishWidget` cache local PNG / JPEG / WebP files by SHA-256 into
  `widgetsDirectory/expo-widget-ui/` and leaves snapshots pointing at the cached
  file. Existing files are never overwritten by a different digest.
- Remote HTTPS images require both `allowedImageOrigins` at registration and a
  `cacheImage(uri)` implementation that downloads, validates and returns a local
  `file:` URI.
- PNG, JPEG and WebP are accepted; other extensions are rejected.

### Timelines

```ts
await publishTimeline(host, 'ios', entries);
```

`entries` must be non-empty, have finite dates and be strictly increasing. iOS
receives `updateTimeline(entries)`. Android receives only
`updateSnapshot(entries[0].props)` because Glance has no equivalent timeline
primitive here. This API is intended for trusted local templates, not arbitrary
remote documents.

### Android specifics

- The `expo-widget-ui` config plugin makes changes to generated `initialLayout`
  files invalidate the Expo Widgets Gradle task. Re-run prebuild after changing
  the plugin list or native widget config.
- `getAndroidWidgetSizes(kind)` returns the first measured size per family when
  the companion `expo-widgets` patch is applied. It returns `{}` otherwise.
- `familyForSize(size)` thresholds: width `< 240 dp` is `compact`; height
  `>= 240 dp` and at least `70%` of width is `expanded`; everything else is
  `regular`.
- Glance allows at most ten direct children per container, counting injected gap
  spacers (`2n - 1`).
- `Spacer` is emulated. An unstyled spacer becomes a fixed 6 dp gap, not
  flexible space; use `gap` or explicit frame styles for exact spacing. `Box`
  emulates `Divider`, and font weight is reduced to normal / bold.
- Rounded corners require API 31. Pass `osVersion` to `registerWidget()`; when
  omitted, Android radius is treated as unsupported. Navigation is rejected on
  Android widgets.
- Accessibility labels on non-image nodes are unsupported on Android widgets.
- Pass `sdkVersion` only if you intentionally test another SDK; values other
  than 58 make every capability `unverified` and strict publishing fails.

### iOS specifics

- Interactive buttons and dispatch actions require iOS 17+. Pass `osVersion` to
  `registerWidget()`; when omitted, iOS 17 is assumed.
- Navigation becomes a `SwiftUI Link`; business callbacks stay in the app.
- The generated entry paints `scene.background` through
  `containerBackground(..., 'widget')`.
- Use `contentMarginsDisabled: true` for edge-to-edge parity with the preview.
- Tinted (`accented`) and vibrant rendering are applied by the system. The
  preview selects the matching variant but cannot simulate the system tint.

---

## Capability matrix

Capability diagnostics belong to the optional JSON route. The TSX scene route
is trusted local code and does not run document preflight checks.

`capabilities(environment)` returns:

```ts
interface CapabilityMatrix {
  environment: RenderEnvironment;
  components: Record<WidgetNode['type'], SupportLevel>;
  properties: Record<string, SupportLevel>;
}
```

`SupportLevel`: `native`, `emulated`, `unsupported`, `unverified`.

With SDK 58:

| Feature | iOS widget | Android widget |
|---|---|---|
| `row`, `column`, `stack`, `text`, `image`, `progress` | native | native |
| `icon` | native (SF Symbol / `uri`) | native with `uri`; emulated with an icon map or `fallback`; unresolved is diagnosed |
| `custom` | manifest-defined | manifest-defined |
| `spacer` | native | emulated (fixed 6 dp when unstyled) |
| `button`, `dispatch`, `refresh` | native on iOS 17+ | native |
| `divider` | native | emulated (`Box`) |
| `gap` | native | emulated (`Spacer`) |
| `fontWeight` | native | emulated (normal / bold) |
| `radius` | native | unsupported below API 31 |
| `navigate` | native (`Link`) | unsupported |
| `accessibilityLabel` | native | unsupported except images |
| Any SDK other than 58, or HarmonyOS | unverified | unverified |

`diagnose(document, matrix, options)` returns human-readable issues for the
selected root. Pass `{ manifest, icons }` so custom components and Android icon
resolution can be checked. It checks hidden `visibleWhen` nodes too, because
actions can reveal them; `publishWidget()` checks all reachable variants and
families, not just the currently visible one, and also checks the lowered tree
for Glance child limits.

Compatibility modes:

- `strict` (default): block rendering / publishing.
- `fallback`: use the explicitly provided fallback document.
- `diagnostic`: render warnings in the preview / editor.

Never silently drop a property that affects layout or interaction.

---

## JSX scene API

`expo-widget-ui/jsx` is the TSX authoring layer. `createScene` builds a
`WidgetScene` for the default route.

```tsx
import { Scene, createScene } from 'expo-widget-ui';

const scene = createScene(
  <Scene.Column
    alignment="center"
    spacing={6}
    modifiers={[Scene.padding({ all: 12 })]}>
    <Scene.Text
      modifiers={[
        Scene.font({ size: 18, weight: 'bold' }),
        Scene.foregroundStyle('#0B2A3A'),
      ]}>
      Hello
    </Scene.Text>
    <Scene.Image
      uiImage={photoUri}
      modifiers={[Scene.frame({ maxWidth: 'fill', maxHeight: 'fill' }), Scene.resizable()]}
    />
  </Scene.Column>,
  { background: '#E3F5FE' },
);
```

`createTemplate(body)` returns a `CustomSceneTemplate` for custom component
renderers. The generator inlines the React-free template runtime into widget
entries, so custom components can use JSX without runtime package imports.

Elements: `Row`, `Column`, `Box`, `Text` (`live` renders a `Clock`), `Image`
(`uiImage`; `systemName` plus optional `fallback` renders an `Icon`), `Icon`
(`name`, `size`, `color`, optional `fallback` / `uri`), `Circle`, `Rectangle`,
`Spacer`, `Progress`, `Divider`, `Timer`, `RelativeDate`, `Button`,
`Pressable`, `sceneButton<A>()`. Fragments, raw strings or numbers and pure
function components (no hooks) are supported.

Style helpers exported by `expo-widget-ui/jsx` (the resulting scene tuple is in
parentheses):

```text
aspectRatio (fit), background, clipShape (clip), clipped (crop),
containerRelativeFrame (relativeFrame), font, foregroundStyle (fill), frame,
lineLimit (lines), minimumScaleFactor (minScale), monospacedDigit (tabular),
multilineTextAlignment (textAlign), offset, opacity, padding, resizable,
rotationEffect, shadow, strokeBorder (border), symbolEffect,
contentTransition, buttonStyle
```

`shapes.capsule()`, `shapes.circle()`, `shapes.rectangle()` and
`shapes.roundedRectangle({ cornerRadius })` are available for `background` /
`clipShape`.

Only a subset is meaningful on Android Glance: `frame` (exact sizes and fill;
numeric max dimensions are approximated as fixed sizes because Glance has no
max constraint), `relativeFrame`, `padding`, `background`, `clip`, `fill`,
`font`, `lines`, `textAlign`, `fit` and `opacity` (approximated by multiplying
into explicit colors and image alpha; zero opacity hides any node). Explicit
`frame.alignment` on containers is emulated with an extra `Box` wrapper. Other
modifiers are ignored by the Android renderer; the iOS renderer supports the
full list.

`WidgetSpec` allows more than the JSON protocol: icons, shapes, live clocks,
timers, relative dates and extra modifiers. Preview them with `SceneView`.
Because the desktop entry inlines the same renderer, iOS behavior is identical
to the preview. Android supports the Glance subset above; live `Clock` works
from the supplied `now`, but `Timer` and `RelativeDate` are native only on iOS.
Android renders their static fallback or raw date text, so publish updated scenes
for anything that needs to tick.

---

## Fidelity guarantees and limits

### Guaranteed by construction

- Identical component mapping: the generated entry uses the exact `renderScene`
  source used by the preview.
- Scene route: `createScene` output is serialized and rendered unchanged by both
  the preview and the widget entry.
- JSON route: tokens, bindings, visibility, variants and actions use the same pure
  lowering functions, and preview/widget share the reducer.
- Identical image fill handling: aspect-filled images are laid out as
  backgrounds so they cannot stretch ancestor stacks.
- Identical text defaults: one line unless `maxLines` is set.
- JSON route: when a size is known, preview infers `family` from `size` and
  generated entries use the same `familyForSize` function. Scene route: the app
  builds the scene for the intended family.
- Identical Android canvas math for trusted JSX `relativeFrame`: both the
  preview and the generated Android entry pass measured dp as the canvas.
  On iOS the preview uses the supplied `size` as the relative-frame canvas while
  the widget uses SwiftUI `containerRelativeFrame`; exact parity assumes the
  preview size is the real widget size.

### Requires correct integration

1. **Pass the real size.** Use the actual home-screen point/dp size for the
   current device and family. Do not preview at an arbitrary scale and expect
   pixel parity.
2. **Disable iOS content margins.** Set `contentMarginsDisabled: true` for the
   widget in `app.json`. Otherwise the real widget is inset.
3. **Apply the Android size patch** if you need measured families and relative
   frames. Without it, Android uses the `family` passed to `publishScene()` /
   `publishWidget()` and fill-based fallbacks.
4. **Use local file images.** Both preview and widget read local files. Remote
   images must be cached before either host renders them.
5. **Publish the same scene/document and data** that you preview. JSON snapshots
   contain merged `initialData`; scene snapshots contain the built scene.
6. **Match appearance and size.** JSON uses appearance variants; the scene route
   should build the scene for the intended light/dark and family before
   publishing.
7. **Keep font sizes fixed.** The platform applies its own text scaling; do not
   pre-scale text in the app or in your data.

### Known system differences

- iOS tinted (`accented`) and lock-screen vibrant modes are applied by the
  system; the preview cannot reproduce the tint exactly.
- The launcher / WidgetKit clips widget corners and may add its own background.
  The preview's outer container should clip to the same radius.
- Android RemoteViews text metrics, progress bars and button ripples can differ
  slightly from Compose previews.
- SwiftUI vs Compose text truncation and font rasterization are not pixel
  identical across operating systems.
- Dynamic Type / system font scaling can change real widget metrics.
- The Android widget's `widgetSize` is launcher-specific and may change after
  resize; add it as a build-time dependency only through the companion patch.

Pixel-perfect parity across iOS and Android is a non-goal. Parity between the
in-app preview and the same platform's desktop widget is the goal. The web
renderer targets iOS SwiftUI semantics as closely as browser CSS allows, for
development preview only.

### Not implemented in 0.1.0

These are known gaps, not silent behavior:

- No web widget entries or web publishing. Web supports app-side preview only;
  SF Symbols rely on `uri`/`fallback`/built-in glyphs and `file:` images may need
  browser-accessible URLs.
- Scene route has no variants, binding language, editor or capability preflight;
  build the scene for the target family/appearance and republish it.
- Scene widget entries render statically; stateful desktop taps require the
  JSON/custom reducer path.
- No HarmonyOS renderer. Capabilities mark it `unverified` and `registerWidget`
  rejects it.
- No iOS accessory / lock-screen families or `systemExtraLarge` layout
  semantics. Generated entries fall back to the snapshot family for unknown
  families.
- No Babel or Metro plugin. Widget entries must be produced by the CLI or by
  calling `generateEntry`.
- Native custom components are not supported by the generic CLI; use
  `generateEntry({ custom })` for platform-specific SwiftUI/Compose overrides.
- `renderCustom` returns scene primitives only. Fully native app previews need a
  custom `RendererAdapter`; native desktop overrides use the custom generator.
- Custom scene templates are trusted code and are not schema-validated.
- Custom components use the protocol `WidgetAction` model; app-specific actions
  still belong to the trusted custom-generator / JSX scene path.
- iOS does not verify SF Symbol names at runtime; an invalid `icon.name` renders
  empty. Android resolution failures are reported by diagnostics.
- `dispatch.payload` is not interpreted by the built-in reducer; it is only
  delivered to the app callback.
- Live `Timer` and `RelativeDate` primitives are iOS-only. Android renders the
  static fallback or raw date text; `Clock` refreshes only when the host re-renders.
- `locale` / `layoutDirection` variants are preview-only; desktop entries do not
  receive those host values. Publish localized documents instead.
- Generic documents cannot set a whole-widget tap URL. Only `navigate` actions
  become links on iOS.
- Remote images are not downloaded automatically; supply `cacheImage`.
- Images returned by custom template renderers are not cached by `publishWidget`; store them in the shared widget directory or cache them in the app before returning the template.
- Android still cannot fully emulate shadows, borders, rotation or gradients
  beyond the solid fallback; opacity is approximated per explicit color/image,
  and an unstyled `Spacer` is a fixed gap.
- The editor can switch and edit existing variant roots but does not create,
  remove or duplicate variants; use JSON import/export for variant CRUD.
- Capability data is coarse and SDK-58-specific. Other SDKs become `unverified`.
- Accessibility roles, dynamic type previews and visual selection overlays are
  not implemented.
- Timelines are a trusted-API feature (`publishTimeline`), not part of the JSON
  protocol.
- There is no JS snapshot store in the app; the native host owns persistence.

---

## Testing

### Visual preview app

`examples/expo-playground` is a standalone Expo app that renders the same
320×160 scene gallery with the platform renderer:

```sh
cd examples/expo-playground
npm install
npm run web     # DOM/CSS web preview
npm run ios     # native SwiftUI preview
```

The gallery covers layout and line limits, fonts, gradients, clipping, image
loading, ZStack overlays, progress and dark appearance. Use it to compare Web
and iOS behavior on the same scenes.

Inside this package:

```sh
npm run typecheck
npm test
npm run build
npm run verify:runtime   # isolated Expo Widgets runtime, iOS + Android
npm run check            # typecheck + tests + build + runtime verification + pack dry run
```

`verify:runtime` is self-contained and does not need a parent Expo app. It:

1. checks that the checked-in example entries are current for the scene,
   document, and JSX-extension routes;
2. builds `ExpoWidgets.bundle` and the layout registry for iOS and Android with
   the package-local `expo-widgets` install;
3. evaluates each generated layout in a cold VM context and asserts native
   nodes, text, theme backgrounds, document actions, cold snapshot restoration,
   JSX custom templates, and icon fallbacks.

Use `npm run verify:runtime -- --platform ios` (or `android`) for one platform,
and `--keep` to retain `.widget-runtime/` for debugging.

Coverage includes:

- TSX scene creation, scene publishing, image caching and scene-entry codegen;
- isolated-runtime rendering of scene, document, and JSX extension entries on
  iOS and Android;
- JSON validation, limits, unsafe paths, token resolution and action reduction;
- preview updates, controlled and simulated data, readonly behavior;
- web preview layout, typography, images, icons, gradients, clipping and actions;
- variant selection from preview size;
- preview/widget lowering parity;
- fixed font sizing;
- custom node binding, template expansion, manifest and icon resolution;
- extension-module loading, generated entry inlining and isolated-runtime JSX
  template rendering;
- generated entry inlining and iOS/Android canvas rules;
- publisher queuing, detach semantics, image preparation, fallback snapshots,
  revision order, timeline ordering and Glance limits.

Device acceptance checklist:

- iOS small / medium / large, light / dark, long text, large accessibility
  font; compare app preview and home screen.
- Android compact / regular / expanded after launcher resize; API 31 corner
  radius; reboot and restore; app force-closed button taps.
- Repeat actions while the app is closed and reopen: state must match the
  reducer.
- Verify images survive a widget refresh and removed widget sizes are cleaned
  up when the patch is applied.

Generated widget entries remain build artifacts. Regenerate them with the CLI
or `writeSceneEntry` / `writeEntry`; `--check` detects stale files in CI. Apps
that embed this package can keep their own generation scripts, but the package
runtime verification above does not depend on them.

---

## Publishing to npm

The package ships both sources and compiled output:

- `index.ts`, `packages/**/*.ts(x)` — used by Metro (via the `react-native`
  condition / field) and by the code generator to inline source functions.
- `dist/**/*.js` + `dist/**/*.d.ts` — CommonJS output with declarations for Node
  tools, non-Metro bundlers and TypeScript consumers.
- `packages/compiler/*.mjs` — the CLI and generator, unchanged.
- `app.plugin.js` — the Expo config plugin.
- `fixtures/counter.json`, `patches/…`, `README.md`, `CHANGELOG.md`, `LICENSE`.

### Scripts

| Script | Purpose |
|---|---|
| `npm run build` | Clean and emit `dist` (CommonJS + `.d.ts` + maps). |
| `npm run typecheck` | Typecheck sources and tests without emitting. |
| `npm test` | Jest with `jest-expo`. |
| `npm run verify:runtime` | Build and render scene, document, and JSX-extension entries in the isolated Expo Widgets runtime for iOS and Android. |
| `npm run check` | typecheck, tests, build, runtime verification, `npm pack --dry-run`. |
| `npm run prepack` | Builds automatically before packing/publishing. |
| `npm run prepublishOnly` | Runs typecheck and tests before publish. |
| `npm run release` | `check` followed by `npm publish`. |
| `npm pack --dry-run` | Inspect the exact tarball contents. |

### Module resolution

```json
{
  "exports": {
    ".": {
      "react-native": "./index.ts",
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  }
}
```

- Metro (Expo) uses the `react-native` condition and compiles the TypeScript
  source directly. This keeps the preview and widget bundles aligned with the
  source used by codegen.
- Node and non-Metro tools use the compiled CommonJS `default`. The legacy
  `module` field also points at `dist` for bundlers that prefer it.
- TypeScript uses shipped source types in Expo projects and `dist` declarations
  elsewhere.
- `require('expo-widget-ui/core')` is safe in Node: it contains no React Native
  or Expo UI imports.

### Release procedure

1. Update `CHANGELOG.md`.
2. Bump the version:

   ```sh
   npm version patch   # or minor / major
   ```

3. Verify the artifact:

   ```sh
   npm run check
   npm pack --dry-run
   ```

4. Publish one of these ways:

   ```sh
   # manual
   npm login
   npm run release

   # or tag-driven CI
   git push origin main --follow-tags
   ```

The GitHub workflow at `.github/workflows/publish.yml` runs on `v*` tags,
installs dependencies, runs `npm run check`, and publishes. Add an `NPM_TOKEN`
repository secret. The `publishConfig.access` field is `public`.

The package metadata points at
`https://github.com/tbxark/expo-widget-ui`. CI installs with `npm ci` from the
committed `package-lock.json`.

To enable npm provenance, add `id-token: write` to the workflow permissions and
publish with `--provenance`. Provenance is not enabled by default; the
repository field is already configured.

If `expo-widget-ui` is unavailable or you want a scope, change `name` to
`@your-scope/expo-widget-ui` before the first publish and keep
`publishConfig.access` public.

### Splitting into its own repository

This directory is self-contained:

```sh
cd expo-widget-ui
git init
npm install
npm run check
git add .
git commit -m "Initial expo-widget-ui package"
```

After splitting, keep `examples/` and `tests/` as development-only files. They
are excluded from the npm tarball except the small counter fixture.

---

## Export map

| Import | Contents |
|---|---|
| `expo-widget-ui` | TSX scene API, `SceneView`, `createScene`, `registerWidget`, `publishScene`, timeline and size helpers. |
| `expo-widget-ui/json` | `WidgetDocument`, validation/lowering, `WidgetView`, editor, document publisher, capabilities. |
| `expo-widget-ui/core` | Protocol types, validation, lowering, binding, tokens, reducer, capabilities and extension types. Pure JS, safe on Node. |
| `expo-widget-ui/scene` | `WidgetScene`, `WidgetSpec`, `SceneNode`, `CustomSceneTemplate`, style tuple helpers. |
| `expo-widget-ui/jsx` | Typed scene elements, style helpers, `createScene`, `createTemplate`, `Scene`. |
| `expo-widget-ui/compiler` | ESM `generateSceneEntry` / `generateEntry` / `loadExtension` / `writeEntry` / `writeSceneEntry`. |
| `expo-widget-ui/app.plugin.js` | Expo config plugin. |
| `expo-widget-ui/package.json` | Package metadata. |

Root exports include:

- `SceneView`, `createScene`, `createTemplate`, `Scene` and scene
  elements/style helpers;
- `WidgetScene`, `WidgetSpec`, `SceneNode`, `SceneStyle`, `CustomSceneTemplate`,
  `WidgetAction`;
- `registerWidget`, `publishScene`, `getPublishedSceneSnapshot`,
  `publishTimeline`, `Registration`, `SceneSnapshot`;
- `getAndroidWidgetSizes`, `familyForSize`;
- `RenderEnvironment`, `WidgetPlatform`, `SupportLevel` types.

`expo-widget-ui/json` additionally exports:

- `WidgetView`, `WidgetEditor`;
- `WidgetDocument`, validation/import/export/lowering/document reducer;
- `publishWidget`, `getPublishedSnapshot`;
- `capabilities`, `diagnose`, compatibility types and extension types.

---

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Widget shows the kind name or nothing | No snapshot published or a stale generated entry. Call `publishScene()` / `publishWidget()` and regenerate entries. |
| Preview looks different from the home screen | Preview size is not the real widget size, iOS content margins are enabled, or Android lacks the size patch. Read the fidelity checklist. |
| Variant chosen in preview differs from the widget | JSON route: set `size` or `environment.family`. Scene route: build the scene for the intended family and republish. |
| Android `radius` publish error | JSON route: Glance rounded corners require API 31. Use `fallback` or remove `radius`. |
| Glance child limit error | Direct children plus gap spacers exceed 10. Reduce structure or set `gap: 0`. |
| Android navigation publish error | Desktop navigation is unsupported on Android. Use `dispatch`/`refresh` or an explicit fallback. |
| Image rejected in preview | Use a local `file:` URI; cache/download remote images first. |
| Image rejected during publish | For HTTPS, register `allowedImageOrigins` and a `cacheImage` downloader that returns a local file. |
| Actions do nothing on the home screen | Scene entries are static; use `SceneView` for app actions. JSON/custom entries need iOS 17+, a valid action name and an allowlisted navigate URL. |
| Generated entry is stale | Re-run the CLI or `--check`; never edit the generated file. |
| Android widget size is wrong | Apply the companion `expo-widgets` patch; otherwise publish an explicit `family`. |
| Text is too large in the app | Font sizes are fixed and system-scaled. Use `maxLines`, `minimumScaleFactor` in JSX scenes, or a size variant. |
| Buttons look different on Android | Glance buttons use RemoteViews styling; keep labels short and backgrounds explicit. |

---

## License

MIT. See [LICENSE](LICENSE).