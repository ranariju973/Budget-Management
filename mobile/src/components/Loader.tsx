import React, { useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  StyleSheet,
  View,
} from "react-native";
import { useIsFocused } from "expo-router";

type Variant = "dots" | "skeleton" | "grid" | "spokes";

export default function Loader({
  variant,
  label,
}: {
  variant: Variant;
  label: string;
}) {
  const [phase] = useState(() => new Animated.Value(0));
  const [reduced, setReduced] = useState(true);
  const [active, setActive] = useState(AppState.currentState === "active");
  const focused = useIsFocused();
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const motion = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced
    );
    const state = AppState.addEventListener("change", (s) =>
      setActive(s === "active")
    );
    return () => {
      motion.remove();
      state.remove();
    };
  }, []);
  useEffect(() => {
    if (reduced || !active || !focused) return;
    const loop = Animated.loop(
      Animated.timing(phase, {
        toValue: 1,
        duration: 1100,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      })
    );
    loop.start();
    return () => {
      loop.stop();
      phase.setValue(0);
    };
  }, [phase, active, focused, reduced]);
  const count = { dots: 3, skeleton: 1, grid: 9, spokes: 12 }[variant];
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={styles.frame}
    >
      {variant === "skeleton" ? (
        <View style={styles.track}>
          <Animated.View
            style={[
              styles.shine,
              {
                transform: [
                  {
                    translateX: phase.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-40, 180],
                    }),
                  },
                ],
              },
            ]}
          />
        </View>
      ) : (
        <View
          style={
            variant === "grid"
              ? styles.grid
              : variant === "spokes"
              ? styles.wheel
              : styles.row
          }
        >
          {Array.from({ length: count }, (_, i) => {
            const peak =
              0.12 +
              (variant === "grid"
                ? ((i % 3) + Math.floor(i / 3)) / 5
                : i / count) *
                0.7;
            const pulse = phase.interpolate({
              inputRange: [0, peak, Math.min(peak + 0.18, 0.99), 1],
              outputRange: [0.4, 1, 0.4, 0.4],
            });
            const angle = (i * Math.PI) / 6;
            return (
              <Animated.View
                key={i}
                style={[
                  styles.dot,
                  variant === "spokes" && {
                    position: "absolute",
                    width: 3,
                    height: 7,
                    left: 14 + 10 * Math.sin(angle),
                    top: 12 - 10 * Math.cos(angle),
                    transform: [{ rotate: i * 30 + "deg" }],
                  },
                  { opacity: pulse },
                  variant === "dots" && {
                    transform: [{ translateY: Animated.multiply(pulse, -7) }],
                  },
                ]}
              />
            );
          })}
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  frame: { alignItems: "center", justifyContent: "center", minHeight: 42 },
  row: { flexDirection: "row", gap: 5 },
  grid: { flexDirection: "row", flexWrap: "wrap", width: 29, gap: 4 },
  wheel: { height: 32, width: 32 },
  dot: { backgroundColor: "#458fee", width: 7, height: 7, borderRadius: 4 },
  track: {
    width: 180,
    height: 15,
    borderRadius: 8,
    backgroundColor: "#b9d1ee",
    overflow: "hidden",
  },
  shine: { width: 44, height: 15, backgroundColor: "#eaf4ff" },
});
