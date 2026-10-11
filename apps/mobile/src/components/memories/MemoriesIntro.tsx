import { ClipboardList, Users } from 'lucide-react-native';
import React from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { AvatarStack } from '@/components/ui/Avatar';
import { GhostButton } from '@/components/ui/Buttons';
import { daysUntil } from '@/lib/date';
import { MEMORIES_UNLOCK_DAYS, memoriesUnlockLabel } from '@/lib/trip';
import type { HeaderScroll } from '@/lib/useHeaderScroll';
import { palette } from '@/theme/palette';
import type { Trip } from '@/types';

interface Props {
  trip: Trip;
  topPadding: number;
  bottomPadding: number;
  scrollRef: HeaderScroll['scrollRef'];
  onOpenOrganize: () => void;
  onOpenCrew: () => void;
}

/**
 * Tab Memorie di un viaggio futuro, finché mancano più di
 * `MEMORIES_UNLOCK_DAYS` giorni alla partenza.
 *
 * Non c'è ancora niente da raccontare: invece di una griglia vuota la tab
 * introduce il viaggio — quando si aprono i ricordi e cosa fare intanto.
 */
export function MemoriesIntro({
  trip,
  topPadding,
  bottomPadding,
  scrollRef,
  onOpenOrganize,
  onOpenCrew,
}: Props) {
  const missing = daysUntil(trip.startDate);
  const confirmed = trip.crew.filter((member) => member.confirmed);

  return (
    <Animated.ScrollView
      ref={scrollRef}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        paddingTop: topPadding + 14,
        paddingBottom: bottomPadding,
        paddingHorizontal: 18,
        gap: 14,
      }}
    >
      <View className="items-center gap-3 rounded-hero border border-ink-700 bg-ink-900 px-5 py-8">
        <Text className="text-[44px]">🎒</Text>
        <Text className="text-center text-[22px] font-extrabold tracking-tight text-white">
          {`Mancano ${missing} giorni alla partenza`}
        </Text>
        <Text className="text-center text-[14px] font-medium leading-[21px] text-bone/75">
          {`Qui finiranno le foto, i video e il diario della crew. I ricordi si aprono ${MEMORIES_UNLOCK_DAYS} giorni prima di partire, il `}
          <Text className="font-extrabold text-bone">{memoriesUnlockLabel(trip)}</Text>
          {': così il primo sarà quello dei preparativi.'}
        </Text>

        {confirmed.length > 0 ? (
          <View className="mt-1 items-center gap-2">
            <AvatarStack members={confirmed} />
            <Text className="text-[12.5px] font-semibold text-mist">
              {`${confirmed.length} ${confirmed.length === 1 ? 'compagno' : 'compagni'} pronti a partire`}
            </Text>
          </View>
        ) : null}
      </View>

      <Text className="pl-0.5 pt-2 text-[11px] font-extrabold uppercase tracking-[0.9px] text-bone/45">
        Nel frattempo
      </Text>
      <GhostButton
        label="Prepara i documenti"
        icon={<ClipboardList size={16} color={palette.text} strokeWidth={2} />}
        onPress={onOpenOrganize}
      />
      <GhostButton
        label="Conosci la crew"
        icon={<Users size={16} color={palette.text} strokeWidth={2} />}
        onPress={onOpenCrew}
      />
    </Animated.ScrollView>
  );
}
