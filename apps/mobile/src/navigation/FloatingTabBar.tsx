import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import { Backpack, User, type LucideIcon } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MainTabParamList } from '@/navigation/types';
import { slideSpring } from '@/theme/motion';
import { palette } from '@/theme/palette';

/** Spazio che le schermate devono lasciare in fondo perché la barra non copra il contenuto. */
export const TAB_BAR_SPACE = 104;

const FALLBACK_BOTTOM_PADDING = 14;
const EMPTY_BAR_BORDER = '#262633';
const EMPTY_BAR_COLOR = 'rgba(22,22,29,0.45)';
const IDLE_COLOR = '#F4F2ED';
/** Rosso dell'accento al 16%: evidenzia la voce attiva senza appesantire il vetro. */
const PILL_COLOR = 'rgba(197,22,29,0.16)';

const LABELS: Record<keyof MainTabParamList, string> = {
  MyTrips: 'I Miei Viaggi',
  Profile: 'Profilo',
};

export function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const progress = useSharedValue(state.index);
  const target = useRef(state.index);
  const [itemWidth, setItemWidth] = useState(0);

  // Lanciata dal tocco, la dissolvenza delle icone parte subito sul thread UI,
  // senza aspettare il render della nuova schermata.
  const slideTo = useCallback(
    (index: number) => {
      if (target.current === index) return;
      target.current = index;
      progress.value = withSpring(index, slideSpring);
    },
    [progress],
  );

  // Copre i cambi di tab che non passano dalla barra.
  useEffect(() => {
    slideTo(state.index);
  }, [slideTo, state.index]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * itemWidth }],
  }));

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.outer,
        { paddingBottom: insets.bottom > 0 ? insets.bottom : FALLBACK_BOTTOM_PADDING },
      ]}
    >
      <View style={styles.bar} accessibilityRole="tablist">
        <BlurView intensity={34} tint="dark" style={styles.absoluteFill} />
        <View pointerEvents="none" style={styles.glassTint} />
        <View pointerEvents="none" style={styles.glassEdge} />

        {/* Pillola che scivola sotto la voce attiva. Misure su View normali, sull'Animated.View
            solo il transform: NativeWind scarta lo stile statico se misto a quello animato. */}
        {itemWidth > 0 ? (
          <View pointerEvents="none" style={styles.pillTrack}>
            <Animated.View style={pillStyle}>
              <View style={[styles.pillSlot, { width: itemWidth }]}>
                <View style={styles.pill} />
              </View>
            </Animated.View>
          </View>
        ) : null}

        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const name = route.name as keyof MainTabParamList;
          const Icon = name === 'Profile' ? User : Backpack;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={LABELS[name] ?? route.name}
              accessibilityState={{ selected: focused }}
              onPress={() => {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  slideTo(index);
                  navigation.navigate(route.name);
                }
              }}
              onLayout={
                index === 0 ? (event) => setItemWidth(event.nativeEvent.layout.width) : undefined
              }
              style={styles.half}
            >
              <TabItem Icon={Icon} label={LABELS[name] ?? route.name} index={index} progress={progress} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Voce della barra: icona + etichetta, in due copie sovrapposte (bianca e rossa)
 * che si scambiano in dissolvenza seguendo `progress`, insieme alla pillola.
 * Sugli Animated.View solo stile animato: NativeWind scarta quello statico se misto.
 */
function TabItem({
  Icon,
  label,
  index,
  progress,
}: {
  Icon: LucideIcon;
  label: string;
  index: number;
  progress: SharedValue<number>;
}) {
  const activeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(progress.value - index), [0, 1], [1, 0], Extrapolation.CLAMP),
  }));
  const idleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(progress.value - index), [0, 1], [0, 1], Extrapolation.CLAMP),
  }));

  return (
    <View>
      <Animated.View style={idleStyle}>
        <TabContent Icon={Icon} label={label} color={IDLE_COLOR} />
      </Animated.View>
      <View pointerEvents="none" style={styles.absoluteFill}>
        <Animated.View style={activeStyle}>
          <TabContent Icon={Icon} label={label} color={palette.accent} />
        </Animated.View>
      </View>
    </View>
  );
}

function TabContent({ Icon, label, color }: { Icon: LucideIcon; label: string; color: string }) {
  return (
    <View style={styles.content}>
      <Icon size={22} color={color} strokeWidth={2.2} />
      <Text numberOfLines={1} allowFontScaling={false} style={[styles.label, { color }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pillTrack: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
  },
  pillSlot: {
    flex: 1,
    padding: 6,
  },
  pill: {
    flex: 1,
    borderRadius: 18,
    backgroundColor: PILL_COLOR,
  },
  content: {
    alignItems: 'center',
    gap: 3,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  bar: {
    flexDirection: 'row',
    overflow: 'hidden',
    minHeight: 60,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: EMPTY_BAR_BORDER,
    backgroundColor: EMPTY_BAR_COLOR,
  },
  absoluteFill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  glassTint: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(13,13,17,0.34)',
  },
  glassEdge: {
    position: 'absolute',
    top: 0,
    right: 0,
    left: 0,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  half: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
