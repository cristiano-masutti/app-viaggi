import { useFocusEffect } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';

import { useAuth } from '@/auth/AuthProvider';
import { HeroTripCard, StandardTripCard } from '@/components/trips/TripCards';
import { DashedPlaceholder } from '@/components/ui/DashedPlaceholder';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { TripCardSkeleton } from '@/components/ui/Skeleton';
import { useHeaderScroll } from '@/lib/useHeaderScroll';
import { useScreenReady } from '@/telemetry/useScreenReady';
import { HUB_SUBTITLES } from '@/lib/trip';
import { TAB_BAR_SPACE } from '@/navigation/FloatingTabBar';
import type { MainTabScreenProps } from '@/navigation/types';
import { useAppActions, useAppState, useProfile, useTripsByStatus } from '@/store/AppStore';
import { slideSpring } from '@/theme/motion';
import { palette } from '@/theme/palette';
import type { Trip, TripStatus } from '@/types';

/** Prototipo: finto primo caricamento, per vedere gli skeleton al posto degli spinner. */
const BOOT_DELAY_MS = 550;

const TAB_ORDER: TripStatus[] = ['ongoing', 'upcoming', 'past'];

/** Le liste hanno lo sfondo pieno: durante la dissolvenza non si vede attraverso. */
const PAGE_BACKGROUND = palette.background;

/**
 * Hub "I Miei Viaggi".
 *
 * L'header è solo informativo: saluto fisso, sottotitolo che segue il tab
 * attivo e la sola icona delle notifiche. Nessun avatar, nessuna scorciatoia al
 * profilo — quello vive solo nella bottom bar.
 *
 * Le tre liste restano montate una sopra l'altra: cambiare tab non ricostruisce
 * niente, sposta solo un valore animato (`position`) che muove la pillola e
 * dissolve le liste sul thread UI. È questo che toglie lo scatto.
 */
export function MyTripsScreen({ navigation }: MainTabScreenProps<'MyTrips'>) {
  const profile = useProfile();
  const [tab, setTab] = useState<TripStatus>('ongoing');
  const [headerHeight, setHeaderHeight] = useState(180);
  const remote = useAuth().mode === 'remote';
  const { tripsStatus } = useAppState();
  const { refreshTrips } = useAppActions();
  const position = useSharedValue(0);
  // Le due liste coinvolte nel cambio: solo loro sono visibili durante la dissolvenza.
  const fromIndex = useSharedValue(0);
  const toIndex = useSharedValue(0);

  // Offset della lista attiva per l'header sfocato. Ogni lista tiene il proprio
  // scroll (nato e morto con il suo ScrollView) e lo copia qui solo se è attiva.
  const headerScrollY = useSharedValue(0);

  const [mockBooting, setMockBooting] = useState(!remote);
  useEffect(() => {
    if (remote) return;
    const timer = setTimeout(() => setMockBooting(false), BOOT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [remote]);
  const booting = remote ? tripsStatus === 'idle' || tripsStatus === 'loading' : mockBooting;
  useScreenReady('MyTrips', !booting);

  // Al ritorno sull'hub (da un viaggio, dal profilo) le card si riallineano al
  // server: nuovi compagni, ricordi degli altri. Il primo ingresso no, lo fa il login.
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedOnce.current) {
        focusedOnce.current = true;
        return;
      }
      if (remote) void refreshTrips();
    }, [refreshTrips, remote]),
  );

  const [pulling, setPulling] = useState(false);
  const pullToRefresh = useCallback(async () => {
    setPulling(true);
    await refreshTrips();
    setPulling(false);
  }, [refreshTrips]);
  // Trascinare in giù riallinea le card al server (solo con il backend reale).
  const onRefresh = useMemo(() => (remote ? () => void pullToRefresh() : undefined), [pullToRefresh, remote]);

  const changeTab = useCallback(
    (next: TripStatus) => {
      const nextIndex = TAB_ORDER.indexOf(next);
      // Prima l'animazione (thread UI), poi lo stato: la molla parte al tocco.
      fromIndex.value = toIndex.value;
      toIndex.value = nextIndex;
      position.value = withSpring(nextIndex, slideSpring);
      setTab(next);
    },
    [fromIndex, position, toIndex],
  );

  const openTrip = useCallback(
    (tripId: string) => navigation.navigate('TripDetail', { tripId }),
    [navigation],
  );

  const createTrip = useCallback(() => navigation.navigate('CreateTrip'), [navigation]);

  const renderItem = useCallback(
    ({ item }: { item: Trip }) =>
      item.status === 'ongoing' ? (
        <HeroTripCard trip={item} onPress={() => openTrip(item.id)} />
      ) : (
        <StandardTripCard trip={item} onPress={() => openTrip(item.id)} />
      ),
    [openTrip],
  );

  return (
    <View className="flex-1 bg-ink-950">
      <ScreenHeader
        title={`Ciao ${profile.firstName} 👋`}
        subtitle={HUB_SUBTITLES[tab]}
        scrollY={headerScrollY}
        onHeight={setHeaderHeight}
      >
        <TripsStatusTabs value={tab} position={position} onChange={changeTab} />
      </ScreenHeader>

      {booting ? (
        <View style={{ paddingTop: headerHeight + 16 }} className="gap-3.5 px-5">
          <TripCardSkeleton hero />
          <TripCardSkeleton />
        </View>
      ) : remote && tripsStatus === 'error' ? (
        <View style={{ paddingTop: headerHeight + 16 }} className="px-5">
          <LoadError onRetry={() => void refreshTrips()} />
        </View>
      ) : (
        <View className="flex-1">
          {TAB_ORDER.map((status, index) => {
            const active = status === tab;

            return (
              <View
                key={status}
                pointerEvents={active ? 'auto' : 'none'}
                accessibilityElementsHidden={!active}
                importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
                style={StyleSheet.absoluteFill}
              >
                <TripsPage
                  status={status}
                  index={index}
                  position={position}
                  fromIndex={fromIndex}
                  toIndex={toIndex}
                  headerHeight={headerHeight}
                  headerScrollY={headerScrollY}
                  renderItem={renderItem}
                  refreshing={pulling}
                  onRefresh={onRefresh}
                  onCreateTrip={createTrip}
                />
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

function ItemSeparator() {
  return <View className="h-3.5" />;
}

/**
 * Una lista per segmento. `memo`: al cambio tab le props non cambiano, quindi
 * React non la ridisegna — l'unico lavoro è la dissolvenza sul thread UI.
 */
const TripsPage = memo(function TripsPage({
  status,
  index,
  position,
  fromIndex,
  toIndex,
  headerHeight,
  headerScrollY,
  renderItem,
  refreshing,
  onRefresh,
  onCreateTrip,
}: {
  status: TripStatus;
  index: number;
  position: SharedValue<number>;
  fromIndex: SharedValue<number>;
  toIndex: SharedValue<number>;
  headerHeight: number;
  headerScrollY: SharedValue<number>;
  renderItem: ({ item }: { item: Trip }) => React.ReactElement;
  refreshing: boolean;
  onRefresh: (() => void) | undefined;
  onCreateTrip: () => void;
}) {
  const trips = useTripsByStatus(status);
  // L'hook vive qui, accanto alla sua FlashList: il ref è sempre collegato a uno
  // ScrollView montato (altrimenti Reanimated avvisa "animatedRef is not initialized").
  const { scrollY, scrollComponent } = useHeaderScroll();

  useAnimatedReaction(
    () => (toIndex.value === index ? scrollY.value : null),
    (offset) => {
      if (offset !== null) headerScrollY.value = offset;
    },
  );

  const contentContainerStyle = useMemo(
    () => ({
      paddingTop: headerHeight + 16,
      paddingBottom: TAB_BAR_SPACE + 16,
      paddingHorizontal: 20,
    }),
    [headerHeight],
  );

  // Dissolvenza senza "buco": delle due liste coinvolte, quella sotto (indice minore)
  // resta piena e solo quella sopra sfuma. Così il fondo scuro non trapela mai.
  // Solo stile animato sull'Animated.View: NativeWind scarta quello statico se misto.
  const pageStyle = useAnimatedStyle(() => {
    const from = fromIndex.value;
    const to = toIndex.value;
    let opacity = 0;

    if (index === from || index === to) {
      const lower = Math.min(from, to);
      const upper = Math.max(from, to);
      opacity =
        index === lower
          ? 1
          : interpolate(position.value, [lower, upper], [0, 1], Extrapolation.CLAMP);
    }

    return { flex: 1, backgroundColor: PAGE_BACKGROUND, opacity };
  });

  return (
    <Animated.View style={pageStyle}>
      <FlashList
        data={trips}
        // La chiave di tipo tiene separati i pool di riciclo: una cella Hero non
        // viene mai riusata come card compatta (e viceversa).
        getItemType={(item) => item.status}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        renderScrollComponent={scrollComponent}
        showsVerticalScrollIndicator={false}
        refreshing={refreshing}
        onRefresh={onRefresh}
        progressViewOffset={headerHeight}
        contentContainerStyle={contentContainerStyle}
        ItemSeparatorComponent={ItemSeparator}
        ListEmptyComponent={<EmptyTrips tab={status} />}
        ListFooterComponent={
          // Unico punto d'ingresso alla creazione, e solo tra i viaggi futuri.
          status === 'upcoming' ? (
            <DashedPlaceholder
              emoji="🗺️"
              title="Pianifica Nuovo Viaggio"
              hint="Date, coordinatore e prima crew"
              className="mt-3.5"
              onPress={onCreateTrip}
            />
          ) : null
        }
      />
    </Animated.View>
  );
});

const TAB_ITEMS: Array<{ key: TripStatus; accessibilityLabel: string; label: string }> = [
  { key: 'ongoing', accessibilityLabel: 'Viaggio in Corso', label: "Viaggio\nin Corso" },
  { key: 'upcoming', accessibilityLabel: 'Viaggi Futuri', label: "Viaggi\nFuturi" },
  { key: 'past', accessibilityLabel: 'Viaggi Passati', label: "Viaggi\nPassati" },
];

function TripsStatusTabs({
  value,
  position,
  onChange,
}: {
  value: TripStatus;
  position: SharedValue<number>;
  onChange: (tab: TripStatus) => void;
}) {
  const [rowWidth, setRowWidth] = useState(0);
  const segmentWidth = rowWidth / TAB_ITEMS.length;
  const sliding = segmentWidth > 0;

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: position.value * segmentWidth }],
  }));

  return (
    <View
      accessibilityRole="tablist"
      className="h-[54px] flex-row overflow-hidden rounded-control border border-ink-700 bg-ink-900"
    >
      <View className="flex-1 flex-row" onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}>
        {sliding ? (
          // NativeWind avvolge anche gli Animated.View e scarta lo stile statico se è in
          // array con quello animato: posizione e misure stanno su View normali,
          // l'Animated.View riceve solo il transform.
          <View
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row' }}
          >
            <Animated.View style={pillStyle}>
              {/* Stesso box del segmento (p-1 + pillola p-1.5): il testo invisibile dà l'altezza esatta. */}
              <View style={{ flex: 1, width: segmentWidth, padding: 4, justifyContent: 'center' }}>
                <View className="w-full rounded-[12px] p-1.5" style={{ backgroundColor: palette.accent }}>
                  <Text
                    numberOfLines={2}
                    allowFontScaling={false}
                    className="text-center text-[12px] font-extrabold leading-[14px]"
                    style={{ opacity: 0 }}
                  >
                    {TAB_ITEMS[0].label}
                  </Text>
                </View>
              </View>
            </Animated.View>
          </View>
        ) : null}

        {TAB_ITEMS.map((item) => {
          const active = value === item.key;

          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityLabel={item.accessibilityLabel}
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (!active) onChange(item.key);
              }}
              className="flex-1 items-center justify-center p-1"
            >
              <View
                className="w-full rounded-[12px] p-1.5"
                // Prima della misura (primo frame) lo sfondo resta statico come prima.
                style={!sliding && active ? { backgroundColor: palette.accent } : undefined}
              >
                <Text
                  numberOfLines={2}
                  allowFontScaling={false}
                  className="text-center text-[12px] font-extrabold leading-[14px]"
                  style={{ color: active ? '#FFFFFF' : 'rgba(244,242,237,0.82)' }}
                >
                  {item.label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Il primo caricamento non è riuscito (rete, server giù): si può riprovare. */
function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <View className="items-center gap-3 rounded-card border border-dashed border-ink-700 px-5 py-10">
      <Text className="text-[15px] font-extrabold tracking-tight text-bone">Viaggi non caricati</Text>
      <Text className="text-center text-[12.5px] font-semibold leading-[18px] text-mist">
        Controlla la connessione e riprova.
      </Text>
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel="Riprova a caricare i viaggi"
        className="mt-1 h-[42px] items-center justify-center rounded-[14px] bg-tangerine px-5"
      >
        <Text className="text-[13.5px] font-extrabold tracking-tight text-white">Riprova</Text>
      </Pressable>
    </View>
  );
}

/** Stato vuoto per segmento: dice cosa manca, non solo che non c'è niente. */
function EmptyTrips({ tab }: { tab: TripStatus }) {
  const copy: Record<TripStatus, { title: string; hint: string }> = {
    ongoing: {
      title: 'Nessun viaggio in corso',
      hint: 'Quando si parte, il viaggio compare qui con il countdown dei giorni.',
    },
    upcoming: {
      title: 'Nessun viaggio in programma',
      hint: 'Pianificane uno qui sotto: bastano destinazione e date.',
    },
    past: {
      title: 'Nessun viaggio concluso',
      hint: 'Le foto e le note dei viaggi finiti restano qui per sempre.',
    },
  };

  return (
    <View className="items-center gap-2 rounded-card border border-dashed border-ink-700 px-5 py-10">
      <Text className="text-[15px] font-extrabold tracking-tight text-bone">{copy[tab].title}</Text>
      <Text className="text-center text-[12.5px] font-semibold leading-[18px] text-mist">
        {copy[tab].hint}
      </Text>
    </View>
  );
}
