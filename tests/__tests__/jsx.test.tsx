import { Column, Divider, Icon, Progress, Scene, Text, createSpec, createTemplate } from '../../packages/core/jsx';

test('createSpec exposes every primitive the scene renderer supports', () => {
  const spec = createSpec(
    '#FFFFFF',
    (
      <Column alignment="center" spacing={4}>
        <Text>Hello</Text>
        <Progress value={0.4} color="#FF0000" />
        <Divider />
      </Column>
    ),
  );

  expect(spec).toMatchObject({ version: 1, background: '#FFFFFF' });
  const nodes = Object.values(spec.elements);
  expect(nodes.some((node) => node.type === 'Text' && node.text === 'Hello')).toBe(true);
  expect(nodes.some((node) => node.type === 'Progress' && node.value === 0.4 && node.color === '#FF0000')).toBe(true);
  expect(nodes.some((node) => node.type === 'Divider')).toBe(true);
  const root = spec.elements[spec.root];
  expect(root).toMatchObject({ type: 'Column', alignment: 'center', gap: 4 });
  if (root?.type === 'Column') expect(root.children).toHaveLength(3);
});

test('Icon is a first-class scene element with fallback and uri support', () => {
  const spec = createSpec(
    '#FFFFFF',
    <Icon name="heart.fill" size={12} color="#FF0000" fallback="♥" />,
  );
  expect(spec.elements[spec.root]).toMatchObject({
    type: 'Icon',
    name: 'heart.fill',
    size: 12,
    color: '#FF0000',
    fallback: '♥',
  });
});

test('createTemplate compiles JSX into a custom scene template', () => {
  const template = createTemplate(
    <Scene.Row spacing={4}>
      <Scene.Icon name="sun" size={12} color="#FF9900" fallback="☀" />
      <Scene.Text>Hello</Scene.Text>
      <Scene.Pressable action={{ type: 'refresh' }}>
        <Scene.Text>Tap</Scene.Text>
      </Scene.Pressable>
    </Scene.Row>,
  );
  expect(template).toMatchObject({ type: 'Row', gap: 4 });
  if (template?.type !== 'Row') throw new Error('Expected row');
  expect(template.children).toHaveLength(3);
  expect(template.children[0]).toMatchObject({ type: 'Icon', name: 'sun', fallback: '☀' });
  expect(template.children[1]).toMatchObject({ type: 'Text', text: 'Hello' });
  expect(template.children[2]).toMatchObject({
    type: 'Text',
    text: 'Tap',
    action: { type: 'refresh' },
  });
});