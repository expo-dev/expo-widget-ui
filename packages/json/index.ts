/**
 * JSON document route for `expo-widget-ui`.
 *
 * Use this entry when layouts must be serialized documents:
 * - remote or server-generated layouts
 * - visual editing through `WidgetEditor` / `WidgetView`
 * - schema validation of untrusted input
 * - custom nodes declared in JSON and implemented by a trusted extension
 *
 * For normal local components, prefer the TSX-first root entry
 * `expo-widget-ui`.
 *
 * @packageDocumentation
 */
export * from '../core';
export * from '../core/scene';
export * from '../publisher';
export * from '../preview/WidgetView';
export * from '../preview/sizes';
export * from '../editor/state';
export * from '../editor/WidgetEditor';