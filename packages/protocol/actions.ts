export type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject;
export interface JsonObject {
  [key: string]: JsonValue;
}
export type WidgetAction =
  | { type: 'dispatch'; name: string; payload?: JsonObject }
  | { type: 'navigate'; url: string }
  | { type: 'refresh' };
export type ActionDefinition =
  | { operation: 'set'; path: string; value: JsonValue }
  | { operation: 'toggle'; path: string }
  | { operation: 'increment' | 'decrement'; path: string; value?: number };
