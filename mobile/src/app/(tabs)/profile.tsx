import React, { useRef, useState } from "react";
import { Alert, Platform } from "react-native";
import { router } from "expo-router";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Screen,
  Card,
  Label,
  Field,
  Button,
  Choices,
  ErrorMessage,
} from "../../components/ui";
import { useApp, money } from "../../lib/state";
import Loader from "../../components/Loader";
import Native, { QueueEntry } from "../../lib/native";
export default function Profile() {
  const { session, status, refresh, api, logout, theme, changeTheme, fingerprintEnabled, changeFingerprintLock } =
    useApp();
  const [error, setError] = useState(""),
    [hour, setHour] = useState("21"),
    [minute, setMinute] = useState("00");
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const action = async (fn: () => any) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      setError("");
      await fn();
      await refresh();
    } catch (e: any) {
      setError(e.message);
    } finally { running.current = false; setBusy(false); }
  };
  const enableShake = () =>
    action(async () => {
      if (status?.shakeEnabled) {
        Native.setShake(false);
        return;
      }
      if (!status?.overlayAllowed) {
        Native.openOverlaySettings();
        return;
      }
      await Notifications.setNotificationChannelAsync("shake", {
        name: "Shake Quick Add", importance: AndroidImportance.LOW,
      });
      const permission = await Notifications.requestPermissionsAsync();
      if (!permission.granted)
        throw new Error(
          "Allow notifications so the ongoing shake control remains visible.",
        );
      Native.setShake(true);
    });
  const reminder = () =>
    action(async () => {
      const h = Number(hour),
        m = Number(minute);
      if (
        !Number.isInteger(h) ||
        !Number.isInteger(m) ||
        h < 0 ||
        h > 23 ||
        m < 0 ||
        m > 59
      )
        throw new Error("Choose an hour from 0–23 and minutes from 0–59.");
      const p = await Notifications.requestPermissionsAsync();
      if (!p.granted)
        throw new Error("Allow notifications to receive reminders.");
      await Notifications.setNotificationChannelAsync("reminders", {
        name: "Daily reminders",
        importance: AndroidImportance.DEFAULT,
      });
      const old = await AsyncStorage.getItem("reminderId");
      if (old) await Notifications.cancelScheduledNotificationAsync(old);
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: "A minute for your money",
          body: "Add today’s entries and review your transactions.",
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: h,
          minute: m,
          channelId: "reminders",
        },
      });
      await AsyncStorage.setItem("reminderId", id);
      Alert.alert(
        "Reminder enabled",
        `Every day at ${hour}:${minute} in your phone’s timezone.`,
      );
    });
  return (
    <Screen
      title="Shake & Sync"
      subtitle={`${session?.name} · ${session?.email}`}
    >
      <Button secondary title="Back to FinKart" onPress={() => router.replace("/")} />
      <ErrorMessage message={error} />
      {busy && <Loader variant="dots" label="Updating settings" />}
      <Card>
        <Label large>Appearance</Label>
        <Choices
          values={["system", "light", "dark"]}
          value={theme}
          onChange={changeTheme}
        />
      </Card>
      <Card>
        <Label large>Shake Quick Add</Label>
        <Label muted>
          Shake twice while the screen is on. On the home screen, Quick Add
          opens above your apps. On the lock screen, unlock within one minute
          to open the form. Pause from the ongoing notification.
        </Label>
        <Label>
          {!status?.hasSensor
            ? "Accelerometer unavailable"
            : status?.shakeEnabled
              ? "Enabled"
              : "Paused"}{" "}
          ·{" "}
          {status?.overlayAllowed
            ? "Overlay allowed"
            : "Overlay permission needed"}
        </Label>
        <Button
          disabled={!status?.hasSensor}
          title={
            status?.shakeEnabled
              ? "Pause shake"
              : !status?.overlayAllowed
                ? "Allow display over other apps"
                : "Enable shake"
          }
          onPress={enableShake}
        />
      </Card>
      <Card>
        <Label large>Sync & outbox</Label>
        <Label muted>{status?.online ? "Online" : "Offline · entries stay saved on this phone"}</Label>
        {status?.expired && (
          <>
            <ErrorMessage message="Your session expired. Entries remain saved for this account." />
            <Button
              title="Sign in again"
              onPress={() =>
                action(async () => {
                  await logout();
                  router.replace("/auth");
                })
              }
            />
          </>
        )}
        {status?.entries
          ?.filter((e: QueueEntry) => e.state !== "synced")
          .map((entry: QueueEntry) => (
            <Card key={entry.id}>
              <Label>
                {entry.payload.title || entry.payload.personName} ·{" "}
                {money(entry.payload.amount)}
              </Label>
              <Label muted>
                {entry.kind} · {entry.state}
              </Label>
              <ErrorMessage message={entry.error} />
              {entry.state === "failed" && (
                <Button
                  secondary
                  title="Discard rejected entry"
                  onPress={() =>
                    Alert.alert(
                      "Discard entry?",
                      "This entry was rejected by the server.",
                      [
                        { text: "Cancel" },
                        {
                          text: "Discard",
                          style: "destructive",
                          onPress: () => action(() => Native.discard(entry.id)),
                        },
                      ],
                    )
                  }
                />
              )}
            </Card>
          ))}
        <Label muted>
          {status?.entries?.filter((e: QueueEntry) => e.state === "pending")
            .length || 0}{" "}
          pending ·{" "}
          {status?.entries?.filter((e: QueueEntry) => e.state === "failed")
            .length || 0}{" "}
          need attention
        </Label>
        <Button
          secondary
          title="Sync / retry rejected entries"
          onPress={() => action(() => Native.retry())}
        />
      </Card>
      {Platform.OS === "android" && <Card>
        <Label large>Fingerprint unlock</Label>
        <Label muted>Protect your saved sign-in when reopening FinKart. Your account stays signed in and pending entries can still sync.</Label>
        <Button disabled={busy} title={fingerprintEnabled ? "Disable fingerprint unlock" : "Enable fingerprint unlock"} onPress={() => action(() => changeFingerprintLock(!fingerprintEnabled))} />
      </Card>}
      <Card>
        <Label large>Daily reminder</Label>
        <Field
          label="Hour (0–23, phone timezone)"
          value={hour}
          onChangeText={setHour}
          keyboardType="number-pad"
        />
        <Field
          label="Minute (0–59)"
          value={minute}
          onChangeText={setMinute}
          keyboardType="number-pad"
        />
        <Button title="Set reminder" onPress={reminder} />
        <Button
          secondary
          title="Disable reminder"
          onPress={() =>
            action(async () => {
              const id = await AsyncStorage.getItem("reminderId");
              if (id) await Notifications.cancelScheduledNotificationAsync(id);
              await AsyncStorage.removeItem("reminderId");
            })
          }
        />
      </Card>
      <Button
        secondary
        title="Sign out"
        onPress={() =>
          action(async () => {
            await logout();
            router.replace("/auth");
          })
        }
      />
      <Button
        secondary
        title="Delete account"
        onPress={() =>
          Alert.alert(
            "Permanently delete your account?",
            "This deletes your server records and this account’s local outbox. It cannot be undone.",
            [
              { text: "Cancel" },
              {
                text: "Delete account",
                style: "destructive",
                onPress: () =>
                  action(async () => {
                    await api("/auth/account", "DELETE");
                    await Native.clearAccountData();
                    await logout();
                    router.replace("/auth");
                  }),
              },
            ],
          )
        }
      />
    </Screen>
  );
}
