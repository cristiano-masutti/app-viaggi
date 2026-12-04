import { LinearGradient } from 'expo-linear-gradient';
import { Check, Lock, Play } from 'lucide-react-native';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { haptics } from '@/lib/haptics';
import { SmartImage } from '@/components/ui/SmartImage';
import type { CrewMember, PhotoMemory, ReactionKey } from '@/types';

import { REACTIONS } from './ReactionBar';

interface Props {
  memory: PhotoMemory;
  author?: CrewMember;
  /** `undefined` fuori dalla selezione; altrimenti se la foto è tra quelle scelte. */
  selected?: boolean;
  onPress: () => void;
  /** Long press: reazione rapida senza aprire il visore. Assente durante la selezione. */
  onQuickReact?: (reaction: ReactionKey) => void;
}

/**
 * Cella della griglia dei ricordi.
 *
 * L'altezza esce da `aspectRatio`, che è un dato del ricordo: la cella occupa
 * lo spazio giusto prima che il file arrivi, quindi la masonry non si riassesta
 * mentre le foto si decodificano.
 */
export function PhotoTile({ memory, author, selected, onPress, onQuickReact }: Props) {
  const totalReactions = Object.values(memory.reactions).reduce((sum, count) => sum + (count ?? 0), 0);

  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      // Long press = 🔥, la reazione più usata: un gesto, zero navigazione.
      onLongPress={
        onQuickReact
          ? () => {
              haptics.select();
              onQuickReact(REACTIONS[0]);
            }
          : undefined
      }
      delayLongPress={320}
      accessibilityRole="button"
      accessibilityLabel={`${selected === undefined ? 'Ricordo' : selected ? 'Foto selezionata' : 'Seleziona foto'} di ${author?.name ?? 'crew'}, ${memory.time}`}
      style={{ aspectRatio: memory.aspectRatio }}
      className="w-full overflow-hidden rounded-[18px] border border-ink-700 bg-ink-800"
    >
      <SmartImage
        uri={memory.uri}
        blurhash={memory.blurhash}
        style={{ position: 'absolute', width: '100%', height: '100%' }}
      />
      <LinearGradient
        colors={['rgba(13,13,17,0.35)', 'transparent', 'rgba(13,13,17,0.75)']}
        locations={[0, 0.4, 1]}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
      />

      {selected !== undefined ? (
        <View className={`absolute right-2.5 top-2.5 h-7 w-7 items-center justify-center rounded-full border border-white/60 ${selected ? 'bg-tangerine' : 'bg-black/60'}`}>
          {selected ? <Check size={16} color="#FFFFFF" strokeWidth={2.5} /> : null}
        </View>
      ) : null}

      {memory.kind === 'video' ? (
        <View className="absolute right-2.5 top-2.5 flex-row items-center gap-1 rounded-chip border border-white/20 bg-ink-950/65 px-2 py-1">
          <Play size={10} color="#FFFFFF" strokeWidth={2.6} fill="#FFFFFF" />
          <Text className="text-[10.5px] font-bold text-white">{memory.durationLabel}</Text>
        </View>
      ) : null}

      {memory.visibility === 'private' ? (
        <View className="absolute left-2.5 top-2.5 h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-ink-950/65">
          <Lock size={12} color="#FFFFFF" strokeWidth={2.4} />
        </View>
      ) : null}

      <View className="absolute bottom-2.5 left-3 right-3 flex-row items-end gap-2">
        <View className="flex-1">
          <Text numberOfLines={1} className="text-[11.5px] font-bold text-white">
            {author?.name ?? 'Crew'}
          </Text>
          <Text numberOfLines={1} className="text-[10.5px] font-semibold text-white/65">
            {memory.time}
          </Text>
        </View>

        {totalReactions > 0 ? (
          <View
            className={`flex-row items-center gap-1 rounded-chip border px-2 py-1 ${
              memory.myReaction ? 'border-tangerine/60 bg-tangerine/25' : 'border-white/15 bg-ink-950/60'
            }`}
          >
            <Text className="text-[11px]">{memory.myReaction ?? REACTIONS[0]}</Text>
            <Text className="text-[10.5px] font-extrabold text-white">{totalReactions}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
