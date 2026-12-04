import { File, Paths } from 'expo-file-system';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { Alert, Platform } from 'react-native';

import { createId } from '@/lib/id';
import type { PhotoMemory } from '@/types';

const extensions: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'image/bmp': '.bmp',
  'image/tiff': '.tiff',
};

export const deviceStorageAvailable = Platform.OS === 'ios' || Platform.OS === 'android';

export function photoExtension(mimeType?: string | null) {
  return mimeType ? extensions[mimeType.toLowerCase().split(';')[0]] : undefined;
}

/** Da riferimento di un file (`api:…`) a URL scaricabile. */
export type PhotoUrlResolver = (uri: string) => Promise<string>;

async function localPhoto(photo: PhotoMemory, resolve: PhotoUrlResolver): Promise<File> {
  const uri = photo.uri.startsWith('api:') ? await resolve(photo.uri) : photo.uri;
  if (uri.startsWith('file://')) return new File(uri);
  if (!uri.startsWith('https://')) throw new Error('Foto non disponibile');
  const cached = new File(Paths.cache, createId('download'));
  try {
    const file = await File.downloadFileAsync(uri, cached);
    const name = uri.split(/[?#]/)[0].match(/\.(jpe?g|png|heic|heif|webp|gif|avif|bmp|tiff)$/i)?.[0];
    const extension = photoExtension(file.type) ?? name ?? '.jpg';
    const target = new File(Paths.cache, `${cached.name}${extension}`);
    await file.move(target);
    return target;
  } catch (error) {
    if (cached.exists) cached.delete();
    throw error;
  }
}

export async function downloadPhotos(photos: PhotoMemory[], resolve: PhotoUrlResolver): Promise<string[]> {
  if (!deviceStorageAvailable) return [];
  try {
    const { granted } = await requestPermissionsAsync(true);
    if (!granted) {
      Alert.alert('Permesso negato', 'Consenti di aggiungere foto alla galleria dalle impostazioni.');
      return [];
    }
  } catch {
    Alert.alert('Galleria non disponibile', 'Non è stato possibile accedere alla galleria del telefono.');
    return [];
  }

  const saved: string[] = [];
  for (const photo of photos) {
    let file: File | undefined;
    try {
      file = await localPhoto(photo, resolve);
      await Asset.create(file.uri);
      saved.push(photo.id);
    } catch {
      // Keep unsuccessful items selected so only those items are retried.
    } finally {
      if (file && file.uri !== photo.uri && file.exists) {
        try {
          file.delete();
        } catch {
          Alert.alert('Pulizia non riuscita', 'Una copia temporanea è rimasta sul dispositivo.');
        }
      }
    }
  }

  const failed = photos.length - saved.length;
  Alert.alert(
    failed ? 'Download incompleto' : 'Download completato',
    `${saved.length} di ${photos.length} foto salvate nella galleria.${failed ? ' Riprova per le foto mancanti.' : ''}`,
  );
  return saved;
}

export async function sharePhoto(photo: PhotoMemory, resolve: PhotoUrlResolver) {
  try {
    if (!(await Sharing.isAvailableAsync())) {
      Alert.alert('Condivisione non disponibile', 'Apri l’app sul telefono per condividere la foto.');
      return;
    }
    const file = await localPhoto(photo, resolve);
    await Sharing.shareAsync(file.uri, {
      dialogTitle: 'Condividi foto',
      mimeType: file.type || 'image/*',
    });
  } catch {
    Alert.alert('Condivisione non riuscita', 'Non è stato possibile preparare la foto.');
  }
}
