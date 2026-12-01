import React from "react";
import { Tabs, Redirect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "../../lib/state";
import { useColors } from "../../components/ui";
export default function Layout() {
  const { session, ready } = useApp(),
    c = useColors();
  if (!ready) return null;
  if (!session) return <Redirect href="/auth" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#3e9b70",
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border },
      }}
    >
      {(
        [
          ["index", "Home", "home-outline"],
          ["transactions", "Transactions", "swap-vertical-outline"],
          ["add", "Add", "add-circle-outline"],
          ["tools", "Tools", "grid-outline"],
          ["profile", "Profile", "person-outline"],
        ] as const
      ).map(([name, title, icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ color, size }) => (
              <Ionicons
                name={icon}
                color={typeof color === "string" ? color : c.muted}
                size={size}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
