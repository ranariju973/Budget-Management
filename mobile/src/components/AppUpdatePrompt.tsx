import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Application from 'expo-application';
import * as Linking from 'expo-linking';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../lib/state';
import { readPublishedRelease, UpdateChecker, type AppRelease } from '../lib/appUpdates';
import { useColors } from './ui';

export default function AppUpdatePrompt() {
  const { ready, locked } = useApp();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [release, setRelease] = useState<AppRelease | null>(null);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const openingRef = useRef(false);
  const checker = useRef<UpdateChecker | null>(null);
  if (checker.current === null) {
    checker.current = new UpdateChecker(Number(Application.nativeBuildVersion), Application.applicationId ?? '', readPublishedRelease);
  }

  useEffect(() => {
    if (Platform.OS !== 'android' || !ready) return;
    let mounted = true;
    const check = async () => {
      if (AppState.currentState !== 'active') return;
      const next = await checker.current!.check();
      if (mounted && next) { setRelease(next); setError(''); }
    };
    void check();
    const subscription = AppState.addEventListener('change', state => {
      setActive(state === 'active');
      if (state === 'active') void check();
    });
    return () => { mounted = false; subscription.remove(); };
  }, [ready]);

  const dismiss = () => {
    if (openingRef.current || !release) return;
    checker.current!.dismiss(release);
    setRelease(null);
    setError('');
  };
  const update = async () => {
    if (!release || openingRef.current) return;
    openingRef.current = true;
    setOpening(true);
    setError('');
    try {
      await Linking.openURL(release.apkUrl);
      checker.current!.dismiss(release);
      setRelease(null);
    } catch { setError('Could not open the download. Please try again.'); }
    finally { openingRef.current = false; setOpening(false); }
  };
  return <Modal transparent animationType="fade" visible={!!release && ready && !locked && active && Platform.OS === 'android'} onRequestClose={dismiss} statusBarTranslucent>
    <ScrollView contentContainerStyle={[styles.backdrop, { paddingTop: Math.max(24, insets.top), paddingBottom: Math.max(24, insets.bottom), paddingLeft: Math.max(24, insets.left), paddingRight: Math.max(24, insets.right) }]}>
      <View style={[styles.card, { backgroundColor: colors.card }]} accessibilityViewIsModal>
        <View style={styles.icon}><Ionicons name="cloud-download-outline" size={28} color="#a10e03" /></View>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Update available</Text>
        <Text style={[styles.description, { color: colors.muted }]}>A new version of FinKart is ready.</Text>
        <View style={[styles.versions, { backgroundColor: colors.bg }]}>
          <View><Text style={[styles.caption, { color: colors.muted }]}>Installed</Text><Text style={[styles.version, { color: colors.text }]}>v{Application.nativeApplicationVersion}</Text></View>
          <Ionicons name="arrow-forward" size={20} color={colors.muted} />
          <View><Text style={[styles.caption, { color: colors.muted }]}>Available</Text><Text style={[styles.version, { color: colors.text }]}>v{release?.versionName}</Text></View>
        </View>
        <Text style={[styles.description, { color: colors.muted }]}>Download the latest APK and install it over your current app.</Text>
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={dismiss} disabled={opening} style={[styles.button, { backgroundColor: colors.bg, opacity: opening ? .5 : 1 }]}><Text style={[styles.buttonText, { color: colors.text }]}>Later</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: opening, busy: opening }} onPress={() => void update()} disabled={opening} style={[styles.button, styles.update]}>
            {opening ? <ActivityIndicator color="#fff" /> : <Text style={[styles.buttonText, { color: '#fff' }]}>Update now</Text>}
          </Pressable>
        </View>
      </View>
    </ScrollView>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#3d010080' },
  card: { width: '100%', maxWidth: 420, borderRadius: 28, padding: 24, gap: 16 },
  icon: { width: 60, height: 60, borderRadius: 20, backgroundColor: '#fce5d6', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: '700', letterSpacing: -.6 },
  description: { fontSize: 14, lineHeight: 21 },
  versions: { borderRadius: 18, padding: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  caption: { fontSize: 12, marginBottom: 4 },
  version: { fontSize: 20, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 12, marginTop: 4 },
  button: { flex: 1, borderRadius: 16, minHeight: 50, alignItems: 'center', justifyContent: 'center', padding: 12 },
  update: { backgroundColor: '#a10e03' },
  buttonText: { fontSize: 14, fontWeight: '600' },
  error: { color: '#c13515', fontSize: 13, lineHeight: 20 },
});
