import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Text, View, useColorScheme } from 'react-native';
import {
  assertJson,
  capabilities,
  diagnose,
  familyForSize,
  lowerDocument,
  reduceAction,
  validateDocument,
  validateImageUri,
  type CapabilityMatrix,
  type CompatibilityMode,
  type JsonObject,
  type NormalizedWidgetNode,
  type RenderEnvironment,
  type ValidationOptions,
  type WidgetAction,
  type WidgetDocument,
  type WidgetExtensions,
  type WidgetPlatform,
} from '../core';
import { SceneView } from './native';

export type ActionDispatcher = (action: WidgetAction) => void;
/**
 * Host adapter used by `WidgetView`. The default adapter renders the normalized
 * scene through Expo UI; custom adapters can target another native host.
 */
export interface RendererAdapter {
  platform: WidgetPlatform;
  capabilities: CapabilityMatrix;
  render(
    tree: NormalizedWidgetNode,
    environment: RenderEnvironment,
    dispatch: ActionDispatcher,
  ): ReactNode;
}

export function expoAdapter(environment: RenderEnvironment): RendererAdapter {
  return {
    platform: environment.platform,
    capabilities: capabilities({ ...environment, host: 'widget' }),
    render(tree, env, dispatch) {
      return (
        <SceneView
          scene={tree}
          size={env.size}
          locale={env.locale}
          appearance={env.appearance}
          layoutDirection={env.layoutDirection}
          onAction={dispatch}
        />
      );
    },
  };
}

/**
 * Props for the JSON document preview. Import `WidgetView` from
 * `expo-widget-ui/json`; the TSX route uses `SceneView` instead.
 */
export interface WidgetViewProps extends ValidationOptions {
  document: WidgetDocument;
  data?: JsonObject;
  extensions?: WidgetExtensions;
  size?: RenderEnvironment['size'];
  appearance?: RenderEnvironment['appearance'];
  environment?: Partial<Omit<RenderEnvironment, 'host'>>;
  adapter?: RendererAdapter;
  mode?: 'native' | 'interactive' | 'edit' | 'readonly' | 'compatibility';
  compatibility?: CompatibilityMode;
  fallback?: WidgetDocument;
  selectedNodeId?: string;
  onSelectNode?: (id: string) => void;
  onAction?: (action: WidgetAction, data: JsonObject) => void;
  onError?: (error: Error) => void;
}

class Boundary extends Component<{
  children: ReactNode;
  onError?: WidgetViewProps['onError'];
  token: unknown;
}> {
  state: { error?: Error; token?: unknown } = {};
  static getDerivedStateFromProps(props: { token: unknown }, state: { token?: unknown }) {
    return props.token === state.token ? null : { token: props.token, error: undefined };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    this.props.onError?.(error);
  }
  render() {
    return this.state.error ? (
      <Text accessibilityRole="alert">{this.state.error.message}</Text>
    ) : (
      this.props.children
    );
  }
}

function RenderAdapter({
  adapter,
  tree,
  env,
  dispatch,
}: {
  adapter: RendererAdapter;
  tree: NormalizedWidgetNode;
  env: RenderEnvironment;
  dispatch: ActionDispatcher;
}) {
  return adapter.render(tree, env, dispatch);
}

/**
 * Render and validate a serializable `WidgetDocument` in the app.
 *
 * @example
 * ```tsx
 * import { WidgetView } from 'expo-widget-ui/json';
 * <WidgetView document={document} size={{ width: 160, height: 160 }} />;
 * ```
 */
export function WidgetView(props: WidgetViewProps) {
  const { document, data, mode = 'native', onError, adapter: provided } = props;
  const appearance = useColorScheme();
  const nativeOsVersion = Number.parseInt(String(Platform.Version), 10);
  const osVersion = Number.isFinite(nativeOsVersion) ? nativeOsVersion : undefined;
  const env = useMemo<RenderEnvironment>(() => {
    const size = props.size ?? props.environment?.size;
    const result: RenderEnvironment = {
      platform: provided?.platform ?? (Platform.OS === 'android' ? 'android' : 'ios'),
      osVersion,
      ...props.environment,
      host: 'preview',
      appearance:
        props.appearance ?? props.environment?.appearance ?? (appearance === 'dark' ? 'dark' : 'light'),
      size,
      // Match the family the desktop host will report so `variants` resolve
      // identically. Without a size the host has no measurable family.
      family: props.environment?.family ?? familyForSize(size),
    };
    if (!Number.isFinite(result.osVersion)) result.osVersion = undefined;
    return result;
  }, [appearance, osVersion, props.appearance, provided, props.environment, props.size]);
  const adapter = useMemo(() => provided ?? expoAdapter(env), [env, provided]);
  const [state, setState] = useState<{ document: WidgetDocument; data: JsonObject }>();
  const pending = useRef(state);
  const result = useMemo(() => {
    try {
      const options = { allowedUrls: props.allowedUrls, allowedImageOrigins: props.allowedImageOrigins };
      validateDocument(document, options);
      let active = document;
      let issues = diagnose(active, adapter.capabilities, props.extensions);
      if (issues.length && props.compatibility === 'fallback' && props.fallback) {
        active = props.fallback;
        validateDocument(active, options);
        issues = diagnose(active, adapter.capabilities, props.extensions);
      }
      if (issues.length && mode !== 'compatibility' && props.compatibility !== 'diagnostic')
        throw new Error(issues.join('\n'));
      const values = data ?? (state?.document === active ? state.data : {});
      assertJson(values);
      if (Array.isArray(values) || typeof values !== 'object') throw new Error('Expected data object');
      const tree = lowerDocument(
        active,
        { ...active.initialData, ...values },
        env,
        props.extensions,
      );
      for (const node of Object.values(tree.elements)) {
        if ((node.type === 'Image' || node.type === 'Icon') && node.uri) {
          if (!node.uri.startsWith('file:'))
            throw new Error('Cache the image locally before preview');
          validateImageUri(node.uri);
        }
      }
      return { active, tree, issues };
    } catch (error) {
      return { error: error instanceof Error ? error : new Error(String(error)) };
    }
  }, [
    document,
    adapter.capabilities,
    props.allowedUrls,
    props.allowedImageOrigins,
    props.compatibility,
    props.fallback,
    props.extensions,
    mode,
    state,
    env,
    data,
  ]);
  const message = result.error?.message;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  useEffect(() => {
    if (message) onErrorRef.current?.(new Error(message));
  }, [message]);
  if (!result.active) return <Text accessibilityRole="alert">{message}</Text>;
  const { tree, issues, active } = result;
  const readonly = mode === 'readonly' || mode === 'compatibility' || mode === 'edit';
  function dispatch(action: WidgetAction) {
    if (readonly) return;
    try {
      const previous = pending.current;
      const current = data ?? (previous?.document === active ? previous.data : {});
      const next = reduceAction(active, { ...active.initialData, ...current }, action);
      if (data === undefined) {
        pending.current = { document: active, data: next };
        setState(pending.current);
      }
      props.onAction?.(action, next);
    } catch (error) {
      onError?.(error as Error);
    }
  }
  return (
    <View>
      {issues.map((issue) => (
        <Text key={issue} accessibilityRole="alert">
          {issue}
        </Text>
      ))}
      {mode === 'compatibility' && !issues.length && <Text>Compatible · {env.platform}</Text>}
      <View pointerEvents={readonly ? 'none' : 'auto'}>
        <Boundary token={tree} onError={onError}>
          <RenderAdapter adapter={adapter} tree={tree} env={env} dispatch={dispatch} />
        </Boundary>
      </View>
      {mode === 'edit' && (
        <ScrollView horizontal>
          {Object.keys(tree.elements)
            .filter((id) => !id.includes(':'))
            .map((id) => (
              <Pressable key={id} style={{ padding: 10 }} onPress={() => props.onSelectNode?.(id)}>
                <Text style={{ fontWeight: id === props.selectedNodeId ? 'bold' : 'normal' }}>{id}</Text>
              </Pressable>
            ))}
        </ScrollView>
      )}
    </View>
  );
}
