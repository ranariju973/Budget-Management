import React from "react";
import { ImageBackground, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

export default function Hero({
  title,
  subtitle,
  artwork,
}: {
  title: string;
  subtitle?: string;
  artwork?: boolean;
}) {
  const copy = (
    <View style={styles.copy}>
      <Text style={styles.brand}>FinKart</Text>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
    </View>
  );
  return (
    <View style={styles.hero}>
      {artwork ? (
        <ImageBackground
          source={require("../../assets/hero-claw.jpg")}
          resizeMode="cover"
        >
          <View style={styles.scrim}>{copy}</View>
        </ImageBackground>
      ) : (
        <>
          <Svg
            width="100%"
            height="100%"
            style={StyleSheet.absoluteFill}
            accessible={false}
          >
            <Defs>
              <LinearGradient id="blue" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop stopColor="#09234f" />
                <Stop offset=".55" stopColor="#1657a7" />
                <Stop offset="1" stopColor="#428ecb" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#blue)" />
          </Svg>
          {copy}
        </>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  hero: { borderRadius: 28, overflow: "hidden", backgroundColor: "#123b7a" },
  copy: { padding: 23, gap: 8 },
  brand: { color: "#d2e7ff", fontWeight: "700", fontSize: 15 },
  title: {
    color: "#fff",
    fontSize: 35,
    lineHeight: 39,
    letterSpacing: -1.5,
    fontWeight: "700",
  },
  subtitle: { color: "#e5f0ff", fontSize: 14 },
  scrim: { backgroundColor: "rgba(6,28,66,.53)", paddingTop: 86 },
});
