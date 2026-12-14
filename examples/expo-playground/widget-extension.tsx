import { createTemplate, Scene } from 'expo-widget-ui/jsx';
import type { CustomComponentContext } from 'expo-widget-ui/core';
import type { CustomSceneTemplate } from 'expo-widget-ui/scene';

export const icons = { sun: '☀' };

export function renderCustom(
  name: string,
  context: CustomComponentContext,
): CustomSceneTemplate | null {
  if (name !== 'weather') return null;
  const { Row, Text, Icon } = Scene;
  return createTemplate(
    <Row spacing={3}>
      <Icon name="sun.max.fill" size={14} color="#FF9900" fallback="☀" />
      <Text>{String(context.props.temp ?? 0) + '°' + String(context.props.unit ?? 'C')}</Text>
    </Row>,
  );
}