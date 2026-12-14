import { Platform, ScrollView, Text, View } from 'react-native';
import { Scene, createScene } from '../../packages/core/jsx';
import { SceneView } from '../../packages/preview/native';

const sampleSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="280" height="160" viewBox="0 0 280 160">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#7ED8FF"/>
      <stop offset="0.55" stop-color="#3B82F6"/>
      <stop offset="1" stop-color="#172554"/>
    </linearGradient>
    <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#34D399"/>
      <stop offset="1" stop-color="#047857"/>
    </linearGradient>
  </defs>
  <rect width="280" height="160" fill="url(#sky)"/>
  <circle cx="212" cy="46" r="22" fill="#FDE68A"/>
  <path d="M0 120 C 60 78, 110 96, 150 112 C 190 128, 230 92, 280 108 L 280 160 L 0 160 Z" fill="url(#hill)"/>
  <text x="18" y="34" font-family="Helvetica, Arial, sans-serif" font-size="18" font-weight="700" fill="#FFFFFF">IMAGE</text>
</svg>
`;
const sampleImage = 'data:image/svg+xml,' + encodeURIComponent(sampleSvg);

const gradient = {
  type: 'linearGradient' as const,
  colors: ['#38BDF8', '#6366F1', '#A855F7'],
  startPoint: { x: 0, y: 0 },
  endPoint: { x: 1, y: 1 },
};

const layoutScene = createScene(
  <Scene.Column
    alignment="leading"
    spacing={8}
    modifiers={[
      Scene.padding({ all: 14 }),
      Scene.background('#F5F7FA'),
      Scene.frame({ maxWidth: 'fill', maxHeight: 'fill' }),
    ]}
  >
    <Scene.Row spacing={8} alignment="center">
      <Scene.Circle modifiers={[Scene.frame({ width: 28, height: 28 }), Scene.foregroundStyle('#0A84FF')]} />
      <Scene.Text modifiers={[Scene.font({ size: 20, weight: 'bold' }), Scene.foregroundStyle('#0B2A3A')]}>
        Layout & Type
      </Scene.Text>
    </Scene.Row>
    <Scene.Text
      modifiers={[
        Scene.font({ size: 13, weight: 'regular' }),
        Scene.foregroundStyle('#4B5A66'),
        Scene.lineLimit(1),
      ]}
    >
      Single-line truncation matches the iOS lineLimit behavior.
    </Scene.Text>
    <Scene.Text
      modifiers={[
        Scene.font({ size: 13, weight: 'regular' }),
        Scene.foregroundStyle('#4B5A66'),
        Scene.lineLimit(2),
      ]}
    >
      Multi-line text wraps inside the available width and is clipped after two lines.
    </Scene.Text>
    <Scene.Row spacing={8} alignment="center">
      <Scene.Text
        modifiers={[
          Scene.font({ size: 12, weight: 'semibold' }),
          Scene.foregroundStyle('#104E8B'),
          Scene.padding({ horizontal: 10, vertical: 4 }),
          Scene.background('#DDEBFF', Scene.shapes.capsule()),
        ]}
      >
        capsule pill
      </Scene.Text>
      <Scene.Progress
        value={0.65}
        color="#0A84FF"
        modifiers={[Scene.frame({ width: 120 })]}
      />
    </Scene.Row>
  </Scene.Column>,
  { background: '#F5F7FA' },
);

const gradientScene = createScene(
  <Scene.Column
    alignment="center"
    spacing={10}
    modifiers={[
      Scene.padding({ all: 14 }),
      Scene.background('#0B1220'),
      Scene.frame({ maxWidth: 'fill', maxHeight: 'fill' }),
    ]}
  >
    <Scene.Text modifiers={[Scene.font({ size: 18, weight: 'bold' }), Scene.foregroundStyle('#FFFFFF')]}>
      Gradient + Clip
    </Scene.Text>
    <Scene.Row spacing={10} alignment="center">
      <Scene.Column
        alignment="center"
        modifiers={[
          Scene.frame({ width: 88, height: 54 }),
          Scene.background(gradient, Scene.shapes.roundedRectangle({ cornerRadius: 12 })),
          Scene.clipShape('roundedRectangle', 12),
        ]}
      >
        <Scene.Text modifiers={[Scene.font({ size: 12, weight: 'semibold' }), Scene.foregroundStyle('#FFFFFF')]}>
          gradient
        </Scene.Text>
      </Scene.Column>
      <Scene.Column
        alignment="center"
        modifiers={[
          Scene.frame({ width: 88, height: 54 }),
          Scene.background('#1E293B'),
          Scene.clipShape('capsule'),
        ]}
      >
        <Scene.Text modifiers={[Scene.font({ size: 12, weight: 'semibold' }), Scene.foregroundStyle('#67E8F9')]}>
          capsule
        </Scene.Text>
      </Scene.Column>
      <Scene.Column
        alignment="center"
        modifiers={[
          Scene.frame({ width: 88, height: 54 }),
          Scene.background('#312E81'),
          Scene.clipShape('roundedRectangle', 8),
        ]}
      >
        <Scene.Text modifiers={[Scene.font({ size: 12, weight: 'semibold' }), Scene.foregroundStyle('#C7D2FE')]}>
          clipped
        </Scene.Text>
      </Scene.Column>
    </Scene.Row>
    <Scene.Progress value={0.8} color="#22D3EE" modifiers={[Scene.frame({ maxWidth: 'fill' })]} />
  </Scene.Column>,
  { background: '#0B1220' },
);

const imageScene = createScene(
  <Scene.Column
    alignment="leading"
    spacing={8}
    modifiers={[
      Scene.padding({ all: 14 }),
      Scene.background('#FFFFFF'),
      Scene.frame({ maxWidth: 'fill', maxHeight: 'fill' }),
    ]}
  >
    <Scene.Text modifiers={[Scene.font({ size: 18, weight: 'bold' }), Scene.foregroundStyle('#111827')]}>
      Image loading
    </Scene.Text>
    <Scene.Row spacing={12} alignment="center">
      <Scene.Column alignment="leading" spacing={4}>
        <Scene.Image
          uiImage={sampleImage}
          modifiers={[
            Scene.frame({ width: 140, height: 70 }),
            Scene.resizable(),
            Scene.aspectRatio({ contentMode: 'fill' }),
            Scene.clipShape('roundedRectangle', 10),
          ]}
        />
        <Scene.Text modifiers={[Scene.font({ size: 11, weight: 'regular' }), Scene.foregroundStyle('#374151')]}>
          data: URI (loads on web)
        </Scene.Text>
      </Scene.Column>
      <Scene.Column alignment="leading" spacing={4}>
        <Scene.Image
          uiImage="file:///tmp/expo-widget-ui-preview.png"
          modifiers={[
            Scene.frame({ width: 140, height: 70 }),
            Scene.resizable(),
            Scene.aspectRatio({ contentMode: 'fill' }),
            Scene.clipShape('roundedRectangle', 10),
          ]}
        />
        <Scene.Text modifiers={[Scene.font({ size: 11, weight: 'regular' }), Scene.foregroundStyle('#374151')]}>
          file: URI (blocked on web)
        </Scene.Text>
      </Scene.Column>
    </Scene.Row>
  </Scene.Column>,
  { background: '#FFFFFF' },
);

const overlayScene = createScene(
  <Scene.Column
    alignment="leading"
    spacing={8}
    modifiers={[
      Scene.padding({ all: 14 }),
      Scene.background('#FFFFFF'),
      Scene.frame({ maxWidth: 'fill', maxHeight: 'fill' }),
    ]}
  >
    <Scene.Text modifiers={[Scene.font({ size: 18, weight: 'bold' }), Scene.foregroundStyle('#111827')]}>
      ZStack overlay
    </Scene.Text>
    <Scene.Box
      alignment="center"
      modifiers={[
        Scene.frame({ width: 292, height: 104 }),
        Scene.background('#DBEAFE', Scene.shapes.roundedRectangle({ cornerRadius: 12 })),
        Scene.clipShape('roundedRectangle', 12),
      ]}
    >
      <Scene.Rectangle
        modifiers={[
          Scene.frame({ width: 78, height: 78 }),
          Scene.foregroundStyle('#38BDF8'),
          Scene.rotationEffect(18),
          Scene.opacity(0.85),
        ]}
      />
      <Scene.Text
        modifiers={[
          Scene.font({ size: 16, weight: 'bold' }),
          Scene.foregroundStyle('#0F172A'),
        ]}
      >
        centered overlay
      </Scene.Text>
    </Scene.Box>
  </Scene.Column>,
  { background: '#FFFFFF' },
);

const darkScene = createScene(
  <Scene.Column
    alignment="leading"
    spacing={8}
    modifiers={[
      Scene.padding({ all: 14 }),
      Scene.background('#111827'),
      Scene.frame({ maxWidth: 'fill', maxHeight: 'fill' }),
    ]}
  >
    <Scene.Text modifiers={[Scene.font({ size: 18, weight: 'bold' }), Scene.foregroundStyle('#F9FAFB')]}>
      Dark appearance
    </Scene.Text>
    <Scene.Text modifiers={[Scene.font({ size: 13, weight: 'regular' }), Scene.foregroundStyle('#9CA3AF'), Scene.lineLimit(2)]}>
      Primary text uses the iOS light/dark root color; explicit foreground styles override it.
    </Scene.Text>
    <Scene.Row spacing={8}>
      <Scene.Icon name="star.fill" fallback="★" size={20} color="#FBBF24" />
      <Scene.Icon name="heart.fill" fallback="♥" size={20} color="#FB7185" />
      <Scene.Text modifiers={[Scene.font({ size: 13, weight: 'medium' }), Scene.foregroundStyle('#E5E7EB')]}>
        icons use fallback glyphs on web
      </Scene.Text>
    </Scene.Row>
    <Scene.Progress value={0.42} color="#F472B6" modifiers={[Scene.frame({ maxWidth: 'fill' })]} />
  </Scene.Column>,
  { background: '#111827' },
);

const scenes = [
  ['Layout & typography · 320×160', layoutScene, 'light'],
  ['Gradient & clipping · 320×160', gradientScene, 'dark'],
  ['Image loading · 320×160', imageScene, 'light'],
  ['ZStack overlay · 320×160', overlayScene, 'light'],
  ['Dark appearance · 320×160', darkScene, 'dark'],
] as const;

export default function WebPreview() {
  const isWeb = Platform.OS === 'web';
  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#E8EDF3' }} contentContainerStyle={{ padding: 24 }}>
      <Text style={{ fontSize: 26, fontWeight: '800', color: '#0F172A' }}>
        expo-widget-ui · {isWeb ? 'Web preview' : 'iOS preview'}
      </Text>
      <Text style={{ fontSize: 14, color: '#475569', marginTop: 6, marginBottom: 20 }}>
        {isWeb
          ? 'DOM/CSS renderer aligned with iOS SwiftUI semantics.'
          : 'Native SwiftUI renderer via @expo/ui.'}{' '}
        Compare layout, type, gradients, clipping, and image loading at the same 320×160 point size.
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 20 }}>
        {scenes.map(([label, scene, appearance]) => (
          <View key={label} style={{ width: 348, gap: 8 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>{label}</Text>
            <View style={{ width: 320, borderRadius: 12, overflow: 'hidden', backgroundColor: '#FFFFFF' }}>
              <SceneView
                scene={scene}
                size={{ width: 320, height: 160 }}
                appearance={appearance}
              />
            </View>
            <Text style={{ fontSize: 11, color: '#64748B' }}>{Platform.OS}: {appearance} appearance</Text>
            {label.startsWith('Image') && (
              <Text style={{ fontSize: 11, color: '#64748B' }}>
                data: URIs load in the browser; file: URIs are blocked. iOS previews expect local file
                images.
              </Text>
            )}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
