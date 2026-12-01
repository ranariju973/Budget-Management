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
    bg: "#f4f6f2",
    card: "#ffffff",
    text: "#162e26",
    muted: "#66766d",
    border: "#dce4dc",
  },
  dark: {
    bg: "#101b17",
    card: "#1b2b24",
    text: "#eef6ef",
    muted: "#a4b6a9",
    border: "#34463b",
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
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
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
        <Label muted>F I N K A R T</Label>
        <Label large>{title}</Label>
        {subtitle && <Label muted>{subtitle}</Label>}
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
        borderRadius: 16,
        backgroundColor: secondary ? c.card : "#24654b",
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
  screen: { padding: 22, paddingBottom: 40, gap: 16 },
  card: { borderRadius: 24, padding: 20, gap: 12, borderWidth: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
