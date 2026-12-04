import { ChevronRight, MessageCircle, Send, Trash2 } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/Avatar';
import { haptics } from '@/lib/haptics';
import { slideSpring } from '@/theme/motion';
import { palette } from '@/theme/palette';
import type { CrewMember, Memory, MemoryComment, ReactionKey } from '@/types';

import { ReactionBar } from './ReactionBar';

const COMMENT_MAX = 280;

interface Props {
  visible: boolean;
  /** Reazioni del ricordo, per la riga di reazione veloce in alto. */
  memory: Pick<Memory, 'reactions' | 'myReaction'> | null;
  onToggleReaction: (reaction: ReactionKey) => void;
  comments: MemoryComment[];
  crewById: Map<string, CrewMember>;
  currentUserId: string;
  onAdd: (text: string) => void;
  onDelete: (commentId: string) => void;
  onClose: () => void;
}

/**
 * Reazioni e commenti di un ricordo, in un pannello che sale dal basso.
 *
 * In alto la reazione veloce, sotto i commenti che scorrono, in fondo il campo
 * per scriverne uno nuovo (resta sopra la tastiera). È un `Modal` nativo e non
 * un bottom sheet: così si apre anche sopra il visore delle foto, che è a sua
 * volta un `Modal`. Si cancellano solo i propri commenti.
 */
export function CommentsModal({
  visible,
  memory,
  onToggleReaction,
  comments,
  crewById,
  currentUserId,
  onAdd,
  onDelete,
  onClose,
}: Props) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState('');
  const listRef = useRef<ScrollView>(null);

  // Ogni apertura riparte con il campo vuoto e il pannello al suo posto.
  const dragY = useSharedValue(0);
  const [panelHeight, setPanelHeight] = useState(0);
  /**
   * Chiuso col trascinamento il pannello è già fuori schermo: se il Modal rifacesse
   * la sua animazione "slide" si vedrebbe una seconda discesa, in ritardo.
   */
  const [instantClose, setInstantClose] = useState(false);
  const closeAfterDrag = () => setInstantClose(true);
  // Si chiude solo dopo il commit di `animationType="none"`: altrimenti il nativo
  // usa ancora "slide" e il pannello scende una seconda volta.
  useEffect(() => {
    if (instantClose && visible) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instantClose]);
  useEffect(() => {
    if (visible) {
      setDraft('');
      setInstantClose(false);
      dragY.value = 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  /*
   * Trascinando la parte alta (lineetta, reazioni, titolo) il pannello segue il
   * dito verso il basso; oltre la soglia, o con uno swipe deciso, si chiude.
   */
  const dragToClose = Gesture.Pan()
    .activeOffsetY(8)
    .failOffsetX([-20, 20])
    .onUpdate((event) => {
      dragY.value = Math.max(0, event.translationY);
    })
    .onEnd((event) => {
      if (event.translationY > 110 || event.velocityY > 900) {
        dragY.value = withTiming(panelHeight || 900, { duration: 180 }, (finished) => {
          if (finished) runOnJS(closeAfterDrag)();
        });
        return;
      }
      dragY.value = withSpring(0, slideSpring);
    });

  // Solo stile animato su Animated.View: NativeWind scarta gli array misti.
  const backdropStyle = useAnimatedStyle(() => ({
    flex: 1,
    opacity: interpolate(dragY.value, [0, panelHeight || 600], [1, 0], Extrapolation.CLAMP),
  }));
  const panelStyle = useAnimatedStyle(() => ({
    height: '75%',
    transform: [{ translateY: dragY.value }],
  }));

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    haptics.confirm();
    onAdd(text);
    setDraft('');
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType={instantClose ? 'none' : 'slide'}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      {/* Dentro un Modal Android i gesti servono una radice propria. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Animated.View style={backdropStyle}>
            <Pressable
              accessibilityLabel="Chiudi commenti"
              onPress={onClose}
              className="flex-1 bg-black/55"
            />
          </Animated.View>

          {/* Altezza fissa: i commenti scorrono dentro il pannello invece di allungarlo. */}
          <Animated.View
            style={panelStyle}
            onLayout={(event) => setPanelHeight(event.nativeEvent.layout.height)}
          >
            <View
              className="flex-1 rounded-t-[28px] border-t border-ink-700 bg-ink-900"
              style={{ paddingBottom: Math.max(insets.bottom, 12) }}
            >
              <GestureDetector gesture={dragToClose}>
                <View>
                  <View className="items-center pb-1 pt-2.5">
                    <View className="h-1 w-11 rounded-full bg-white/20" />
                  </View>

                  {/* 1 · Reazione veloce */}
                  {memory ? (
                    <View className="gap-2.5 border-b border-ink-700 px-5 pb-4 pt-2">
                      <Text className="text-[11px] font-extrabold uppercase tracking-[0.9px] text-bone/45">
                        Reazione veloce
                      </Text>
                      <ReactionBar memory={memory} onToggle={onToggleReaction} />
                    </View>
                  ) : null}

                  {/* 2 · Commenti, scrollabili */}
                  <Text className="px-5 pb-1 pt-4 text-[17px] font-extrabold tracking-tight text-white">
                    {comments.length > 0 ? `Commenti (${comments.length})` : 'Commenti'}
                  </Text>
                </View>
              </GestureDetector>

              <ScrollView
                ref={listRef}
                className="flex-1"
                contentContainerClassName="gap-4 px-5 py-3"
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {comments.length === 0 ? (
                  <Text className="py-6 text-center text-[13.5px] font-semibold text-mist">
                    Ancora nessun commento. Rompi il ghiaccio!
                  </Text>
                ) : (
                  comments.map((comment) => {
                    const author = crewById.get(comment.authorId);
                    const mine = comment.authorId === currentUserId;

                    return (
                      <View key={comment.id} className="flex-row gap-3">
                        <Avatar uri={author?.avatar} name={author?.name ?? 'Crew'} size={32} />
                        <View className="flex-1 gap-1">
                          <View className="flex-row items-center gap-2">
                            <Text numberOfLines={1} className="shrink text-[13px] font-extrabold text-bone">
                              {mine ? 'Tu' : (author?.name ?? 'Crew')}
                            </Text>
                            <Text className="text-[11.5px] font-semibold text-mist">{comment.time}</Text>
                          </View>
                          <Text className="text-[14px] font-medium leading-[20px] text-bone/85">
                            {comment.text}
                          </Text>
                        </View>
                        {mine ? (
                          <Pressable
                            accessibilityLabel="Elimina commento"
                            hitSlop={8}
                            onPress={() => {
                              haptics.warn();
                              onDelete(comment.id);
                            }}
                            className="h-8 w-8 items-center justify-center rounded-full"
                          >
                            <Trash2 size={14} color={palette.textMuted} strokeWidth={2} />
                          </Pressable>
                        ) : null}
                      </View>
                    );
                  })
                )}
              </ScrollView>

              <View className="flex-row items-end gap-2.5 border-t border-ink-700 px-4 pt-3">
                <View className="flex-1 rounded-[18px] border border-ink-700 bg-ink-850 px-4 py-2.5">
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder="Scrivi un commento…"
                    placeholderTextColor={palette.textMuted}
                    multiline
                    maxLength={COMMENT_MAX}
                    className="max-h-[96px] p-0 text-[14.5px] font-medium text-bone"
                  />
                </View>
                <Pressable
                  accessibilityLabel="Invia commento"
                  disabled={!draft.trim()}
                  onPress={send}
                  className={`h-[42px] w-[42px] items-center justify-center rounded-full ${
                    draft.trim() ? 'bg-tangerine' : 'bg-ink-800'
                  }`}
                >
                  <Send size={17} color={draft.trim() ? '#FFFFFF' : palette.textMuted} strokeWidth={2.2} />
                </Pressable>
              </View>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** "Aisha B.: La luce era perfetta…": anteprima dell'ultimo commento. */
export function lastCommentPreview(
  comments: MemoryComment[] | undefined,
  crewById: Map<string, CrewMember>,
  currentUserId: string,
): string | undefined {
  const last = comments?.[comments.length - 1];
  if (!last) return undefined;
  const name = last.authorId === currentUserId ? 'Tu' : (crewById.get(last.authorId)?.name ?? 'Crew');
  return `${name}: ${last.text}`;
}

/**
 * Accesso ai commenti, separato dalle reazioni: una riga a tutta larghezza con
 * conteggio e anteprima dell'ultimo commento, così non si confonde con le emoji.
 */
export function CommentsButton({
  count,
  preview,
  onPress,
  tone = 'dark',
}: {
  count: number;
  /** Ultimo commento già formattato: vedi `lastCommentPreview`. */
  preview?: string;
  onPress: () => void;
  /** `cream` per le note del diario, `dark` per il visore delle foto. */
  tone?: 'dark' | 'cream';
}) {
  const cream = tone === 'cream';

  return (
    <Pressable
      accessibilityLabel={count > 0 ? `Apri i commenti, ${count}` : 'Scrivi un commento'}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      className={`flex-row items-center gap-3 rounded-[16px] border px-3.5 py-2.5 ${
        cream ? 'border-cream-ink/15 bg-white/60' : 'border-white/15 bg-white/10'
      }`}
    >
      <MessageCircle size={18} color={cream ? palette.creamInk : '#FFFFFF'} strokeWidth={2.2} />
      <View className="flex-1 gap-0.5">
        <Text className={`text-[13.5px] font-extrabold ${cream ? 'text-cream-ink' : 'text-white'}`}>
          {count > 0 ? `Commenti (${count})` : 'Commenta'}
        </Text>
        <Text
          numberOfLines={1}
          className={`text-[12.5px] font-semibold ${cream ? 'text-cream-ink/60' : 'text-white/60'}`}
        >
          {preview ?? 'Scrivi tu il primo'}
        </Text>
      </View>
      <ChevronRight
        size={16}
        color={cream ? 'rgba(28,25,23,0.45)' : 'rgba(255,255,255,0.55)'}
        strokeWidth={2.2}
      />
    </Pressable>
  );
}
