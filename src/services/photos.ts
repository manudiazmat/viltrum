import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { deletePhotoRow, insertPhoto } from '../db/repos/body';
import { newId } from '../db/ids';
import type { ISODate, ProgressPhoto } from '../domain/types';

/** Progress photos are copied into the app's private Documents folder, never into the camera roll. */
export function photoDir(): Directory {
  const dir = new Directory(Paths.document, 'progress-photos');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export async function addProgressPhoto(source: 'camera' | 'library', date: ISODate, pose: ProgressPhoto['pose']): Promise<string | null> {
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error(source === 'camera' ? 'Sin permiso de cámara. Puedes activarlo en Ajustes > VILTRUM.' : 'Sin permiso de fotos. Puedes activarlo en Ajustes > VILTRUM.');
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, allowsEditing: true, aspect: [3, 4], exif: false };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  let uri = asset.uri;
  if (Platform.OS !== 'web') {
    const id = newId();
    const dest = new File(photoDir(), `${id}.jpg`);
    await new File(asset.uri).copy(dest);
    uri = dest.uri;
  }
  return insertPhoto({ date, uri, pose, notes: '' });
}

export async function removeProgressPhoto(p: ProgressPhoto) {
  if (Platform.OS !== 'web') {
    try {
      const f = new File(p.uri);
      if (f.exists) f.delete();
    } catch {
      // file already gone
    }
  }
  await deletePhotoRow(p.id);
}
