import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Modal, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GhostButton } from '@/components/ui/Buttons';
import { useToast } from '@/components/ui/Toast';
import { photoExtension } from '@/lib/photoActions';
import { defaultDayId } from '@/lib/trip';
import { useAppActions, useAppState } from '@/store/AppStore';
import type { MemoryAsset, NewMemoryDraft } from '@/types';

import { NewMemoryModal } from './NewMemoryModal';

export function IncomingPhotos({ onImported }: { onImported: (tripId: string) => void }) {
  const { authenticated, trips, loadedTrips } = useAppState();
  const { addMemory, loadTrip } = useAppActions();
  const toast = useToast();
  const [assets, setAssets] = useState<MemoryAsset[]>([]);
  const [tripId, setTripId] = useState<string | null>(null);
  const [settled, setSettled] = useState(false);
  const trip = trips.find((item) => item.id === tripId);
  const loading = !!tripId && !loadedTrips[tripId];
  const lastShare = useRef('');
  const cancelled = useRef(false);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    let request = 0;
    const refresh = async () => {
      try {
        const payloads = Sharing.getSharedPayloads();
        if (!payloads.length) return;
        const key = JSON.stringify(payloads);
        if (key === lastShare.current) return;
        lastShare.current = key;
        cancelled.current = false;
        const id = ++request;
        if (payloads.some(({ shareType, value }) =>
          shareType !== 'image' || !/^(file|content):\/\//.test(value))) {
          Alert.alert('Formato non supportato', 'Condividi foto dall’app di origine, non link o messaggi.');
          Sharing.clearSharedPayloads();
          lastShare.current = '';
          return;
        }
        const resolved = await Sharing.getResolvedSharedPayloadsAsync();
        const files = new Map<string, string | undefined>();
        for (const { contentType, contentUri, contentMimeType } of resolved) {
          if (contentType !== 'image' || !contentUri) continue;
          const path = /^file:(?:\/{3}|\/)([^/].*)$/.exec(contentUri)?.[1];
          if (path) files.set(`file:///${path}`, photoExtension(contentMimeType));
        }
        const results = await Promise.allSettled([...files].map(async ([uri, extension]) => {
          const image = await Image.loadAsync(uri, { maxWidth: 96, maxHeight: 96 });
          return { uri, extension, aspectRatio: image.width / image.height || 1 };
        }));
        if (!active || id !== request || cancelled.current) return;
        const imported = results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
        if (!imported.length) throw new Error('Nessuna foto locale');
        if (imported.length < payloads.length) {
          Alert.alert('Importazione parziale', 'Alcuni allegati non sono disponibili come foto.');
        }
        setTripId(null);
        setAssets(imported);
      } catch {
        if (active && !cancelled.current) {
          Alert.alert('Foto non ricevute', 'Riprova a condividerle oppure salvale e selezionale dalla galleria.');
        }
      }
    };
    void refresh();
    const stateListener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    const urlListener = Linking.addEventListener('url', ({ url }) => {
      if (url.startsWith('vibemakers://expo-sharing')) void refresh();
    });
    return () => {
      active = false;
      stateListener.remove();
      urlListener.remove();
      lastShare.current = '';
    };
  }, [authenticated]);

  const close = () => {
    cancelled.current = true;
    setTripId(null);
    setAssets([]);
    lastShare.current = '';
    try {
      Sharing.clearSharedPayloads();
    } catch {
      Alert.alert('Pulizia non riuscita', 'Non è stato possibile rimuovere le copie temporanee della condivisione.');
    }
  };

  // Dall'hub un viaggio ha solo la card: giorni e ricordi si leggono prima di aprire il modulo.
  const choose = async (id: string) => {
    setSettled(false);
    setTripId(id);
    await loadTrip(id);
    setSettled(true);
  };
  useEffect(() => {
    if (!settled || !tripId || loadedTrips[tripId]) return;
    setTripId(null);
    Alert.alert('Viaggio non disponibile', 'Controlla la connessione e riprova.');
  }, [loadedTrips, settled, tripId]);

  const save = async (draft: NewMemoryDraft) => {
    if (!trip || !(await addMemory(trip.id, draft))) return;
    const id = trip.id;
    close();
    toast.show('Foto importate nel viaggio');
    onImported(id);
  };

  if (!authenticated || !assets.length) return null;
  if (trip && !loading) {
    return (
      <NewMemoryModal
        visible
        trip={trip}
        defaultDayId={defaultDayId(trip)}
        initialAssets={assets}
        onClose={close}
        onSave={save}
      />
    );
  }

  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView className="flex-1 bg-ink-950">
        <ScrollView contentContainerClassName="gap-3 px-5 pb-8 pt-5">
          <Text className="text-xl font-extrabold text-bone">
            {assets.length === 1 ? 'Importa una foto' : `Importa ${assets.length} foto`}
          </Text>
          <Text className="pb-2 text-sm text-mist">Scegli il viaggio in cui salvare le foto.</Text>
          {trips.map((item) => (
            <View key={item.id}>
              <GhostButton label={item.title} disabled={loading} onPress={() => { void choose(item.id); }} />
            </View>
          ))}
          <GhostButton label="Annulla importazione" onPress={close} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
