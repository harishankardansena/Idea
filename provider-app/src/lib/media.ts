import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';

export interface CompressedImageAsset {
  uri: string;
  width: number;
  height: number;
  mimeType: 'image/jpeg';
  fileName: string;
}

export async function pickAndCompressImage(
  source: 'camera' | 'library' = 'library'
): Promise<CompressedImageAsset | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      throw new Error('Camera permission is required to capture photos.');
    }
  } else {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      throw new Error('Photo library permission is required to pick images.');
    }
  }

  const pickerResult =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          quality: 0.9,
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          quality: 0.9,
        });

  if (pickerResult.canceled || !pickerResult.assets || pickerResult.assets.length === 0) {
    return null;
  }

  const picked = pickerResult.assets[0];
  return compressImageUri(picked.uri);
}

export async function compressImageUri(uri: string): Promise<CompressedImageAsset> {
  const manipulated = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 1280 } }],
    {
      compress: 0.72,
      format: ImageManipulator.SaveFormat.JPEG,
    }
  );

  return {
    uri: manipulated.uri,
    width: manipulated.width,
    height: manipulated.height,
    mimeType: 'image/jpeg',
    fileName: `upload_${Date.now()}.jpg`,
  };
}

/**
 * Uploads a local image file directly to a Cloudflare R2 pre-signed PUT URL.
 */
export async function uploadFileToPresignedUrl(
  uploadUrl: string,
  localUri: string,
  contentType = 'image/jpeg'
): Promise<void> {
  if (Platform.OS !== 'web') {
    const result = await FileSystem.uploadAsync(uploadUrl, localUri, {
      httpMethod: 'PUT',
      uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
      headers: {
        'Content-Type': contentType,
      },
    });

    if (result.status < 200 || result.status >= 300) {
      throw new Error(`Upload to storage failed (${result.status}): ${result.body || 'R2 rejected PUT'}`);
    }
    return;
  }

  const fileResponse = await fetch(localUri);
  const blob = await fileResponse.blob();

  const putResponse = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
    },
    body: blob,
  });

  if (!putResponse.ok) {
    throw new Error(`Upload to storage failed with status ${putResponse.status}`);
  }
}
