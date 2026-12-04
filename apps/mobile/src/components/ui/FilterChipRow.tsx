import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import { slideSpring } from '@/theme/motion';
import { palette } from '@/theme/palette';
import { Avatar } from './Avatar';

export interface FilterChip {
  key: string;
  label: string;
  /** Avatar del compagno: la riga "Crew" mostra le facce, non solo i nomi. */
  avatar?: string;
  /** Usato come iniziale quando l'avatar non c'è. */
  avatarName?: string;
}

interface Props {
  chips: FilterChip[];
  value: string;
  onChange: (key: string) => void;
  /** Etichetta letta dagli screen reader per la riga intera. */
  accessibilityLabel: string;
  contentClassName?: string;
}

type ChipLayout = { x: number; width: number };

const CHIP_HEIGHT = 38;
const CHIP_RADIUS = 999;

/**
 * Riga di filtri orizzontale.
 *
 * Due righe di queste si combinano nella tab Memorie (tappa × crew): sono
 * filtri, non navigazione, quindi restano sempre visibili e il feedback è una
 * `selectionAsync` leggera — non l'impatto dei bottoni primari.
 *
 * Il chip attivo è una pillola rossa che scivola (e cambia larghezza) verso il
 * nuovo filtro. Tre strati, così lo stile resta identico: sotto gli sfondi
 * grigi dei chip, in mezzo la pillola, sopra testi e avatar.
 */
export function FilterChipRow({ chips, value, onChange, accessibilityLabel, contentClassName }: Props) {
  const [layouts, setLayouts] = useState<Record<string, ChipLayout>>({});
  const pillX = useSharedValue(0);
  const pillWidth = useSharedValue(0);
  const target = useRef<ChipLayout | null>(null);

  const moveTo = useCallback(
    (layout: ChipLayout | undefined) => {
      if (!layout) return;
      const previous = target.current;
      if (previous && previous.x === layout.x && previous.width === layout.width) return;
      target.current = layout;

      // Prima misura: la pillola compare già al suo posto, senza scivolare.
      if (!previous) {
        pillX.value = layout.x;
        pillWidth.value = layout.width;
        return;
      }
      pillX.value = withSpring(layout.x, slideSpring);
      pillWidth.value = withSpring(layout.width, slideSpring);
    },
    [pillWidth, pillX],
  );

  // Segue il chip attivo anche quando si allarga (testo in grassetto) o il valore
  // cambia da fuori.
  const activeLayout = layouts[value];
  useEffect(() => {
    moveTo(activeLayout);
  }, [activeLayout, moveTo]);

  const onChipLayout = useCallback((key: string, event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    setLayouts((previous) => {
      const current = previous[key];
      if (current && current.x === x && current.width === width) return previous;
      return { ...previous, [key]: { x, width } };
    });
  }, []);

  // Solo stile animato sull'Animated.View: NativeWind scarta lo stile statico se misto.
  const pillStyle = useAnimatedStyle(() => ({
    width: pillWidth.value,
    transform: [{ translateX: pillX.value }],
  }));

  const sliding = !!activeLayout;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={accessibilityLabel}
      // Il tocco su un chip non deve aspettare la fine dell'inerzia dello scroll.
      keyboardShouldPersistTaps="handled"
      contentContainerClassName={`gap-2 pr-4 ${contentClassName ?? ''}`}
    >
      {sliding ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: CHIP_HEIGHT }}
        >
          {/* Strato 1: lo sfondo grigio di ogni chip, identico a quello di prima. */}
          {chips.map((chip) => {
            const layout = layouts[chip.key];
            if (!layout) return null;
            return (
              <View
                key={chip.key}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: layout.x,
                  width: layout.width,
                  height: CHIP_HEIGHT,
                  borderRadius: CHIP_RADIUS,
                  borderWidth: 1,
                  borderColor: palette.border,
                  backgroundColor: palette.surface,
                }}
              />
            );
          })}

          {/* Strato 2: la pillola rossa che scivola. */}
          <View style={{ position: 'absolute', top: 0, left: 0, height: CHIP_HEIGHT, flexDirection: 'row' }}>
            <Animated.View style={pillStyle}>
              <View style={{ flex: 1, borderRadius: CHIP_RADIUS, backgroundColor: palette.accent }} />
            </Animated.View>
          </View>
        </View>
      ) : null}

      {/* Strato 3: contenuto dei chip. Prima della misura usano lo sfondo di sempre. */}
      {chips.map((chip) => {
        const active = chip.key === value;
        const background = sliding
          ? 'border-transparent'
          : active
            ? 'border-tangerine bg-tangerine'
            : 'border-ink-700 bg-ink-900';

        return (
          <Pressable
            key={chip.key}
            accessibilityRole="button"
            accessibilityLabel={chip.label}
            accessibilityState={{ selected: active }}
            onLayout={(event) => onChipLayout(chip.key, event)}
            onPress={() => {
              haptics.select();
              // La pillola parte subito, senza aspettare il render del nuovo filtro.
              moveTo(layouts[chip.key]);
              onChange(chip.key);
            }}
            className={`h-[38px] flex-row items-center gap-2 rounded-chip border px-3.5 ${background}`}
          >
            {chip.avatar || chip.avatarName ? (
              <View className={active ? 'opacity-100' : 'opacity-80'}>
                <Avatar uri={chip.avatar} name={chip.avatarName ?? chip.label} size={22} />
              </View>
            ) : null}
            <Text
              numberOfLines={1}
              className={`text-[13px] ${active ? 'font-extrabold text-white' : 'font-bold text-bone/60'}`}
            >
              {chip.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
