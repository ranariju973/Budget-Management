import React, { useMemo } from "react";
import { View } from "react-native";
import { Card, Label } from "./ui";
import { money } from "../lib/state";

type Expense = { date: string; amount: number; title?: string };
export default function SpendingOverview({
  expenses,
  month,
}: {
  expenses: Expense[];
  month: string;
}) {
  const { days, categories } = useMemo(() => {
    const [year, index] = month.split("-").map(Number);
    const days = Array<number>(new Date(year, index, 0).getDate()).fill(0);
    const sums = new Map<string, number>();
    for (const row of expenses) {
      const day = Number(row.date.slice(8, 10));
      if (day >= 1 && day <= days.length) days[day - 1] += Number(row.amount);
      const category = row.title || "Other";
      sums.set(category, (sums.get(category) || 0) + Number(row.amount));
    }
    return {
      days,
      categories: [...sums].sort((a, b) => b[1] - a[1]).slice(0, 3),
    };
  }, [expenses, month]);
  const peak = Math.max(1, ...days);
  return (
    <Card>
      <Label>Spending overview</Label>
      <Label large>{money(days.reduce((sum, v) => sum + v, 0))}</Label>
      <View
        accessible
        accessibilityLabel="Daily expenses for the selected month"
        style={{
          height: 72,
          gap: 3,
          flexDirection: "row",
          alignItems: "flex-end",
        }}
      >
        {days.map((n, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: Math.max(3, (72 * n) / peak),
              borderRadius: 4,
              backgroundColor: n ? "#448ce1" : "#a8c2df",
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Label muted>1</Label>
        <Label muted>{days.length}</Label>
      </View>
      {categories.length > 0 && <Label>Top categories</Label>}
      {categories.map(([name, sum]) => (
        <View
          key={name}
          style={{ flexDirection: "row", justifyContent: "space-between" }}
        >
          <Label muted>{name}</Label>
          <Label>{money(sum)}</Label>
        </View>
      ))}
    </Card>
  );
}
