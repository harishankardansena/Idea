import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Persists sensitive values in expo-secure-store on iOS/Android
 * and falls back cleanly to AsyncStorage on Web or unsupported runtimes.
 */
export async function getStoredItem(key: string): Promise<string | null> {
  if (Platform.OS !== 'web') {
    try {
      const value = await SecureStore.getItemAsync(key);
      if (value !== null) return value;
    } catch {
      // Fallback to AsyncStorage below
    }
  }
  return AsyncStorage.getItem(key);
}

export async function setStoredItem(key: string, value: string): Promise<void> {
  if (Platform.OS !== 'web') {
    try {
      await SecureStore.setItemAsync(key, value);
      return;
    } catch {
      // Fallback to AsyncStorage below
    }
  }
  await AsyncStorage.setItem(key, value);
}

export async function removeStoredItem(key: string): Promise<void> {
  if (Platform.OS !== 'web') {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      // Also clear AsyncStorage below
    }
  }
  await AsyncStorage.removeItem(key);
}
