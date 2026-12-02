import Loader from "../../components/Loader";
import React from "react";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "../../lib/state";
import { useColors } from "../../components/ui";
export default function Layout() {
  const { ready } = useApp(),
    c = useColors();
  if (!ready) return <Loader variant="spokes" label="Opening FinKart" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#4289e3",
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { display: "none" },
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
