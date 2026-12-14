import { act } from 'react';
import { Text } from 'react-native';
import { createRoot } from 'test-renderer';
import { capabilities, type WidgetDocument } from '../../packages/core';
import { WidgetEditor } from '../../packages/editor/WidgetEditor';
import type { RendererAdapter } from '../../packages/preview/WidgetView';

const document: WidgetDocument = {
  schemaVersion: 1,
  id: 'variants',
  root: { type: 'text', id: 'base', text: 'Base' },
  variants: [
    { when: { family: 'compact' }, root: { type: 'text', id: 'small', text: 'Small' } },
    { when: { appearance: 'dark' }, root: { type: 'text', id: 'dark', text: 'Dark' } },
  ],
};

const adapter: RendererAdapter = {
  platform: 'ios',
  capabilities: capabilities({ platform: 'ios', host: 'widget', appearance: 'light' }),
  render(tree) {
    const text = Object.values(tree.elements).find((node) => node.type === 'Text');
    return <Text>{text?.type === 'Text' ? text.text : ''}</Text>;
  },
};

test('editor switches between the base root and variants', async () => {
  const root = createRoot();
  await act(async () =>
    root.render(<WidgetEditor document={document} onChange={() => {}} adapter={adapter} />),
  );
  const output = () => JSON.stringify(root.container.toJSON());

  expect(output()).toContain('Base');
  expect(output()).not.toContain('Expected plain JSON');
  expect(output()).toContain('v1 family=compact');

  function pressableFor(text: string) {
    const label = root.container.queryAll(
      (instance) =>
        instance.type === 'Text' &&
        instance.children.length === 1 &&
        instance.children[0] === text,
    )[0];
    let current = label?.parent;
    while (current) {
      if (typeof current.props.onClick === 'function') return current;
      current = current.parent;
    }
    throw new Error('No pressable for ' + text);
  }

  await act(async () => pressableFor('v1 family=compact').props.onClick());
  expect(output()).toContain('Small');

  await act(async () => pressableFor('v2 appearance=dark').props.onClick());
  expect(output()).toContain('Dark');

  await act(async () => pressableFor('root').props.onClick());
  expect(output()).toContain('Base');

  await act(async () => root.unmount());
});
