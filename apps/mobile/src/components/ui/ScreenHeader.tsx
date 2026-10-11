import { BlurView } from 'expo-blur';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SCREEN_TOP_GAP } from '@/theme/layout';
import { palette } from '@/theme/palette';

interface Props {
  title: string;
  /** Riga sotto il titolo: cambia con il contesto, non con la navigazione. */
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  /** Offset verticale della lista sottostante: accende la sfocatura mentre si scorre. */
  scrollY?: SharedValue<number>;
  /** La schermata usa l'altezza misurata come padding-top del contenuto. */
  onHeight?: (height: number) => void;
  compact?: boolean;
  /** Sfocatura sempre accesa: per gli header che stanno stabilmente sopra il contenuto. */
  pinned?: boolean;
  /** Controlli che restano fissi sotto il titolo (es. lo switcher segmentato). */
  children?: React.ReactNode;
}

/** Oltre questa distanza l'header è completamente opaco. */
const FADE_DISTANCE = 56;

/**
 * Header flottante.
 *
 * A riposo è trasparente e il contenuto gli scorre sotto; appena la lista si
 * muove entra una sfocatura hardware (`expo-blur`) con una linea sottile, così
 * il titolo resta leggibile sopra qualsiasi foto senza mai coprire l'app con una
 * barra piena. Opacità e non `intensity`: è una proprietà che il compositor
 * anima da solo, senza passare dal JS.
 */
export function ScreenHeader({
  title,
  subtitle,
  left,
  right,
  scrollY,
  onHeight,
  compact = false,
  pinned = false,
  children,
}: Props) {
  const insets = useSafeAreaInsets();

  const veil = useAnimatedStyle(() => {
    if (pinned) return { flex: 1, opacity: 1 };
    return {
      flex: 1,
      opacity: scrollY ? interpolate(scrollY.value, [0, FADE_DISTANCE], [0, 1], Extrapolation.CLAMP) : 0,
    };
  });

  return (
    <View
      pointerEvents="box-none"
      onLayout={(event) => onHeight?.(event.nativeEvent.layout.height)}
      style={{ paddingTop: insets.top + SCREEN_TOP_GAP }}
      className="absolute left-0 right-0 top-0 z-20"
    >
      {/* NativeWind scarta classi e stile statico di un Animated.View che riceve anche
          uno stile animato: la posizione sta su una View normale, l'Animated.View
          riceve solo l'opacità. Senza questo il velo finiva alto 0 sopra il titolo. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Animated.View style={veil}>
          <BlurView intensity={48} tint="dark" style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, styles.tint]} />
          <View style={styles.edge} />
        </Animated.View>
      </View>

      <View className={`flex-row items-center gap-3 px-5 ${compact ? 'pb-3' : 'pb-4'}`}>
        {left}
        <View className="flex-1">
          <Text
            numberOfLines={1}
            allowFontScaling={false}
            className={`font-extrabold tracking-tight text-bone ${compact ? 'text-[19px]' : 'text-[25px]'}`}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              numberOfLines={1}
              allowFontScaling={false}
              className="mt-[3px] text-[13px] font-semibold text-mist"
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>

      {children ? <View className="px-5 pb-3">{children}</View> : null}
    </View>
  );
}

/** Tondo scuro per le icone dell'header (indietro, notifiche). */
export function HeaderIconButton({ children }: { children: React.ReactNode }) {
  return (
    <View className="h-[42px] w-[42px] items-center justify-center rounded-[15px] border border-ink-700 bg-ink-900">
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  /** `bg-ink-950/55`: velo scuro sopra la sfocatura, il titolo resta leggibile su qualsiasi foto. */
  tint: {
    backgroundColor: 'rgba(13,13,17,0.55)',
  },
  edge: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 1,
    backgroundColor: palette.border,
  },
});
