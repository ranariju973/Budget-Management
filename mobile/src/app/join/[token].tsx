import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Screen, Label, Button, ErrorMessage } from "../../components/ui";
import { useApp } from "../../lib/state";
export default function Join() {
  const { token } = useLocalSearchParams<{ token: string }>(),
    { session, api } = useApp(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Screen title="Group invitation">
      <Label>Join this shared expense group with your FinKart account.</Label>
      <ErrorMessage message={error} />
      {!session ? (
        <Button
          title="Sign in to join"
          onPress={async () => { await AsyncStorage.setItem("pendingInvite", token); router.push("/auth"); }}
        />
      ) : (
        <Button
          title="Join group"
          disabled={busy}
          onPress={async () => {
            setBusy(true);
            try {
              const result = await api(
                `/split-groups/join/${encodeURIComponent(token)}`,
                "POST",
              );
              router.replace({
                pathname: "/group",
                params: { id: result.group._id },
              });
            } catch (e: any) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
      <Button
        secondary
        title="Go to home"
        onPress={() => router.replace("/")}
      />
    </Screen>
  );
}
