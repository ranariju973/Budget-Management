import { useIsFocused } from "expo-router";
import React, { useEffect, useState } from "react";
import { AccessibilityInfo, AppState, Animated, Text, View } from "react-native";
import { money, today } from "../lib/state";
export default function Balance({ balance, activity, month, onMidnight }: {
  balance?: number;
  activity?: { date: string; credits: number; debits: number };
  month: string;
  onMidnight: () => void;
}) {
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState === "active");
  const [reduced, setReduced] = useState(true),
    [debit, setDebit] = useState(false);
  const [slide] = useState(() => new Animated.Value(0));
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced,
    );
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (reduced || !focused || !active) return;
    const timer = setInterval(() => {
      Animated.timing(slide, {
        toValue: -24,
        duration: 160,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        setDebit((v) => !v);
        slide.setValue(24);
        Animated.timing(slide, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }).start();
      });
    }, 4000);
    return () => {
      clearInterval(timer);
      slide.stopAnimation();
      slide.setValue(0);
    };
  }, [reduced, slide, focused, active]);
  const [day, setDay] = useState(today);
  useEffect(() => {
    const timer = setTimeout(
      () => {
        setDay(today());
        if (AppState.currentState === "active") onMidnight();
      },
      Date.parse(`${day}T00:00:00+05:30`) + 86400000 - Date.now() + 25,
    );
    const subscription = AppState.addEventListener("change", (state) => {
      setActive(state === "active");
      if (state === "active") setDay(today());
    });
    return () => { subscription.remove(); clearTimeout(timer); };
  }, [day, onMidnight]);
  const credit = activity?.date === day ? activity.credits : 0,
    debits = activity?.date === day ? activity.debits : 0;
  const line = (isDebit: boolean) => (
    <Text style={{ color: isDebit ? "#ffb0a8" : "#b4efb9", fontSize: 16 }}>
      {isDebit
        ? `Today’s debits −${activity ? money(debits) : "…"}`
        : `Today’s credits +${activity ? money(credit) : "…"}`}
    </Text>
  );
  return (
    <View
      style={{
        marginHorizontal: 10, marginTop: -25, borderWidth: 1, borderColor: "#70a5db", padding: 22,
        gap: 13,
        borderRadius: 28,
        backgroundColor: "#164b8a",
      }}
    >
      <Text style={{ color: "#cee5ff", fontSize: 15 }}>
        Budget balance · {new Date(month + "-15T12:00:00Z").toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
      </Text>
      <Text style={{ color: "#fff", fontSize: 43, fontWeight: "700" }}>
        {balance == null ? "—" : money(balance)}
      </Text>
      <View style={{ overflow: "hidden", gap: 9 }}>
        {reduced ? (
          <>
            {line(false)}
            {line(true)}
          </>
        ) : (
          <Animated.View style={{ transform: [{ translateY: slide }] }}>
            {line(debit)}
          </Animated.View>
        )}
      </View>
      <Text style={{ color: "#cee5ff", fontSize: 12, lineHeight: 18 }}>
        Daily activity resets at midnight India time.
      </Text>
    </View>
  );
}
