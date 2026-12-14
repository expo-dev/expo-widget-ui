# AGENTS.md

Short operating contract for AI coding agents working on or with
`expo-widget-ui`. Read `README.md` for the full API reference.

## What this package is

One TSX widget layout renders in the app and on iOS/Android home screens.
`createScene` produces a serializable `WidgetScene`; `SceneView` renders it in
the app (iOS/Android native, DOM/CSS web preview) and the code generator inlines
the same `renderScene` into the isolated Expo Widgets entry. Platform-specific
TSX is never written by application code.

Web is preview-only: `SceneView`, `WidgetView`, and `WidgetEditor` render in
Expo web for development, aligned to iOS SwiftUI semantics. Web does not host or
publish widgets; icons use `uri`/`fallback`/built-in glyphs and `file:` images
may need browser-loadable URLs.

## Import map

| Need | Import |
|---|---|
| TSX scene API, preview, scene publishing | `expo-widget-ui` |
| JSON documents, `WidgetView`, editor, `publishWidget` | `expo-widget-ui/json` |
| Scene types | `expo-widget-ui/scene` |
| Scene elements/helpers, `createScene`, `createTemplate`, `Scene` | `expo-widget-ui/jsx` |
| Protocol types, lowering, validation, capabilities | `expo-widget-ui/core` |
| Widget entry generator | `expo-widget-ui/compiler` |

Never import `WidgetView`, `WidgetEditor`, `publishWidget` or `WidgetDocument`
from the root entry. They live in `expo-widget-ui/json`.

## Default flow: TSX scene route

```tsx
import { Scene, createScene, SceneView } from 'expo-widget-ui';

const scene = createScene(
  <Scene.Column spacing={8} modifiers={[Scene.padding({ all: 12 })]}>
    <Scene.Text>Hello</Scene.Text>
  </Scene.Column>,
  { background: '#FFFFFF' },
);

<SceneView scene={scene} size={{ width: 160, height: 160 }} />;
```

```ts
import { publishScene, registerWidget } from 'expo-widget-ui';

registerWidget('MyWidget', generatedWidget, {
  platform: Platform.OS === 'android' ? 'android' : 'ios',
  osVersion: Number(Platform.Version),
});

await publishScene('MyWidget', { scene, family: 'compact' });
```

Rules:

- Write one TSX tree. Do not create separate SwiftUI/Compose TSX.
- Rebuild the scene when data changes, then call `publishScene` again.
- Pass the real home-screen point/dp size to `SceneView`.
- Scene entries render statically. Home-screen taps that must mutate data belong
  to the JSON/custom route.
- Images must be local `file:` URIs for preview. `publishScene` caches local
  PNG/JPEG/WebP; remote HTTPS needs a `cacheImage` callback.
- Use `Scene.*` elements and helpers. Importing individual scene elements is
  supported from `expo-widget-ui/jsx`, but the namespace avoids collisions.
- Pure function components (without hooks) may wrap scene elements.

## JSON route (optional)

Use `expo-widget-ui/json` only for remote/server layouts, schema validation,
visual editing, or JSON custom nodes.

- `WidgetDocument` → `lowerDocument` → `WidgetSpec`.
- `WidgetView` previews a document; `WidgetEditor` edits documents.
- `publishWidget` publishes documents.
- The document route runs capability preflight and target variants.
- For custom JSON nodes, register a `manifest` and provide `renderCustom`
  (`createTemplate` + `Scene`) at preview/publish time.
- Codegen for this route requires `--document`.

## Generated entries

- Default CLI mode generates a scene entry:
  `expo-widget-ui Kind ios|android output.tsx`
- JSON/custom entries:
  `expo-widget-ui Kind ios|android output.tsx --document`
- Generated files are artifacts. Never edit them manually; regenerate them.
- Use `--check` in CI to detect stale files.
- Extensions are inlined. Extension modules must export `renderCustom` and may
  use type-only imports from `expo-widget-ui/core` / `scene`, plus exactly
  `{ createTemplate, Scene }` from `expo-widget-ui/jsx`. Aliases and other
  runtime imports are rejected.

## Commands

```sh
npm run typecheck
npm test
npm run build
npm run verify:runtime  # isolated Expo Widgets runtime, iOS + Android
npm run check           # typecheck + tests + build + runtime verification + pack dry run
```

`verify:runtime` is package-local and needs no parent app. It checks the
generated example entries, builds both platform bundles with the local
`expo-widgets` install, and renders the scene, document, and JSX-extension
routes in a cold VM context.

## Fidelity rules

- Preview and widget must use the same scene; do not fork layout code.
- Keep font sizes fixed; the platform applies text scaling.
- Set `contentMarginsDisabled: true` on iOS widgets.
- Android rounded corners require API 31.
- The companion `expo-widgets` patch is required for measured Android widget
  sizes and relative frames.
- Custom template runtime is inlined into widget entries; do not reintroduce a
  runtime import of `expo-widget-ui/jsx` in generated files.

## Release

`npm run check` builds `dist`, runs the iOS/Android isolated runtime
verification and verifies the tarball. `prepack` rebuilds; `prepublishOnly`
runs typecheck/tests. See README for the npm release steps.