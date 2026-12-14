import { useState } from 'react';
import { Button, Platform, Text, View } from 'react-native';
import { importDocument, publishWidget, registerWidget, WidgetEditor } from 'expo-widget-ui/json';
import counter from '../../fixtures/counter.json';
import widget from './CounterWidget';

registerWidget('CounterWidget', widget, {
  platform: Platform.OS === 'android' ? 'android' : 'ios',
  osVersion: Number.parseInt(String(Platform.Version), 10),
});

export default function Playground() {
  const [document, setDocument] = useState(() => importDocument(JSON.stringify(counter)));
  const [status, setStatus] = useState('');
  async function publish() {
    try {
      const snapshot = await publishWidget('CounterWidget', { document });
      setStatus('Published revision ' + snapshot.revision);
    } catch (error) {
      setStatus(String(error));
    }
  }
  return (
    <View style={{ flex: 1 }}>
      <WidgetEditor document={document} onChange={setDocument} />
      <Text accessibilityLiveRegion="polite">{status}</Text>
      <Button title="Publish" onPress={publish} />
    </View>
  );
}
