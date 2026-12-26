import * as FileSystem from 'expo-file-system/legacy';
import { logger } from './logger';

const PROFILE_PHOTO_DIR = `${FileSystem.documentDirectory}profile/`;

export async function persistProfilePhoto(uri: string, userId: string): Promise<string> {
  if (!uri) return uri;

  const docDir = FileSystem.documentDirectory;
  if (docDir && uri.startsWith(docDir)) {
    return uri;
  }

  try {
    await FileSystem.makeDirectoryAsync(PROFILE_PHOTO_DIR, { intermediates: true });
    const extension = uri.split('.').pop()?.split('?')[0] || 'jpg';
    const destination = `${PROFILE_PHOTO_DIR}${userId}.${extension}`;
    await FileSystem.copyAsync({ from: uri, to: destination });
    return destination;
  } catch (error) {
    logger.warn('Could not persist profile photo, using original URI:', error);
    return uri;
  }
}
