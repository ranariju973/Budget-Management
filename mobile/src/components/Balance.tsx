import React, { useEffect, useState } from "react";
import { AccessibilityInfo, AppState, Animated, Text, View } from "react-native";
import { money, today } from "../lib/state";
export default function Balance({ balance, activity, month, onMidnight }: {
  balance?: number;
  activity?: { date: string; credits: number; debits: number };
  month: string;
  onMidnight: () => void;
}) {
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
    if (reduced) return;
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
  }, [reduced, slide]);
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
        padding: 25,
        gap: 13,
        borderRadius: 28,
        backgroundColor: "#174c38",
      }}
    >
      <Text style={{ color: "#c1dbce", fontSize: 15 }}>
        Budget balance · {new Date(month + "-15T12:00:00Z").toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
      </Text>
      <Text style={{ color: "#fff", fontSize: 35, fontWeight: "700" }}>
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
      <Text style={{ color: "#c1dbce", fontSize: 12, lineHeight: 18 }}>
        Daily activity resets at midnight India time.
      </Text>
    </View>
  );
}
