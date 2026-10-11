import { MessageCircle } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Linking, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { CallButton, SoftActionButton } from '@/components/ui/Buttons';
import { SectionHeader } from '@/components/ui/Card';
import { crewLabel } from '@/lib/trip';
import type { HeaderScroll } from '@/lib/useHeaderScroll';
import { palette } from '@/theme/palette';
import type { CrewMember, Trip } from '@/types';

interface Props {
  trip: Trip;
  currentUserId: string;
  /** La propria bio arriva dal profilo: modificata lì, aggiornata subito anche qui. */
  currentUserBio: string;
  topPadding: number;
  bottomPadding: number;
  scrollRef: HeaderScroll['scrollRef'];
}

/**
 * Tab "Crew": con chi si viaggia.
 *
 * Prima il coordinatore, poi te, poi gli altri; in fondo chi non ha ancora
 * accettato l'invito. Ogni compagno ha la sua bio e, se ha confermato, i due
 * contatti che servono davvero in viaggio: chiamata e WhatsApp.
 */
export function CrewTab({
  trip,
  currentUserId,
  currentUserBio,
  topPadding,
  bottomPadding,
  scrollRef,
}: Props) {
  const members = useMemo(() => {
    const rank = (member: CrewMember) => {
      if (member.role === 'coordinator') return 0;
      if (member.id === currentUserId) return 1;
      return member.confirmed ? 2 : 3;
    };
    // `sort` è stabile: a parità di gruppo resta l'ordine del viaggio.
    return [...trip.crew].sort((a, b) => rank(a) - rank(b));
  }, [currentUserId, trip.crew]);

  return (
    <Animated.ScrollView
      ref={scrollRef}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        paddingTop: topPadding + 14,
        paddingBottom: bottomPadding,
        paddingHorizontal: 18,
        gap: 12,
      }}
    >
      <SectionHeader title="La crew" hint={crewLabel(trip)} accent />

      {members.map((member) => (
        <CrewCard
          key={member.id}
          member={member}
          isMe={member.id === currentUserId}
          bio={member.id === currentUserId ? currentUserBio : member.bio}
        />
      ))}
    </Animated.ScrollView>
  );
}

function CrewCard({ member, isMe, bio }: { member: CrewMember; isMe: boolean; bio?: string }) {
  const pending = !member.confirmed;
  const phone = !isMe && !pending ? member.phone : undefined;

  return (
    <View
      className={`gap-3 rounded-card border bg-ink-900 p-4 ${isMe ? 'border-tangerine/45' : 'border-ink-700'} ${
        pending ? 'opacity-70' : ''
      }`}
    >
      <View className="flex-row items-center gap-3">
        <Avatar uri={member.avatar} name={member.name} size={48} />
        <View className="flex-1 gap-0.5">
          <Text numberOfLines={1} className="text-[16px] font-extrabold tracking-tight text-white">
            {isMe ? `${member.name} · Tu` : member.name}
          </Text>
          <Text numberOfLines={1} className="text-[12.5px] font-semibold text-mist">
            {member.handle}
          </Text>
        </View>
        {member.role === 'coordinator' ? (
          <Badge label="Coordinatore" tone="accent" />
        ) : pending ? (
          <Badge label="Invito in attesa" tone="neutral" />
        ) : null}
      </View>

      {bio ? (
        <Text className="text-[14px] font-medium leading-[21px] text-bone/85">{bio}</Text>
      ) : (
        <Text className="text-[13px] font-semibold italic text-bone/40">
          {pending ? 'La bio comparirà quando avrà accettato l’invito.' : 'Nessuna bio, per ora.'}
        </Text>
      )}

      {phone ? (
        <View className="flex-row gap-2.5">
          <CallButton label="Chiama" phone={phone} className="flex-1" />
          <SoftActionButton
            label="WhatsApp"
            className="flex-1"
            icon={<MessageCircle size={15} color={palette.text} strokeWidth={2} />}
            onPress={() => {
              const digits = phone.replace(/[^\d]/g, '');
              // Senza l'app installata si apre WhatsApp Web.
              Linking.openURL(`whatsapp://send?phone=${digits}`).catch(() => {
                void Linking.openURL(`https://wa.me/${digits}`);
              });
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
