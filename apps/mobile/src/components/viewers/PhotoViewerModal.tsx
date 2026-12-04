import { LinearGradient } from 'expo-linear-gradient';
import { Check, Download, Lock, Trash2, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { FlatList, Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { CommentsButton } from '@/components/memories/CommentsModal';
import { ReactionBar } from '@/components/memories/ReactionBar';
import { haptics } from '@/lib/haptics';
import { saveMemoryToLibrary, shareMemoryToInstagram, type MediaResult } from '@/lib/memoryMedia';
import { useFileUrlResolver } from '@/store/AppStore';
import { SCREEN_TOP_GAP } from '@/theme/layout';
import { slideSpring } from '@/theme/motion';
import { palette } from '@/theme/palette';
import type { CrewMember, PhotoMemory, ReactionKey } from '@/types';

import { ZoomableImage } from './ZoomableImage';

interface Props {
  memory: PhotoMemory | null;
  /**
   * Il rullino: le foto tra cui si scorre, nell'ordine della griglia da cui si
   * è aperto il visore. Se manca si vede solo `memory`.
   */
  photos?: PhotoMemory[];
  /** Swipe arrivato su un'altra foto del rullino. */
  onChangePhoto?: (memoryId: string) => void;
  author?: CrewMember;
  dayLabel?: string;
  /** Solo chi ha caricato il ricordo può eliminarlo. */
  canDelete?: boolean;
  onToggleReaction: (reaction: ReactionKey) => void;
  onDelete?: () => void;
  onOpenComments?: () => void;
  /** Anteprima dell'ultimo commento: vedi `lastCommentPreview`. */
  commentsPreview?: string;
  onClose: () => void;
  /**
   * Modale dei commenti: va montata *dentro* questo Modal, altrimenti iOS non
   * riesce a presentarla sopra il visore già aperto.
   */
  children?: React.ReactNode;
}

/**
 * Visore a tutto schermo di un ricordo.
 *
 * Sopra e sotto la foto restano solo le informazioni che servono lì — chi l'ha
 * scattata, quando, le reazioni. Tutto il resto è nero: la foto è il contenuto,
 * non un elemento dentro una schermata.
 */
export function PhotoViewerModal({
  memory,
  photos,
  onChangePhoto,
  author,
  dayLabel,
  canDelete = false,
  onToggleReaction,
  onDelete,
  onOpenComments,
  commentsPreview,
  onClose,
  children,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [pageHeight, setPageHeight] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const listRef = useRef<FlatList<PhotoMemory>>(null);

  const roll = memory ? (photos?.some((photo) => photo.id === memory.id) ? photos : [memory]) : [];
  const index = memory
    ? Math.max(
        0,
        roll.findIndex((photo) => photo.id === memory.id),
      )
    : 0;

  /** L'ultima foto scelta dallo swipe: quella la lista la mostra già, non va riposizionata. */
  const swipedTo = useRef<string | null>(null);

  // La foto corrente cambiata da fuori (es. eliminata, si passa alla vicina): la lista la segue.
  useEffect(() => {
    if (!memory || !pageHeight) return;
    if (memory.id === swipedTo.current) return;
    listRef.current?.scrollToOffset({ offset: index * width, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memory?.id, pageHeight, width]);

  const onZoomChange = useCallback((next: boolean) => setZoomed(next), []);

  /*
   * Swipe verticali, come nella galleria del telefono:
   * giù chiude (la foto segue il dito e lo sfondo sfuma), su apre i commenti.
   * Gli swipe di lato restano al rullino; da ingrandita la foto non si chiude.
   */
  const dragY = useSharedValue(0);
  useEffect(() => {
    if (memory) dragY.value = 0;
    else swipedTo.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!memory]);

  const verticalSwipe = Gesture.Pan()
    .enabled(!zoomed)
    .activeOffsetY([-14, 14])
    .failOffsetX([-14, 14])
    .onUpdate((event) => {
      // Verso l'alto la foto fa resistenza: è un invito, non uno spostamento.
      dragY.value = event.translationY > 0 ? event.translationY : event.translationY * 0.35;
    })
    .onEnd((event) => {
      if (event.translationY > 120 || event.velocityY > 900) {
        runOnJS(haptics.tap)();
        dragY.value = withTiming(pageHeight || 800, { duration: 180 }, (finished) => {
          if (finished) runOnJS(onClose)();
        });
        return;
      }
      if (onOpenComments && (event.translationY < -70 || event.velocityY < -900)) {
        runOnJS(haptics.tap)();
        runOnJS(onOpenComments)();
      }
      dragY.value = withSpring(0, slideSpring);
    });

  // Tutto dentro lo stile animato: un array con stili statici + animati su
  // Animated.View veniva perso (NativeWind), e lo sfondo nero spariva.
  const backdropStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#000000',
    opacity: interpolate(dragY.value, [0, 400], [1, 0.2], Extrapolation.CLAMP),
  }));
  const chromeStyle = useAnimatedStyle(() => ({
    zIndex: 10,
    opacity: interpolate(dragY.value, [0, 120], [1, 0], Extrapolation.CLAMP),
  }));
  const rollStyle = useAnimatedStyle(() => ({
    flex: 1,
    transform: [
      { translateY: dragY.value },
      { scale: interpolate(dragY.value, [0, 500], [1, 0.85], Extrapolation.CLAMP) },
    ],
  }));
  const resolveFileUrl = useFileUrlResolver();
  const [busy, setBusy] = useState<'download' | 'instagram' | null>(null);
  const [saved, setSaved] = useState(false);
  // Il toast dell'app vive sotto il Modal: l'esito si dice qui, sotto i bottoni.
  const [notice, setNotice] = useState<string | null>(null);

  // Un'altra foto riparte pulita.
  useEffect(() => {
    setSaved(false);
    setNotice(null);
    setZoomed(false);
  }, [memory?.id]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2200);
    return () => clearTimeout(timer);
  }, [notice]);

  const run = async (action: 'download' | 'instagram') => {
    if (!memory || busy) return;
    haptics.tap();
    setBusy(action);
    const result =
      action === 'download'
        ? await saveMemoryToLibrary(memory, resolveFileUrl)
        : await shareMemoryToInstagram(memory, resolveFileUrl);
    setBusy(null);
    if (result === 'saved') {
      haptics.confirm();
      setSaved(true);
    }
    if (result !== 'shared' && result !== 'saved') haptics.warn();
    setNotice(NOTICES[result]);
  };

  return (
    <Modal visible={!!memory} animationType="fade" transparent statusBarTranslucent onRequestClose={onClose}>
      {/* Dentro un Modal Android i gesti servono una radice propria. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View pointerEvents="none" style={backdropStyle} />
        <SafeAreaView className="flex-1" edges={['bottom']}>
          {memory ? (
            <>
              <Animated.View style={chromeStyle}>
                <View
                  className="z-10 flex-row items-center gap-3 px-[18px] pb-3"
                  style={{ paddingTop: insets.top + SCREEN_TOP_GAP }}
                >
                  <Pressable
                    onPress={() => {
                      haptics.tap();
                      onClose();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Chiudi foto"
                    className="h-[42px] w-[42px] items-center justify-center rounded-[14px] border border-white/15 bg-white/10"
                  >
                    <X size={18} color="#FFFFFF" strokeWidth={2.2} />
                  </Pressable>

                  <View className="flex-1 gap-0.5">
                    <Text numberOfLines={1} className="text-[15px] font-extrabold tracking-tight text-white">
                      {author?.name ?? 'Crew'}
                    </Text>
                    <Text numberOfLines={1} className="text-[11.5px] font-semibold text-white/55">
                      {[dayLabel, memory.time].filter(Boolean).join(' • ')}
                    </Text>
                  </View>

                  {memory.visibility === 'private' ? (
                    <View className="flex-row items-center gap-1.5 rounded-chip border border-white/15 bg-white/10 px-3 py-1.5">
                      <Lock size={12} color="#FFFFFF" strokeWidth={2.2} />
                      <Text className="text-[11px] font-extrabold text-white">Privata</Text>
                    </View>
                  ) : null}
                </View>
              </Animated.View>

              {/* Il rullino: una pagina per foto, si scorre di lato come nella galleria. */}
              <GestureDetector gesture={verticalSwipe}>
                <Animated.View
                  style={rollStyle}
                  onLayout={(event) => setPageHeight(event.nativeEvent.layout.height)}
                >
                  {pageHeight ? (
                    <FlatList
                      ref={listRef}
                      data={roll}
                      keyExtractor={(item) => item.id}
                      horizontal
                      pagingEnabled
                      // Da ingrandita la foto si sposta col dito: niente cambio di pagina.
                      scrollEnabled={!zoomed && roll.length > 1}
                      showsHorizontalScrollIndicator={false}
                      initialScrollIndex={index}
                      getItemLayout={(_, itemIndex) => ({
                        length: width,
                        offset: width * itemIndex,
                        index: itemIndex,
                      })}
                      windowSize={3}
                      initialNumToRender={1}
                      maxToRenderPerBatch={2}
                      // La foto cambia appena la nuova supera metà schermo, non a scorrimento
                      // finito: autore, didascalia, reazioni e commenti seguono il dito.
                      scrollEventThrottle={16}
                      onScroll={(event) => {
                        const next = roll[Math.round(event.nativeEvent.contentOffset.x / width)];
                        if (next && next.id !== memory.id && next.id !== swipedTo.current) {
                          swipedTo.current = next.id;
                          haptics.select();
                          onChangePhoto?.(next.id);
                        }
                      }}
                      renderItem={({ item }) => (
                        <View style={{ width, height: pageHeight }}>
                          <ZoomableImage
                            uri={item.uri}
                            blurhash={item.blurhash}
                            onSingleTap={onClose}
                            onZoomChange={item.id === memory.id ? onZoomChange : undefined}
                          />
                        </View>
                      )}
                    />
                  ) : null}
                  {roll.length > 1 ? (
                    <View
                      pointerEvents="none"
                      className="absolute bottom-3 self-center rounded-chip border border-white/15 bg-black/55 px-3 py-1"
                    >
                      <Text className="text-[11.5px] font-extrabold text-white">
                        {index + 1} / {roll.length}
                      </Text>
                    </View>
                  ) : null}
                </Animated.View>
              </GestureDetector>

              <Animated.View style={chromeStyle}>
                <View className="gap-3 px-[18px] pb-2 pt-3">
                  {memory.caption ? (
                    <Text className="text-[14.5px] font-semibold leading-[21px] text-white/85">
                      {memory.caption}
                    </Text>
                  ) : null}

                  <View className="flex-row items-center justify-between gap-3">
                    <View className="flex-1 flex-row flex-wrap items-center gap-2">
                      <ReactionBar memory={memory} onToggle={onToggleReaction} />
                    </View>
                    {canDelete && onDelete ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Elimina ricordo"
                        onPress={() => {
                          haptics.warn();
                          onDelete();
                        }}
                        className="h-10 w-10 items-center justify-center rounded-[13px] border border-danger/30 bg-danger/15"
                      >
                        <Trash2 size={16} color={palette.danger} strokeWidth={2} />
                      </Pressable>
                    ) : null}
                  </View>

                  <View className="flex-row gap-2.5">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={memory.kind === 'video' ? 'Scarica video' : 'Scarica foto'}
                      accessibilityState={{ busy: busy === 'download', disabled: !!busy }}
                      disabled={!!busy}
                      onPress={() => void run('download')}
                      className="h-11 flex-1 flex-row items-center justify-center gap-2 rounded-[14px] border border-white/15 bg-white/10"
                    >
                      {busy === 'download' ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : saved ? (
                        <Check size={16} color="#FFFFFF" strokeWidth={2.6} />
                      ) : (
                        <Download size={16} color="#FFFFFF" strokeWidth={2.4} />
                      )}
                      <Text className="text-[13.5px] font-extrabold text-white">
                        {saved ? 'Salvata' : 'Scarica'}
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Condividi su Instagram"
                      accessibilityState={{ busy: busy === 'instagram', disabled: !!busy }}
                      disabled={!!busy}
                      onPress={() => void run('instagram')}
                      className="h-11 flex-1 overflow-hidden rounded-[14px]"
                    >
                      <LinearGradient
                        colors={['#F58529', '#DD2A7B', '#8134AF']}
                        start={{ x: 0, y: 1 }}
                        end={{ x: 1, y: 0 }}
                        style={{
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 8,
                        }}
                      >
                        {busy === 'instagram' ? (
                          <ActivityIndicator color="#FFFFFF" size="small" />
                        ) : (
                          <InstagramGlyph />
                        )}
                        <Text className="text-[13.5px] font-extrabold text-white">Instagram</Text>
                      </LinearGradient>
                    </Pressable>
                  </View>

                  {notice ? (
                    <Text
                      accessibilityLiveRegion="polite"
                      className="text-center text-[12px] font-semibold text-white/70"
                    >
                      {notice}
                    </Text>
                  ) : null}

                  {/* Commenti su una riga a sé: non si confondono con le reazioni. */}
                  {onOpenComments ? (
                    <CommentsButton
                      count={memory.comments?.length ?? 0}
                      preview={commentsPreview}
                      onPress={onOpenComments}
                    />
                  ) : null}
                </View>
              </Animated.View>
            </>
          ) : null}
        </SafeAreaView>
        {children}
      </GestureHandlerRootView>
    </Modal>
  );
}

const NOTICES: Record<MediaResult, string | null> = {
  saved: 'Salvata nella galleria del telefono',
  shared: null,
  denied: 'Serve il permesso alla galleria: attivalo dalle impostazioni',
  unsupported: 'Non disponibile su questo dispositivo',
  failed: 'Non è riuscito, riprova',
};

/** Logo ufficiale di Instagram (tracciato da simple-icons): lucide non porta più i marchi. */
function InstagramGlyph() {
  return (
    <Svg width={17} height={17} viewBox="0 0 24 24">
      <Path
        fill="#FFFFFF"
        d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"
      />
    </Svg>
  );
}
