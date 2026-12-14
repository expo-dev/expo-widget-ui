import { Pressable, Text, View } from 'react-native';
import type { WidgetNode } from '../core';
import { flattenNode } from './state';

export function ComponentTree({
  root,
  selected,
  onSelect,
}: {
  root: WidgetNode;
  selected: string;
  onSelect: (id: string) => void;
}) {
  return (
    <View>
      {flattenNode(root).map(({ node, depth }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: node.id === selected }}
          key={node.id}
          style={{
            padding: 10,
            marginLeft: depth * 12,
            backgroundColor: node.id === selected ? '#D9EAFB' : '#FFFFFF',
          }}
          onPress={() => onSelect(node.id)}
        >
          <Text>
            {node.type === 'custom'
              ? `custom · ${node.component} · ${node.id}`
              : `${node.type} · ${node.id}`}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
