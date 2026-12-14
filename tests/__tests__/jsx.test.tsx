import {
  Column,
  Divider,
  Icon,
  Progress,
  Scene,
  Text,
  createScene,
  createTemplate,
} from '../../packages/core/jsx';

test('createScene exposes every primitive the scene renderer supports', () => {
  const spec = createScene(
    <Column alignment="center" spacing={4}>
      <Text>Hello</Text>
      <Progress value={0.4} color="#FF0000" />
      <Divider />
    </Column>,
    { background: '#FFFFFF' },
  );

  expect(spec).toMatchObject({ version: 1, background: '#FFFFFF' });
  const nodes = Object.values(spec.elements);
  expect(
    nodes.some((node) => node.type === 'Text' && node.text === 'Hello'),
  ).toBe(true);
  expect(
    nodes.some(
      (node) => node.type === 'Progress' && node.value === 0.4 && node.color === '#FF0000',
    ),
  ).toBe(true);
  expect(nodes.some((node) => node.type === 'Divider')).toBe(true);
  const root = spec.elements[spec.root];
  expect(root).toMatchObject({ type: 'Column', alignment: 'center', gap: 4 });
  if (root?.type === 'Column') expect(root.children).toHaveLength(3);
});

test('Icon is a first-class scene element with fallback and uri support', () => {
  const spec = createScene(
    <Icon name="heart.fill" size={12} color="#FF0000" fallback="♥" />,
    { background: '#FFFFFF' },
  );
  expect(spec.elements[spec.root]).toMatchObject({
    type: 'Icon',
    name: 'heart.fill',
    size: 12,
    color: '#FF0000',
    fallback: '♥',
  });
});

test('createScene supports fragments, numeric text and pure function components', () => {
  function Badge({ label }: { label: string }) {
    return (
      <>
        <Scene.Text>{label}</Scene.Text>
        <Scene.Text>{2}</Scene.Text>
      </>
    );
  }
  const spec = createScene(
    <Scene.Column>
      <>
        <Badge label="A" />
        {0}
        <Scene.Text>{['x', 1, <>{'y'}</>]}</Scene.Text>
      </>
    </Scene.Column>,
  );
  const texts = Object.values(spec.elements)
    .filter((node) => node.type === 'Text')
    .map((node) => node.text);
  expect(texts).toEqual(['A', '2', '0', 'x1y']);
  expect(() => createScene(<div /> as never)).toThrow('Unknown widget scene element');
  const nested = createScene(
    <Scene.Pressable action={{ type: 'refresh' }}>
      <Scene.Pressable action={{ type: 'refresh' }}>
        <Scene.Text>Tap</Scene.Text>
      </Scene.Pressable>
    </Scene.Pressable>,
  );
  const targets = Object.values(nested.elements)
    .filter((node) => node.type === 'Button')
    .map((node) => (node.type === 'Button' ? node.target : ''));
  expect(new Set(targets).size).toBe(2);
});

test('createTemplate compiles JSX into a custom scene template', () => {
  function Label({ value }: { value: string }) {
    return (
      <>
        <Scene.Text>{value}</Scene.Text>
      </>
    );
  }
  const template = createTemplate(
    <Scene.Row spacing={4}>
      <Scene.Icon name="sun" size={12} color="#FF9900" fallback="☀" />
      <Label value="Hello" />
      <Scene.Text>{['a', 2, <>{'b'}</>]}</Scene.Text>
      <Scene.Pressable action={{ type: 'refresh' }}>
        <Scene.Text>Tap</Scene.Text>
      </Scene.Pressable>
    </Scene.Row>,
  );
  expect(template).toMatchObject({ type: 'Row', gap: 4 });
  if (template?.type !== 'Row') throw new Error('Expected row');
  expect(template.children).toHaveLength(4);
  expect(template.children[0]).toMatchObject({ type: 'Icon', name: 'sun', fallback: '☀' });
  expect(template.children[1]).toMatchObject({ type: 'Text', text: 'Hello' });
  expect(template.children[2]).toMatchObject({ type: 'Text', text: 'a2b' });
  expect(template.children[3]).toMatchObject({
    type: 'Text',
    text: 'Tap',
    action: { type: 'refresh' },
  });
  expect(() => createTemplate(<div /> as never)).toThrow('Unknown widget scene element');
});
