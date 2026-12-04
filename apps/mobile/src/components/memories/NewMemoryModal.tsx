import * as ImagePicker from 'expo-image-picker';
import { Camera, Lock, NotebookPen, Users, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/ui/Buttons';
import { FilterChipRow } from '@/components/ui/FilterChipRow';
import { SmartImage } from '@/components/ui/SmartImage';
import { haptics } from '@/lib/haptics';
import { photoExtension } from '@/lib/photoActions';
import { palette } from '@/theme/palette';
import type { DayId, MemoryAsset, MemoryVisibility, NewMemoryDraft, NoteMood, Trip } from '@/types';

interface Props {
  visible: boolean;
  trip: Trip;
  /** Giorno preselezionato: quello corrente per un viaggio live, G1 altrimenti. */
  defaultDayId: DayId;
  onClose: () => void;
  /** Foto già scelte altrove (condivisione da un'altra app): salta il passo "che tipo di ricordo". */
  initialAssets?: MemoryAsset[];
  /** Risolve `true` se il ricordo è stato salvato; la modale resta aperta altrimenti. */
  onSave: (draft: NewMemoryDraft) => Promise<boolean | void>;
}

const MOODS: NoteMood[] = ['😂 Aneddoto', '📍 Posto', '💭 Pensiero'];

const NOTE_MAX = 280;
const CAPTION_MAX = 90;

/**
 * Modale "Nuovo Ricordo".
 *
 * Tre decisioni in fila, sempre nello stesso ordine: **a quale giorno**
 * appartiene (obbligatorio: senza tappa il ricordo non è filtrabile da nessuno),
 * **che cosa** è (foto/video o nota) e **chi può vederlo**. È l'unico punto
 * d'ingresso per aggiungere contenuti a un viaggio.
 */
export function NewMemoryModal({ visible, trip, defaultDayId, initialAssets, onClose, onSave }: Props) {
  const insets = useSafeAreaInsets();
  const [dayId, setDayId] = useState<DayId>(defaultDayId);
  const [format, setFormat] = useState<'media' | 'note'>('media');
  const [visibility, setVisibility] = useState<MemoryVisibility>('crew');
  const [mood, setMood] = useState<NoteMood>(MOODS[0]);
  const [text, setText] = useState('');
  const [assets, setAssets] = useState<MemoryAsset[]>([]);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);

  // Ogni apertura riparte pulita: nessuna bozza fantasma della volta prima.
  useEffect(() => {
    if (!visible) return;
    setDayId(defaultDayId);
    setFormat('media');
    setVisibility('crew');
    setMood(MOODS[0]);
    setText('');
    setAssets(initialAssets ?? []);
  }, [defaultDayId, initialAssets, visible]);

  const dayChips = useMemo(
    () => trip.days.map((day) => ({ key: day.id, label: `${day.label} · ${day.date}` })),
    [trip.days],
  );

  const pickMedia = async () => {
    if (working.current) return;
    haptics.tap();
    working.current = true;
    setBusy(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permesso negato', 'Consenti l’accesso alle foto per caricare un ricordo.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        quality: 0.9,
      });
      if (result.canceled) return;
      const picked = result.assets.map((asset): MemoryAsset => {
        const seconds = Math.round((asset.duration ?? 0) / 1000);
        return {
          uri: asset.uri,
          aspectRatio: asset.width > 0 && asset.height > 0 ? asset.width / asset.height : 1,
          extension: photoExtension(asset.mimeType),
          durationLabel:
            asset.type === 'video' ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : undefined,
        };
      });
      setAssets((current) => [...current, ...picked.filter(({ uri }) => !current.some((item) => item.uri === uri))]);
    } catch {
      Alert.alert('Galleria non disponibile', 'Non è stato possibile scegliere le foto.');
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const canSave = format === 'media' ? assets.length > 0 : text.trim().length > 2;
  const close = () => {
    if (!working.current) onClose();
  };
  const save = async () => {
    if (working.current || !canSave) return;
    working.current = true;
    setBusy(true);
    const base = { dayId, visibility, mood, text: text.trim() };
    try {
      await onSave(format === 'media' ? { ...base, format, assets } : { ...base, format });
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  return (
    <FullScreenSheet visible={visible} onClose={close}>
      <View className="flex-row items-center gap-3 px-[18px] pb-3" style={{ paddingTop: insets.top + 10 }}>
        <Pressable
          onPress={() => {
            haptics.tap();
            close();
          }}
          accessibilityRole="button"
          accessibilityLabel="Chiudi"
          className="h-[42px] w-[42px] items-center justify-center rounded-[14px] border border-ink-700 bg-ink-900"
        >
          <X size={18} color={palette.text} strokeWidth={2.2} />
        </Pressable>
        <Text className="flex-1 text-[19px] font-extrabold tracking-tight text-bone">Nuovo Ricordo</Text>
      </View>

      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerClassName="gap-[22px] px-[18px] pb-8 pt-3"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* 1 · Giorno — obbligatorio */}
          <View className="gap-2.5">
            <StepLabel step={1} text="A quale giorno lo associ?" />
            <FilterChipRow
              chips={dayChips}
              value={dayId}
              onChange={setDayId}
              accessibilityLabel="Scegli il giorno del ricordo"
            />
          </View>

          {/* 2 · Formato */}
          {!initialAssets ? <View className="gap-2.5">
            <StepLabel step={2} text="Che tipo di ricordo?" />
            <View className="flex-row gap-2.5">
              <FormatCard
                active={format === 'media'}
                label="Foto / Video"
                icon={
                  <Camera
                    size={20}
                    color={format === 'media' ? palette.accentSoft : 'rgba(244,242,237,0.7)'}
                    strokeWidth={2}
                  />
                }
                onPress={() => {
                  haptics.select();
                  setFormat('media');
                }}
              />
              <FormatCard
                active={format === 'note'}
                label="Nota nel Diario"
                icon={
                  <NotebookPen
                    size={20}
                    color={format === 'note' ? palette.accentSoft : 'rgba(244,242,237,0.7)'}
                    strokeWidth={2}
                  />
                }
                onPress={() => {
                  haptics.select();
                  setFormat('note');
                }}
              />
            </View>
          </View> : null}

          {format === 'media' ? (
            <Animated.View entering={FadeIn.duration(180)} className="gap-3">
              <Pressable
                onPress={() => {
                  void pickMedia();
                }}
                accessibilityRole="button"
                accessibilityLabel="Carica dalla galleria"
                className="h-[200px] items-center justify-center gap-2.5 overflow-hidden rounded-card border border-dashed border-tangerine/55 bg-tangerine/10"
              >
                <Camera size={26} color={palette.accent} strokeWidth={1.9} />
                <Text className="text-[14.5px] font-extrabold tracking-tight text-tangerine">
                  {assets.length ? 'Aggiungi dalla galleria' : 'Seleziona dalla galleria'}
                </Text>
                <Text className="text-[12px] font-semibold text-bone/60">
                  {`${assets.length} selezionati · ${dayId}`}
                </Text>
              </Pressable>

              {assets.length > 0 ? (
                <ScrollView horizontal contentContainerClassName="gap-2" showsHorizontalScrollIndicator={false}>
                  {assets.map((asset, index) => (
                    <Pressable
                      key={asset.uri}
                      accessibilityRole="button"
                      accessibilityLabel={`Rimuovi elemento ${index + 1} dalla selezione`}
                      onPress={() => {
                        if (!working.current) setAssets((current) => current.filter((item) => item.uri !== asset.uri));
                      }}
                      className="h-[72px] w-[72px] items-center justify-center overflow-hidden rounded-xl bg-ink-800"
                    >
                      {!asset.durationLabel ? (
                        <SmartImage uri={asset.uri} style={{ position: 'absolute', width: '100%', height: '100%' }} />
                      ) : (
                        <Text className="text-[11px] font-bold text-bone">{asset.durationLabel}</Text>
                      )}
                      <View className="absolute right-1 top-1 rounded-full bg-black/70 p-1">
                        <X size={14} color="#FFFFFF" />
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}

              <View className="rounded-control border border-ink-700 bg-ink-900 px-4 py-3.5">
                <TextInput
                  value={text}
                  onChangeText={setText}
                  maxLength={CAPTION_MAX}
                  placeholder="Didascalia breve (facoltativa)"
                  placeholderTextColor={palette.textMuted}
                  className="p-0 text-[14.5px] font-bold text-bone"
                />
              </View>
            </Animated.View>
          ) : (
            <Animated.View entering={FadeIn.duration(180)} className="gap-3">
              {/* La nota si scrive già sulla carta avorio su cui apparirà. */}
              <View className="rounded-card border border-cream-line bg-cream p-4">
                <Text className="text-[11px] font-bold tracking-[0.9px] text-cream-ink/55">
                  {`${dayId} • ORA • TU`}
                </Text>
                <TextInput
                  value={text}
                  onChangeText={setText}
                  multiline
                  maxLength={NOTE_MAX}
                  placeholder="Un aneddoto, una battuta o un posto da non perdere..."
                  placeholderTextColor="rgba(28,25,23,0.38)"
                  textAlignVertical="top"
                  className="mt-2.5 min-h-[120px] p-0 text-[15px] font-medium leading-[22px] text-cream-ink"
                />
                <Text className="self-end text-[11px] font-bold text-cream-ink/45">
                  {`${text.length}/${NOTE_MAX}`}
                </Text>
              </View>

              <FilterChipRow
                chips={MOODS.map((item) => ({ key: item, label: item }))}
                value={mood}
                onChange={(key) => setMood(key as NoteMood)}
                accessibilityLabel="Tag della nota"
              />
            </Animated.View>
          )}

          <PrimaryButton
            label={
              busy
                ? 'Attendi…'
                : format === 'note'
                  ? 'Salva nel Diario 📝'
                  : assets.length > 1
                    ? `Salva ${assets.length} ricordi 🚀`
                    : 'Salva il ricordo 🚀'
            }
            haptic="confirm"
            disabled={busy || !canSave}
            onPress={() => {
              void save();
            }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </FullScreenSheet>
  );
}

/* ── Pezzi interni ───────────────────────────────────────────────────── */

function StepLabel({ step, text }: { step: number; text: string }) {
  return (
    <View className="flex-row items-center gap-2">
      <View className="h-[18px] w-[18px] items-center justify-center rounded-full bg-tangerine/20">
        <Text className="text-[10.5px] font-extrabold text-tangerine-soft">{step}</Text>
      </View>
      <Text className="text-[12.5px] font-extrabold tracking-tight text-bone/60">{text}</Text>
    </View>
  );
}

function FormatCard({
  active,
  label,
  icon,
  onPress,
}: {
  active: boolean;
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      className={`flex-1 gap-2.5 rounded-card border p-4 ${
        active ? 'bg-tangerine/12 border-tangerine/55' : 'border-ink-700 bg-ink-900'
      }`}
    >
      {icon}
      <Text className={`text-[13.5px] font-extrabold ${active ? 'text-tangerine-soft' : 'text-bone/70'}`}>
        {label}
      </Text>
    </Pressable>
  );
}

function VisibilityOption({
  active,
  label,
  icon,
  onPress,
}: {
  active: boolean;
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      className={`h-11 flex-1 flex-row items-center justify-center gap-2 rounded-[14px] ${
        active ? 'bg-tangerine/20' : ''
      }`}
    >
      {icon}
      <Text
        numberOfLines={1}
        className={`text-[12.5px] ${active ? 'font-extrabold text-tangerine-soft' : 'font-bold text-bone/55'}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Guscio a schermo intero: separato per tenere leggibile il corpo della modale. */
function FullScreenSheet({
  visible,
  onClose,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView className="flex-1 bg-ink-950" edges={['bottom']}>
        {children}
      </SafeAreaView>
    </Modal>
  );
}
