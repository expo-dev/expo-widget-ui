# Changelog

All notable changes to this package are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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