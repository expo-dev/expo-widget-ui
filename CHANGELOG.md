# Changelog

All notable changes to this package are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- JSON lowering now preserves node `accessibilityLabel` on both content nodes
  and action button wrappers, including custom and icon templates.
- Icon fallback resolution now uses the same order (app `icons` map, then node
  `fallback`) for built-in icons and templates; icon overrides receive resolved
  default size and color.
- Capability checks mark every capability `unverified` for SDKs other than 58
  and HarmonyOS, and handle non-finite OS versions safely.
- Diagnostics no longer treat `Object.prototype` keys as registered custom
  components or icons.
- Token resolution rejects unknown token groups and malformed values.
- Image URI validation reports malformed percent escapes and URLs cleanly.
- Android rendering fixes: circle/rectangle background shapes, icon fill/font
  overrides, image/icon opacity, relative-frame-aware shape sizing, and unknown
  node failures.
- Scene and document snapshots are stored separately per kind channel while
  sharing revision ordering.
- Preview environment ignores non-finite Native `Platform.Version` values.

### Changed

- Removed the redundant public `createSpec` helper; use `createScene(body, { background })`.
- Removed unused scene `bind` and `role` fields.
- `createScene` and `createTemplate` support pure function components and
  validate text children instead of stringifying unsupported elements.
- Publisher image preparation is shared, parallel, and deduplicated per publication.
- Compiler requires extension `renderCustom` to be exported, rejects
  `extension`/`icons` for custom entries, and reports missing files in `--check`.
- Added `shapes.circle()` and `shapes.rectangle()`.
- Android rendering now approximates numeric max dimensions, container frame
  alignment, and color/image opacity; image/icon opacity is applied natively.
- `WidgetEditor` can switch between the base root and existing variants and
  maps variant `when` conditions into the preview environment.
- The config plugin now supports Kotlin DSL Gradle build files as well as Groovy.
- Cached widget images are re-hashed once per process before reuse.
- Added web preview support: `SceneView`, `WidgetView`, and `WidgetEditor` render
  in Expo web with a DOM/CSS renderer aligned to the iOS SwiftUI semantics. Web
  remains preview-only; widget hosting and publishing stay iOS/Android.
- Added `examples/expo-playground` as a standalone Web/iOS scene gallery for
  visual comparison of layout, typography, gradients, clipping and images.
- Constrained Web frame content and wrapper sizing so truncated text and
  percentage-width children stay inside their declared frame.

## [0.1.0] - 2026-12-14

### Added

- Versioned `WidgetDocument` protocol with schema validation, design tokens,
  data binding, conditional visibility and family/appearance variants.
- Shared scene lowerer used by the in-app preview and generated widget entries.
- `WidgetView` preview with native, interactive, edit, readonly and
  compatibility modes.
- `SceneView` host for `@expo/ui/swift-ui` and `@expo/ui/jetpack-compose`.
- `WidgetEditor` with component tree, inspector, node ordering, undo/redo and
  JSON import/export.
- CLI code generator for isolated Expo Widgets entries on iOS and Android.
- `registerWidget`, `publishWidget`, snapshots, image caching and timelines.
- Capability matrix and strict/fallback/diagnostic compatibility handling.
- JSX scene builder (`expo-widget-ui/jsx`) for trusted local templates,
  including progress, divider and icon elements.
- First-class `icon` nodes with `uri`, `fallback`, app-provided `icons` maps and
  overridable rendering.
- `custom` nodes with manifest-declared capabilities, `renderCustom` scene
  templates, `binding` props and library-managed style/action wrappers.
- `WidgetExtensions` in the preview, publisher and generator, including
  `--extensions` / `--icons` CLI flags and `loadExtension`.
- `createTemplate` and the `Scene` JSX namespace for custom component renderers,
  with a React-free runtime inlined into isolated widget entries.
- npm build pipeline with CommonJS output, declarations and a release workflow.
- Package repository/homepage/author metadata and a committed `package-lock.json`; CI uses `npm ci`.
- TSX-first public entry: `createScene`, `SceneView`, `publishScene` and scene-entry codegen by default.
- Optional `expo-widget-ui/json` entry for documents, editor and document publishing.
- Package-local isolated runtime verification (`npm run verify:runtime`) for the
  scene, document, and JSX extension entries on iOS and Android.

### Fixed

- Replaced the hardcoded Android icon emoji table with `uri`, custom icon
  overrides, app-provided `icons` maps and `fallback` text.
- Preview family inference now uses one shared `familyForSize` helper, including
  the editor.
- Font sizes are no longer scaled twice in the in-app preview.
- Android widget entries use measured dp for relative frames when available.
- Generated entries guard malformed snapshots and reducer failures instead of
  crashing the widget extension.
- Registration and publication validate kind, platform, family and mode.
- Removed the unused `fontScale` environment field, deprecated `androidFamily`
  alias and superseded `SPEC.md`.