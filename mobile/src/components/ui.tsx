import Hero from "./Hero";
import React from "react";
import {
  ScrollView,
  Text,
  View,
  Pressable,
  TextInput,
  StyleSheet,
  TextInputProps,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "../lib/state";
export const palette = {
  light: {
    bg: "#efedeb",
    card: "#ffffff",
    text: "#181411",
    muted: "#827872",
    border: "#ded8d3",
  },
  dark: {
    bg: "#191411",
    card: "#241c18",
    text: "#f7f0e9",
    muted: "#a99b90",
    border: "#44372d",
  },
};
export const useColors = () => palette[useApp().dark ? "dark" : "light"];
export function Label({
  children,
  muted = false,
  large = false,
  color,
}: {
  children: React.ReactNode;
  muted?: boolean;
  large?: boolean;
  color?: string;
}) {
  const c = useColors();
  return (
    <Text
      style={{
        color: color || (muted ? c.muted : c.text),
        fontSize: large ? 28 : 15,
        fontWeight: large ? "700" : "400",
        lineHeight: large ? 36 : 23,
      }}
    >
      {children}
    </Text>
  );
}
export function Screen({
  children,
  title,
  subtitle,
  artwork = false,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  artwork?: boolean;
}) {
  const c = useColors(),
    { refresh } = useApp();
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: c.bg }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.screen}
        refreshControl={
          <RefreshControl refreshing={false} onRefresh={refresh} />
        }
      >
        <Hero title={title} subtitle={subtitle} artwork={artwork} />
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}
export function Card({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={[s.card, { backgroundColor: c.card, borderColor: c.border }]}>
      {children}
    </View>
  );
}
export function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({
        padding: 14,
        borderRadius: 24,
        backgroundColor: secondary ? c.card : "#a10e03",
        borderColor: c.border,
        borderWidth: secondary ? 1 : 0,
        opacity: disabled || pressed ? 0.55 : 1,
      })}
    >
      <Text
        style={{
          textAlign: "center",
          color: secondary ? c.text : "#fff",
          fontWeight: "600",
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 5 }}>
      <Label muted>{label}</Label>
      <TextInput
        {...props}
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        style={{
          color: c.text,
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: 14,
          padding: 13,
          backgroundColor: c.card,
          fontSize: 16,
        }}
      />
    </View>
  );
}
export function Choices({
  values,
  value,
  onChange,
}: {
  values: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View style={s.wrap}>
      {values.map((v) => (
        <Button
          key={v}
          title={v.replaceAll("_", " ")}
          secondary={v !== value}
          onPress={() => onChange(v)}
        />
      ))}
    </View>
  );
}
export const ErrorMessage = ({ message }: { message?: string }) =>
  message ? <Label color="#c45d57">{message}</Label> : null;
export const s = StyleSheet.create({
  screen: { padding: 15, paddingBottom: 40, gap: 16 },
  card: { borderRadius: 24, padding: 20, gap: 12, borderWidth: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
