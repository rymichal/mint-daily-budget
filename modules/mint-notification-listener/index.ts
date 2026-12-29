import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

export interface CapturedNotification {
  id: string;
  packageName: string;
  title: string;
  text: string;
  postedAt: number;
}

interface NativeMintNotificationListener {
  isPermissionGranted: () => boolean;
  openPermissionSettings: () => boolean;
  setEnabledPackages: (packages: string[]) => boolean;
  drainCapturedNotificationsJson: () => string;
  getPendingQueueCount: () => number;
  addListener?: (
    eventName: 'onNotificationCaptured',
    listener: (payload: CapturedNotification) => void
  ) => { remove: () => void };
}

const nativeModule =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<NativeMintNotificationListener>(
        'MintNotificationListener'
      )
    : null;

export const VENMO_PACKAGE = 'com.venmo';
export const AMEX_PACKAGE = 'com.americanexpress.android.acctsvcs.us';

export function isNativeNotificationListenerAvailable(): boolean {
  return nativeModule !== null;
}

export function isNotificationPermissionGranted(): boolean {
  if (!nativeModule) return false;
  try {
    return nativeModule.isPermissionGranted();
  } catch {
    return false;
  }
}

export function openNotificationAccessSettings(): boolean {
  if (!nativeModule) return false;
  try {
    return nativeModule.openPermissionSettings();
  } catch {
    return false;
  }
}

export function setEnabledCapturePackages(packages: string[]): boolean {
  if (!nativeModule) return false;
  try {
    return nativeModule.setEnabledPackages(packages);
  } catch {
    return false;
  }
}

export function drainCapturedNotifications(): CapturedNotification[] {
  if (!nativeModule) return [];
  try {
    const raw = nativeModule.drainCapturedNotificationsJson();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CapturedNotification =>
        item &&
        typeof item.id === 'string' &&
        typeof item.packageName === 'string' &&
        typeof item.postedAt === 'number'
    );
  } catch {
    return [];
  }
}

export function subscribeToCapturedNotifications(
  listener: (payload: CapturedNotification) => void
): () => void {
  if (!nativeModule || typeof nativeModule.addListener !== 'function') {
    return () => {};
  }
  const sub = nativeModule.addListener('onNotificationCaptured', listener);
  return () => sub.remove();
}
