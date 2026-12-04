import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import { slideSpring } from '@/theme/motion';
import { palette } from '@/theme/palette';


export interface SegmentOption<T extends string> {
  key: T;
  label: string;
  /** Pallino verde: c'è qualcosa di vivo in quel segmento. */
  dot?: boolean;
  /** Contatore a destra dell'etichetta. */
  badge?: number;
}

interface Props<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (key: T) => void;
  /** `accent` riempie l'indicatore di arancione, `light` di bianco caldo. */
  tone?: 'accent' | 'light';
  className?: string;
  /**
   * Posizione della pillola tenuta dal genitore. Serve quando lo switcher viene
   * smontato al cambio di valore (es. dentro l'header di una lista che cambia
   * `key`): il valore sopravvive e la pillola continua a scivolare.
   */
  progress?: SharedValue<number>;
}

const INSET = 5;

/**
 * Larghezza misurata, legata al `progress` esterno: se lo switcher viene
 * ricreato a metà animazione, parte già misurato e la pillola non sparisce
 * nemmeno per un frame.
 */
const measuredWidths = new WeakMap<object, number>();

/**
 * Switcher segmentato.
 *
 * L'indicatore è un solo elemento che scivola: non ci sono N sfondi che
 * appaiono e scompaiono. La molla gira su UI thread, quindi il movimento resta
 * fluido anche mentre il cambio di tab ricostruisce la lista sotto.
 */
export function SegmentedSwitcher<T extends string>({
  options,
  value,
  onChange,
  tone = 'accent',
  className,
  progress: externalProgress,
}: Props<T>) {
  const [width, setWidth] = useState(() =>
    externalProgress ? (measuredWidths.get(externalProgress) ?? 0) : 0,
  );
  const segmentCount = Math.max(1, options.length);
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.key === value),
  );
  const ownProgress = useSharedValue(activeIndex);
  const progress = externalProgress ?? ownProgress;
  const target = useRef(activeIndex);

  // Lanciata dal tocco, la molla parte subito sul thread UI, senza aspettare
  // il render (a volte pesante) che il cambio di valore provoca.
  const slideTo = useCallback(
    (index: number) => {
      if (target.current === index) return;
      target.current = index;
      progress.value = withSpring(index, slideSpring);
    },
    [progress],
  );

  // Copre i cambi di valore che non passano dal tocco.
  useEffect(() => {
    slideTo(activeIndex);
  }, [activeIndex, slideTo]);

  const segmentWidth = width > 0 ? (width - INSET * 2) / segmentCount : 0;

  const indicator = useAnimatedStyle(() => ({
    width: segmentWidth,
    transform: [{ translateX: progress.value * segmentWidth }],
  }));

  const activeColor = tone === 'accent' ? '#FFFFFF' : palette.background;
  const indicatorColor = tone === 'accent' ? palette.accent : palette.text;

  return (
    <View
      accessibilityRole="tablist"
      onLayout={(event) => {
        const measured = event.nativeEvent.layout.width;
        if (externalProgress) measuredWidths.set(externalProgress, measured);
        setWidth(measured);
      }}
      className={`flex-row rounded-control border border-ink-700 bg-ink-900 p-[5px] ${className ?? ''}`}
    >
      {segmentWidth > 0 ? (
        // Posizione e colore su View normali, sull'Animated.View solo larghezza e
        // transform: NativeWind scarta lo stile statico se misto a quello animato.
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: INSET,
            right: INSET,
            top: INSET,
            bottom: INSET,
            flexDirection: 'row',
          }}
        >
          <Animated.View style={indicator}>
            <View style={{ flex: 1, borderRadius: 14, backgroundColor: indicatorColor }} />
          </Animated.View>
        </View>
      ) : null}

      {options.map((option, index) => (
        <Pressable
          key={option.key}
          accessibilityRole="tab"
          accessibilityLabel={option.label}
          accessibilityState={{ selected: option.key === value }}
          onPress={() => {
            haptics.select();
            if (option.key === value) return;
            slideTo(index);
            onChange(option.key);
          }}
          className="h-11 flex-row items-center justify-center gap-[6px] overflow-hidden px-1"
          style={
            segmentWidth > 0
              ? { width: segmentWidth }
              : // Prima della misura (primo frame) lo sfondo del segmento attivo è statico.
                {
                  flex: 1,
                  borderRadius: 14,
                  backgroundColor: option.key === value ? indicatorColor : undefined,
                }
          }
        >
          <SegmentLabel label={option.label} index={index} progress={progress} activeColor={activeColor} />
          {option.dot ? <View className="h-[7px] w-[7px] rounded-full bg-live" /> : null}
          {option.badge ? (
            <View className="h-[18px] min-w-[18px] items-center justify-center rounded-full bg-white/10 px-1">
              <Animated.Text className="text-[10.5px] font-extrabold text-bone/70">
                {option.badge}
              </Animated.Text>
            </View>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

/**
 * L'etichetta cambia colore seguendo la stessa molla dell'indicatore: quando il
 * pill è a metà strada, anche i due testi sono a metà. Senza questo la scritta
 * "salta" al nuovo colore prima che lo sfondo l'abbia raggiunta.
 */
function SegmentLabel({
  label,
  index,
  progress,
  activeColor,
}: {
  label: string;
  index: number;
  progress: SharedValue<number>;
  activeColor: string;
}) {
  // Tutto nello stile animato: NativeWind scarterebbe le classi di un Animated.Text
  // che riceve anche uno stile animato (font e misure tornerebbero quelli di default).
  const style = useAnimatedStyle(() => {
    const distance = Math.min(1, Math.abs(progress.value - index));
    return {
      maxWidth: '100%',
      flexShrink: 1,
      textAlign: 'center',
      fontSize: 13,
      fontWeight: '800',
      lineHeight: 16,
      color: interpolateColor(distance, [0, 1], [activeColor, 'rgba(244,242,237,0.55)']),
    };
  });

  return (
    <Animated.Text
      numberOfLines={1}
      allowFontScaling={false}
      adjustsFontSizeToFit
      minimumFontScale={0.82}
      style={style}
    >
      {label}
    </Animated.Text>
  );
}
