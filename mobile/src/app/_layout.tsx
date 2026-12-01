import React, { useEffect } from "react";
import { Stack, router, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AppProvider, useApp } from "../lib/state";
function Layout() {
  const { dark, ready, session } = useApp();
  const segments = useSegments();
  useEffect(() => {
    if (ready && !session && segments[0] !== "auth" && segments[0] !== "join")
      router.replace("/auth");
  }, [ready, session, segments]);
  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false }} />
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
