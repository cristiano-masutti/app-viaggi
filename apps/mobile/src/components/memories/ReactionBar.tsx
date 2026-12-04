import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import type { Memory, ReactionKey } from '@/types';

/** Le quattro reazioni disponibili. Poche e fisse: non è una tastiera emoji. */
export const REACTIONS: ReactionKey[] = ['🔥', '😂', '❤️', '🤯'];

interface Props {
  memory: Pick<Memory, 'reactions' | 'myReaction'>;
  onToggle: (reaction: ReactionKey) => void;
  /** `compact` è la versione sovrapposta alla griglia, `full` quella del viewer. */
  variant?: 'compact' | 'full';
  /** `cream` per le note del diario: chip chiari sulla carta avorio. */
  tone?: 'dark' | 'cream';
}

/**
 * Barra delle reazioni.
 *
 * Una reazione per persona: toccarne un'altra sposta il voto, ritoccare la
 * stessa lo toglie. La logica sta nel reducer, qui c'è solo il tocco.
 */
export function ReactionBar({ memory, onToggle, variant = 'full', tone = 'dark' }: Props) {
  const compact = variant === 'compact';
  const cream = tone === 'cream';

  return (
    <View className={`flex-row items-center ${compact ? 'gap-1.5' : 'gap-2'}`}>
      {REACTIONS.map((reaction) => {
        const count = memory.reactions[reaction] ?? 0;
        const mine = memory.myReaction === reaction;

        return (
          <Pressable
            key={reaction}
            accessibilityRole="button"
            accessibilityLabel={`Reagisci con ${reaction}`}
            accessibilityState={{ selected: mine }}
            onPress={() => {
              haptics.select();
              onToggle(reaction);
            }}
            className={`flex-row items-center gap-1 rounded-chip border ${
              compact ? 'px-2 py-1' : 'px-3 py-2'
            } ${
              mine
                ? 'border-tangerine bg-tangerine/20'
                : cream
                  ? 'border-cream-ink/15 bg-white/60'
                  : 'border-ink-700 bg-ink-900/85'
            }`}
          >
            <Text className={compact ? 'text-[12px]' : 'text-[15px]'}>{reaction}</Text>
            {count > 0 ? (
              <Animated.Text
                layout={LinearTransition.duration(160)}
                className={`font-extrabold ${compact ? 'text-[10.5px]' : 'text-[12.5px]'} ${
                  mine
                    ? cream
                      ? 'text-[#A31219]'
                      : 'text-tangerine-tint'
                    : cream
                      ? 'text-cream-ink/60'
                      : 'text-bone/60'
                }`}
              >
                {count}
              </Animated.Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
