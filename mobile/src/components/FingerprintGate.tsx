import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useApp } from '../lib/state';
import { Button, Card, ErrorMessage, Label, Screen } from './ui';
import Loader from './Loader';

export default function FingerprintGate() {
  const { unlock, logout } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Try again'); }
    finally { setBusy(false); }
  };

  return <View style={[StyleSheet.absoluteFill, { zIndex: 10 }]} accessibilityViewIsModal>
    <Screen title="Unlock FinKart" subtitle="Confirm your fingerprint to continue.">
      <Card>
        <Label>FinKart is locked.</Label>
        {busy && <Loader variant="dots" label="Checking fingerprint" />}
        <ErrorMessage message={error} />
        <Button disabled={busy} title="Unlock with fingerprint" onPress={() => run(unlock)} />
        <Button disabled={busy} secondary title="Sign in another way" onPress={() => run(logout)} />
      </Card>
    </Screen>
  </View>;
}
