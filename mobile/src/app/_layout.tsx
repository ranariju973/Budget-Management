import React, { useEffect } from "react";
import { Platform, View } from "react-native";
import AppUpdatePrompt from "../components/AppUpdatePrompt";
import FingerprintGate from "../components/FingerprintGate";
import Native from "../lib/native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AppProvider, useApp } from "../lib/state";
function Layout() {
  const { dark, locked } = useApp();
  useEffect(() => { if (Platform.OS === "android") Native.protectScreens(); }, []);
  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} />
      <View style={{ flex: 1 }} pointerEvents={locked ? "none" : "auto"} importantForAccessibility={locked ? "no-hide-descendants" : "auto"}>
        <Stack screenOptions={{ headerShown: false, animation: "fade_from_bottom" }} />
      </View>
      {locked && <FingerprintGate />}
      <AppUpdatePrompt />
    </>
  );
}
export default function Root() {
  return (
    <AppProvider>
      <Layout />
    </AppProvider>
  );
}
