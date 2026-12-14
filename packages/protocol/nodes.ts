import type { ActionDefinition, JsonObject, WidgetAction } from './actions';
import type { DesignTokens, WidgetStyle } from './styles';

export type WidgetPlatform = 'ios' | 'android' | 'harmony';
export type SupportLevel = 'native' | 'emulated' | 'unsupported' | 'unverified';
export interface CustomComponentManifest {
  label?: string;
  description?: string;
  platforms?: WidgetPlatform[];
  support?: Partial<Record<WidgetPlatform, SupportLevel>>;
  defaultProps?: JsonObject;
}
export type CustomComponentManifestMap = Record<string, CustomComponentManifest>;
export interface RenderEnvironment {
  host: 'preview' | 'widget';
  platform: WidgetPlatform;
  size?: { width: number; height: number };
  family?: 'compact' | 'regular' | 'expanded';
  appearance: 'light' | 'dark';
  renderingMode?: 'fullColor' | 'accented' | 'vibrant';
  locale?: string;
  layoutDirection?: 'ltr' | 'rtl';
  osVersion?: number;
  sdkVersion?: number;
}
export interface BaseNode {
  id: string;
  style?: WidgetStyle;
  action?: WidgetAction;
  accessibilityLabel?: string;
  visibleWhen?: string;
}
export type ColumnNode = BaseNode & { type: 'column'; children: WidgetNode[] };
export type RowNode = BaseNode & { type: 'row'; children: WidgetNode[] };
export type StackNode = BaseNode & { type: 'stack'; children: WidgetNode[] };
export type TextNode = BaseNode & {
  type: 'text';
  text?: string;
  binding?: string;
  defaultValue?: string;
};
export type ImageNode = BaseNode & { type: 'image'; uri: string; fit?: 'fit' | 'fill' };
export type IconNode = BaseNode & {
  type: 'icon';
  name: string;
  size?: number;
  color?: string;
  fallback?: string;
  uri?: string;
};
export type CustomNode = BaseNode & {
  type: 'custom';
  component: string;
  props?: JsonObject;
  binding?: string;
};
export type ButtonNode = BaseNode & { type: 'button'; label: string; action: WidgetAction };
export type SpacerNode = BaseNode & { type: 'spacer' };
export type DividerNode = BaseNode & { type: 'divider' };
export type ProgressNode = BaseNode & {
  type: 'progress';
  value?: number;
  binding?: string;
  defaultValue?: number;
};
export type WidgetNode =
  | ColumnNode
  | RowNode
  | StackNode
  | TextNode
  | ImageNode
  | IconNode
  | CustomNode
  | ButtonNode
  | SpacerNode
  | DividerNode
  | ProgressNode;
export interface WidgetVariant {
  when: Partial<
    Pick<
      RenderEnvironment,
      'platform' | 'family' | 'appearance' | 'renderingMode' | 'locale' | 'layoutDirection'
    >
  >;
  root: WidgetNode;
}
export interface WidgetDocument {
  schemaVersion: 1;
  id: string;
  root: WidgetNode;
  initialData?: JsonObject;
  actions?: Record<string, ActionDefinition>;
  tokens?: DesignTokens;
  variants?: WidgetVariant[];
}
export interface WidgetSnapshot {
  revision: number;
  document: WidgetDocument;
  data: JsonObject;
  publishedAt: number;
  family?: RenderEnvironment['family'];
}
