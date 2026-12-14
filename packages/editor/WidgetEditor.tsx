import { useMemo, useState } from 'react';
import { Button, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import {
  validateDocument,
  exportDocument,
  familyForSize,
  importDocument,
  type JsonObject,
  type WidgetDocument,
  type WidgetNode,
} from '../core';
import { WidgetView, type WidgetViewProps } from '../preview/WidgetView';
import { ComponentTree } from './ComponentTree';
import { Inspector } from './Inspector';
import { editorState, edit, flattenNode, changeNode } from './state';

/**
 * Props for the JSON document editor. `document` is the only edited value;
 * `onChange` receives a validated replacement document.
 */
export interface WidgetEditorProps extends WidgetViewProps {
  onChange: (document: WidgetDocument) => void;
}
function variantLabel(when: Record<string, unknown>) {
  const entries = Object.entries(when);
  return entries.length ? entries.map(([key, value]) => key + '=' + String(value)).join(' ') : 'any';
}

const additions: WidgetNode[] = [
  { id: 'text', type: 'text', text: 'Text' },
  { id: 'icon', type: 'icon', name: 'star.fill', size: 16, color: '#111111' },
  { id: 'column', type: 'column', children: [] },
  { id: 'row', type: 'row', children: [] },
  { id: 'stack', type: 'stack', children: [] },
  { id: 'spacer', type: 'spacer', style: { height: 8 } },
  { id: 'divider', type: 'divider' },
  { id: 'button', type: 'button', label: 'Refresh', action: { type: 'refresh' } },
  { id: 'progress', type: 'progress', value: 0.5 },
];

/**
 * JSON document editor with live `WidgetView` preview, component tree,
 * inspector, ordering and undo/redo. Import from `expo-widget-ui/json`.
 */
export function WidgetEditor(props: WidgetEditorProps) {
  try {
    validateDocument(props.document, props);
  } catch (error) {
    return (
      <Text accessibilityRole="alert">
        {error instanceof Error ? error.message : String(error)}
      </Text>
    );
  }
  return <EditorContent {...props} />;
}

function EditorContent(props: WidgetEditorProps) {
  const { document, onChange, onSelectNode } = props;
  const [history, setHistory] = useState(() => editorState(document));
  const [selected, setSelected] = useState<string>();
  const [error, setError] = useState('');
  const [source, setSource] = useState('');
  const [image, setImage] = useState('');
  const [appearance, setAppearance] = useState(props.appearance ?? 'light');
  const [size, setSize] = useState(props.size ?? { width: 160, height: 160 });
  const [selectedVariant, setSelectedVariant] = useState(-1);
  const family = props.environment?.family ?? familyForSize(size);
  const platform =
    props.adapter?.platform ?? (Platform.OS === 'android' ? 'android' : 'ios');
  const customAdditions: WidgetNode[] = Object.entries(props.extensions?.manifest ?? {})
    .filter(
      ([component, manifest]) =>
        component !== 'icon' &&
        (!manifest.platforms || manifest.platforms.includes(platform)),
    )
    .map(([component, manifest]) => ({
      id: component,
      type: 'custom',
      component,
      ...(manifest.defaultProps
        ? { props: JSON.parse(JSON.stringify(manifest.defaultProps)) as JsonObject }
        : {}),
    }));
  const allAdditions = [...additions, ...customAdditions];
  const state = history.document === document ? history : editorState(document);
  const variantIndex =
    selectedVariant >= 0 && selectedVariant < (document.variants?.length ?? 0)
      ? selectedVariant
      : -1;
  const variant = variantIndex >= 0 ? document.variants?.[variantIndex] : undefined;
  const root = variant?.root ?? document.root;
  const previewDocument = useMemo(() => {
    const preview: WidgetDocument = { ...document, root };
    delete preview.variants;
    return preview;
  }, [document, root]);
  const previewEnvironment = {
    ...props.environment,
    ...(variant?.when.platform ? { platform: variant.when.platform } : {}),
    ...(variant?.when.family ? { family: variant.when.family } : {}),
    ...(variant?.when.renderingMode ? { renderingMode: variant.when.renderingMode } : {}),
    ...(variant?.when.locale ? { locale: variant.when.locale } : {}),
    ...(variant?.when.layoutDirection ? { layoutDirection: variant.when.layoutDirection } : {}),
    family: variant?.when.family ?? family,
  };
  const previewAppearance = variant?.when.appearance ?? appearance;
  const node =
    flattenNode(root).find(({ node }) => node.id === (props.selectedNodeId ?? selected))?.node ?? root;
  function select(id: string) {
    setSelected(id);
    onSelectNode?.(id);
  }
  function attempt(fn: () => void) {
    try {
      fn();
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  function commit(change: WidgetDocument | 'undo' | 'redo') {
    const next = edit(state, change, props);
    setHistory(next);
    onChange(next.document);
  }
  function add(child: WidgetNode) {
    if (!('children' in node)) return;
    const ids = new Set(
      [document.root, ...(document.variants ?? []).map((v) => v.root)].flatMap((root) =>
        flattenNode(root).map((entry) => entry.node.id),
      ),
    );
    const base = (
      child.type === 'custom' ? child.component.replace(/[^\w-]/g, '-') : child.type
    ).slice(0, 120);
    let i = 1;
    while (ids.has(base + i)) i++;
    const id = base + i;
    commit(changeNode(document, node.id, { ...node, children: [...node.children, { ...child, id }] }));
    select(id);
  }
  return (
    <ScrollView
      contentContainerStyle={{ padding: 12, gap: 8, backgroundColor: '#FFFFFF' }}
      keyboardShouldPersistTaps="handled"
    >
      <ScrollView horizontal>
        <WidgetView
          {...props}
          document={previewDocument}
          size={size}
          environment={previewEnvironment}
          appearance={previewAppearance}
          selectedNodeId={node.id}
          mode="edit"
          onSelectNode={select}
          compatibility="diagnostic"
        />
      </ScrollView>
      {(document.variants?.length ?? 0) > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Button
            title={variantIndex < 0 ? '● root' : 'root'}
            onPress={() => setSelectedVariant(-1)}
          />
          {document.variants!.map((variant, index) => (
            <Button
              key={index}
              title={
                (variantIndex === index ? '● ' : '') +
                'v' +
                (index + 1) +
                ' ' +
                variantLabel(variant.when)
              }
              onPress={() => setSelectedVariant(index)}
            />
          ))}
        </View>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Button
          title={appearance}
          onPress={() => setAppearance(appearance === 'light' ? 'dark' : 'light')}
        />
        <Button
          title="Resize"
          onPress={() =>
            setSize(
              size.width === 160
                ? { width: 340, height: 160 }
                : size.height === 160
                  ? { width: 340, height: 340 }
                  : { width: 160, height: 160 },
            )
          }
        />
        <Button title="Undo" disabled={!state.historyIndex} onPress={() => commit('undo')} />
        <Button
          title="Redo"
          disabled={state.historyIndex >= state.history.length - 1}
          onPress={() => commit('redo')}
        />
      </View>
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: '#A5132A' }}>
          {error}
        </Text>
      )}
      <ComponentTree root={root} selected={node.id} onSelect={select} />
      {node !== root && (
        <View style={{ flexDirection: 'row' }}>
          {(['up', 'down', 'remove'] as const).map((op) => (
            <Button
              key={op}
              title={op}
              onPress={() => attempt(() => commit(changeNode(document, node.id, op)))}
            />
          ))}
        </View>
      )}
      {'children' in node && (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {allAdditions.map((child) => {
              const custom = child.type === 'custom';
              const key = custom ? 'custom:' + child.component : child.type;
              const label = custom
                ? (props.extensions?.manifest?.[child.component]?.label ?? child.component)
                : child.type;
              return (
                <Button key={key} title={'+ ' + label} onPress={() => attempt(() => add(child))} />
              );
            })}
          </View>
          <TextInput
            placeholder="Image URI"
            value={image}
            onChangeText={setImage}
            autoCapitalize="none"
          />
          <Button
            title="+ image"
            onPress={() => attempt(() => add({ id: 'image', type: 'image', uri: image }))}
          />
        </>
      )}
      <Inspector
        node={node}
        key={JSON.stringify(node)}
        apply={(json) =>
          attempt(() => {
            const replacement = JSON.parse(json);
            if (!replacement || typeof replacement !== 'object') throw new Error('Expected node');
            commit(changeNode(document, node.id, replacement));
          })
        }
      />
      <TextInput
        multiline
        value={source}
        placeholder="Widget document JSON"
        onChangeText={setSource}
        style={{ minHeight: 70, maxHeight: 200 }}
        autoCorrect={false}
        autoCapitalize="none"
      />
      <Button title="Import" onPress={() => attempt(() => commit(importDocument(source, props)))} />
      <Button title="Export" onPress={() => attempt(() => setSource(exportDocument(document, props)))} />
    </ScrollView>
  );
}
