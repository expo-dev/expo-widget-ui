export type Dimension = number | 'fill' | 'wrap';
export type FontWeight = 'regular' | 'medium' | 'semibold' | 'bold';
export type ColorValue = string;
export type Space = number | `$spacing.${string}`;
export type EdgeInsets = Partial<Record<'top' | 'bottom' | 'leading' | 'trailing', Space>>;
export interface WidgetStyle {
  width?: Dimension;
  height?: Dimension;
  padding?: Space | EdgeInsets;
  gap?: Space;
  alignment?: 'start' | 'center' | 'end';
  background?: ColorValue;
  radius?: number | `$radius.${string}`;
  fontSize?: number;
  fontWeight?: FontWeight;
  color?: ColorValue;
  maxLines?: number;
}
export interface DesignTokens {
  colors?: Record<string, string | { light: string; dark: string }>;
  spacing?: Record<string, number>;
  radius?: Record<string, number>;
}
