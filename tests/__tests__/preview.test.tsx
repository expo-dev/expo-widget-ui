import { createRoot } from 'test-renderer';
import { act } from 'react';
import { Text } from 'react-native';
import sample from '../../fixtures/counter.json';
import { WidgetView, type RendererAdapter } from '../../packages/preview/WidgetView';
import { capabilities, importDocument } from '../../packages/core';

test('rerenders on data and layout changes, simulates dispatch and suppresses readonly actions', async () => {
  const root = createRoot();
  const document = importDocument(JSON.stringify(sample));
  let click: () => void = () => {};
  const adapter: RendererAdapter = {
    platform: 'ios',
    capabilities: capabilities({ platform: 'ios', host: 'widget', appearance: 'light' }),
    render(scene, env, dispatch) {
      const button = scene.elements.more;
      if (button?.type === 'Button') click = () => dispatch(button.action);
      const title = scene.elements.title;
      return <Text>{title.type === 'Text' ? title.text : ''}</Text>;
    },
  };
  const onAction = jest.fn();
  const props = { document, adapter, onAction };
  const output = () => JSON.stringify(root.container.toJSON());
  await act(async () => root.render(<WidgetView {...props} />));
  expect(output()).toContain('Count 0');
  await act(async () => {
    click();
    click();
  });
  expect(output()).toContain('Count 2');
  await act(async () => root.render(<WidgetView {...props} mode="readonly" data={{ count: 19 }} />));
  expect(output()).toContain('Count 19');
  await act(async () => click());
  expect(onAction).toHaveBeenCalledTimes(2);
  await act(async () =>
    root.render(
      <WidgetView
        {...props}
        document={{ ...document, root: { type: 'text', id: 'title', text: 'New layout' } }}
      />,
    ),
  );
  expect(output()).toContain('New layout');
  await act(async () => root.unmount());
});
