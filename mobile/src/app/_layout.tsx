import React from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AppProvider, useApp } from "../lib/state";
function Layout() {
  const { dark } = useApp();
  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, animation: "fade_from_bottom" }} />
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
