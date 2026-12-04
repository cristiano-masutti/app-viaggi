import { File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { Linking, Platform } from 'react-native';

import type { PhotoMemory } from '@/types';

/** Esito leggibile dalla UI: il visore lo trasforma in un toast. */
export type MediaResult = 'saved' | 'shared' | 'denied' | 'unsupported' | 'failed';

/**
 * Porta il file del ricordo sul disco del telefono.
 *
 * L'URL firmato non ha estensione affidabile, ma la galleria la pretende:
 * la si deduce dal tipo di ricordo.
 */
async function toLocalFile(memory: PhotoMemory, resolveUrl: (uri: string) => Promise<string>): Promise<File> {
  const url = await resolveUrl(memory.uri);
  const extension = memory.kind === 'video' ? 'mp4' : 'jpg';
  const target = new File(Paths.cache, `memory-${memory.id}.${extension}`);
  if (url.startsWith('file://')) return new File(url);
  return File.downloadFileAsync(url, target, { idempotent: true });
}

/** Solo scrittura: per salvare non serve leggere il rullino. */
async function canWriteToLibrary(): Promise<boolean> {
  const permission = await MediaLibrary.requestPermissionsAsync(true, ['photo', 'video']);
  return permission.granted;
}

/** Scarica il ricordo nel rullino del telefono. */
export async function saveMemoryToLibrary(
  memory: PhotoMemory,
  resolveUrl: (uri: string) => Promise<string>,
): Promise<MediaResult> {
  if (Platform.OS === 'web') return 'unsupported';
  try {
    if (!(await canWriteToLibrary())) return 'denied';
    const file = await toLocalFile(memory, resolveUrl);
    await MediaLibrary.Asset.create(file.uri);
    return 'saved';
  } catch {
    return 'failed';
  }
}

/**
 * Condivide il ricordo su Instagram.
 *
 * - iOS: la foto va prima nel rullino, poi Instagram si apre già sul composer
 *   con quell'elemento selezionato (`instagram://library`).
 * - Android (o Instagram assente): foglio di condivisione di sistema, dove
 *   Instagram compare tra le app (Feed, Storie, Direct).
 */
export async function shareMemoryToInstagram(
  memory: PhotoMemory,
  resolveUrl: (uri: string) => Promise<string>,
): Promise<MediaResult> {
  if (Platform.OS === 'web') return 'unsupported';
  try {
    const file = await toLocalFile(memory, resolveUrl);

    if (Platform.OS === 'ios' && (await Linking.canOpenURL('instagram://app').catch(() => false))) {
      if (!(await canWriteToLibrary())) return 'denied';
      const asset = await MediaLibrary.Asset.create(file.uri);
      const localId = asset.id.replace(/^ph:\/\//, '');
      await Linking.openURL(`instagram://library?LocalIdentifier=${encodeURIComponent(localId)}`);
      return 'shared';
    }

    if (!(await Sharing.isAvailableAsync())) return 'unsupported';
    await Sharing.shareAsync(file.uri, {
      mimeType: memory.kind === 'video' ? 'video/mp4' : 'image/jpeg',
      UTI: memory.kind === 'video' ? 'public.mpeg-4' : 'public.jpeg',
      dialogTitle: 'Condividi su Instagram',
    });
    return 'shared';
  } catch {
    return 'failed';
  }
}
