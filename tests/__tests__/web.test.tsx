import { act } from 'react';
import { createRoot } from 'test-renderer';
import { Scene, createScene } from '../../packages/core/jsx';
import { SceneView } from '../../packages/preview/native.web';

function createWebRoot() {
  return createRoot({ textComponentTypes: ['div', 'span', 'button', 'a'] });
}

test('web preview maps scene layout, typography, images, icons and actions', async () => {
  const onAction = jest.fn();
  const scene = createScene(
    <Scene.Column
      spacing={8}
      alignment="center"
      modifiers={[
        Scene.padding({ all: 12 }),
        Scene.background('#FFFFFF'),
        Scene.frame({ maxWidth: 'fill', maxHeight: 'fill' }),
      ]}
    >
      <Scene.Text
        modifiers={[
          Scene.font({ size: 18, weight: 'bold' }),
          Scene.foregroundStyle('#123456'),
          Scene.lineLimit(1),
        ]}
      >
        Title
      </Scene.Text>
      <Scene.Row spacing={4} modifiers={[Scene.frame({ width: 120, height: 30, alignment: 'topLeading' })]}>
        <Scene.Text>Row</Scene.Text>
      </Scene.Row>
      <Scene.Box alignment="bottomTrailing" modifiers={[Scene.frame({ width: 40, height: 40 })]}>
        <Scene.Text>Base</Scene.Text>
        <Scene.Text>Top</Scene.Text>
      </Scene.Box>
      <Scene.Image
        uiImage="file:///photo.png"
        modifiers={[
          Scene.resizable(),
          Scene.aspectRatio({ contentMode: 'fill' }),
          Scene.frame({ width: 40, height: 40 }),
        ]}
      />
      <Scene.Icon name="star.fill" fallback="★" size={14} color="#FF0000" />
      <Scene.Progress value={0.5} color="#00AAFF" />
      <Scene.Pressable action={{ type: 'refresh' }}>
        <Scene.Text>Tap</Scene.Text>
      </Scene.Pressable>
    </Scene.Column>,
    { background: '#FFFFFF' },
  );
  const root = createWebRoot();
  await act(async () =>
    root.render(
      <SceneView
        scene={scene}
        size={{ width: 200, height: 160 }}
        appearance="dark"
        layoutDirection="rtl"
        locale="en-US"
        onAction={onAction}
      />,
    ),
  );
  const all = root.container.queryAll(() => true);
  const preview = all.find((instance) => instance.props.className === 'expo-widget-ui-preview');
  expect(preview?.props.style).toMatchObject({
    width: 200,
    height: 160,
    background: '#FFFFFF',
    color: '#FFFFFF',
    direction: 'rtl',
    alignItems: 'center',
    justifyContent: 'center',
  });
  const styles = all.map((instance) => instance.props.style).filter(Boolean);
  const text = all.find(
    (instance) => instance.type === 'div' && instance.children.includes('Title'),
  );
  expect(text?.props.style).toMatchObject({
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  });
  expect(
    styles.some(
      (style) =>
        style.display === 'flex' &&
        style.flexDirection === 'column' &&
        style.alignItems === 'center' &&
        style.gap === 8,
    ),
  ).toBe(true);
  expect(styles.some((style) => style.fontSize === 18 && style.fontWeight === 700)).toBe(true);
  expect(styles.some((style) => style.color === '#123456')).toBe(true);
  expect(
    styles.some(
      (style) => style.paddingTop === 12 && style.paddingLeft === 12 && style.paddingRight === 12,
    ),
  ).toBe(true);
  expect(
    styles.some(
      (style) =>
        style.display === 'flex' &&
        style.justifyContent === 'flex-start' &&
        style.alignItems === 'flex-start' &&
        style.width === 120 &&
        style.height === 30,
    ),
  ).toBe(true);
  expect(styles.some((style) => style.display === 'grid')).toBe(true);
  expect(all.filter((instance) => instance.props.style?.gridArea === '1 / 1')).toHaveLength(2);
  expect(
    all.some(
      (instance) =>
        instance.props.style?.gridArea === '1 / 1' &&
        instance.props.style?.alignItems === 'flex-end' &&
        instance.props.style?.justifyContent === 'flex-end',
    ),
  ).toBe(true);
  const image = all.find(
    (instance) => instance.type === 'img' && instance.props.src === 'file:///photo.png',
  );
  expect(image?.props.style).toMatchObject({
    width: '100%',
    height: '100%',
    objectFit: 'cover',
  });
  const icon = all.find(
    (instance) => instance.type === 'span' && instance.children.includes('★'),
  );
  expect(icon?.props.style).toMatchObject({ fontSize: 14, color: '#FF0000' });
  const progress = all.find(
    (instance) => instance.type === 'div' && instance.props.style?.width === '50%',
  );
  expect(progress?.props.style).toMatchObject({ width: '50%', background: '#00AAFF' });

  const button = all.find((instance) => instance.type === 'button');
  expect(button).toBeTruthy();
  await act(async () => button!.props.onClick());
  expect(onAction).toHaveBeenCalledWith({ type: 'refresh' }, scene);
  await act(async () => root.unmount());
});

test('web preview maps directional padding, relative frames, gradients and clipping', async () => {
  const scene = createScene(
    <Scene.Column
      alignment="leading"
      modifiers={[
        Scene.padding({ leading: 10, trailing: 4, top: 2, bottom: 3 }),
        Scene.frame({ maxWidth: 'fill', maxHeight: 'fill' }),
      ]}
    >
      <Scene.Text
        modifiers={[
          Scene.containerRelativeFrame({ axes: 'horizontal', count: 2, span: 1 }),
          Scene.background(
            {
              type: 'linearGradient',
              colors: ['#000000', '#FFFFFF'],
              startPoint: { x: 0, y: 0 },
              endPoint: { x: 1, y: 0 },
            },
            Scene.shapes.roundedRectangle({ cornerRadius: 8 }),
          ),
          Scene.clipShape('capsule'),
        ]}
      >
        Half
      </Scene.Text>
    </Scene.Column>,
  );
  const root = createWebRoot();
  await act(async () =>
    root.render(
      <SceneView
        scene={scene}
        size={{ width: 200, height: 100 }}
        appearance="light"
        layoutDirection="rtl"
      />,
    ),
  );
  const styles = root.container
    .queryAll(() => true)
    .map((instance) => instance.props.style)
    .filter(Boolean);
  expect(
    styles.some(
      (style) =>
        style.paddingTop === 2 &&
        style.paddingBottom === 3 &&
        style.paddingLeft === 4 &&
        style.paddingRight === 10,
    ),
  ).toBe(true);
  expect(styles.some((style) => style.width === 100)).toBe(true);
  const background = styles.find(
    (style) => typeof style.background === 'string' && style.background.startsWith('linear-gradient'),
  );
  expect(background?.borderRadius).toBe(8);
  expect(styles.some((style) => style.borderRadius === '9999px' && style.overflow === 'hidden')).toBe(
    true,
  );
  expect(
    styles.some((style) => style.flexDirection === 'column' && style.alignItems === 'flex-start'),
  ).toBe(true);
  await act(async () => root.unmount());
});
