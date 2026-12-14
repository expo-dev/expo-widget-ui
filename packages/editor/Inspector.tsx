import { useState } from 'react';
import { Button, Text, TextInput, View } from 'react-native';
import type { WidgetNode } from '../core';

export function Inspector({ node, apply }: { node: WidgetNode; apply: (json: string) => void }) {
  const [value, setValue] = useState(() => JSON.stringify(node, null, 2));
  const [advanced, setAdvanced] = useState(false);
  const content =
    node.type === 'button'
      ? node.label
      : node.type === 'image'
        ? node.uri
        : node.type === 'icon'
          ? node.name
          : node.type === 'text'
            ? (node.text ?? '')
            : undefined;
  const [text, setText] = useState(content);
  const [background, setBackground] = useState(node.style?.background ?? '');
  const [radius, setRadius] = useState(
    node.style?.radius === undefined ? '' : String(node.style.radius),
  );

  function submit() {
    if (advanced) return apply(value);
    const style: Record<string, unknown> = { ...node.style };
    if (background) style.background = background;
    else delete style.background;
    const trimmedRadius = radius.trim();
    if (!trimmedRadius) delete style.radius;
    else
      style.radius = Number.isFinite(Number(trimmedRadius))
        ? Number(trimmedRadius)
        : trimmedRadius;
    const key =
      node.type === 'button'
        ? 'label'
        : node.type === 'image'
          ? 'uri'
          : node.type === 'icon'
            ? 'name'
            : 'text';
    apply(JSON.stringify({ ...node, style, ...(text !== undefined ? { [key]: text } : {}) }));
  }
  const inputStyle = { padding: 10, borderWidth: 1, borderColor: '#CAD6DF', color: '#10334A' };
  return (
    <View style={{ gap: 6 }}>
      <Button
        title={advanced ? 'Basic properties' : 'Edit node JSON'}
        onPress={() => {
          // Basic-field edits do not touch `value`; refresh it when opening
          // the advanced editor so it never shows stale JSON.
          if (!advanced) setValue(JSON.stringify(node, null, 2));
          setAdvanced(!advanced);
        }}
      />
      {advanced ? (
        <TextInput
          value={value}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Node properties and style"
          onChangeText={setValue}
          style={{ ...inputStyle, minHeight: 80, maxHeight: 240 }}
        />
      ) : (
        <>
          {content !== undefined && (
            <>
              <Text>
                {node.type === 'image'
                  ? 'Image URI'
                  : node.type === 'icon'
                    ? 'Icon name'
                    : 'Text'}
              </Text>
              <TextInput style={inputStyle} value={text} onChangeText={setText} autoCapitalize="none" />
            </>
          )}
          <Text>Background</Text>
          <TextInput
            style={inputStyle}
            value={background}
            onChangeText={setBackground}
            placeholder="#EBF7FF"
            autoCapitalize="none"
          />
          <Text>Corner radius</Text>
          <TextInput
            style={inputStyle}
            value={radius}
            onChangeText={setRadius}
            placeholder="0"
            autoCapitalize="none"
          />
        </>
      )}
      <Button title="Apply properties" onPress={submit} />
    </View>
  );
}
