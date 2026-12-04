import { logoMark } from '../../assets/brand';
import { useApp } from '../lib/state';
import React from "react";
import { ImageBackground, StyleSheet, Text, View } from "react-native";
import Svg, { SvgXml, Defs, LinearGradient, Rect, Stop } from "react-native-svg";

export default function Hero({
  title,
  subtitle,
  artwork,
}: {
  title: string;
  subtitle?: string;
  artwork?: boolean;
}) {
  const { dark } = useApp();
  const copy = (
    <View style={styles.copy}>
      <View style={{flexDirection:"row",alignItems:"center",gap:8}}><SvgXml xml={logoMark} width={40} height={40} /><Text style={styles.brand}>FinKart</Text></View>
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
              <LinearGradient id="ember" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop stopColor="#5a0000" />
                <Stop offset=".55" stopColor="#a10e03" />
                <Stop offset=".78" stopColor="#ee7a2f" /><Stop offset="1" stopColor={dark ? "#191411" : "#efedeb"} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#ember)" />
          </Svg>
          {copy}
        </>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  hero: { borderRadius: 28, overflow: "hidden", backgroundColor: "#a10e03" },
  copy: { padding: 23, gap: 8 },
  brand: { color: "#ffe0ca", fontWeight: "700", fontSize: 15 },
  title: {
    color: "#fff",
    fontSize: 35,
    lineHeight: 39,
    letterSpacing: -1.5,
    fontWeight: "700",
  },
  subtitle: { color: "#fff2e8", fontSize: 14 },
  scrim: { backgroundColor: "rgba(76,12,0,.4)", paddingTop: 86 },
});
