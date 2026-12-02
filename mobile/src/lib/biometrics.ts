import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

export async function verifyFingerprint(promptMessage = 'Unlock FinKart') {
  if (Platform.OS !== 'android') return false;
  const supported = await LocalAuthentication.supportedAuthenticationTypesAsync();
  const enrolled = await LocalAuthentication.getEnrolledLevelAsync();
  if (!supported.includes(LocalAuthentication.AuthenticationType.FINGERPRINT) ||
      enrolled < LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG) {
    throw new Error('Set up a strong fingerprint on this Android device first.');
  }
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: 'Cancel',
    disableDeviceFallback: true,
    biometricsSecurityLevel: 'strong',
  });
  return result.success;
}

export const biometricPreference = (userId: string) => 'fingerprint-lock:' + userId;
