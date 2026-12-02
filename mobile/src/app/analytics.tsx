import React, { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Screen, Card, Label, Button, ErrorMessage } from "../components/ui";
import { useResource, money } from "../lib/state";
import {
  MonthPicker,
  currentMonth,
  monthQuery,
} from "../components/MonthPicker";
export default function Analytics() {
  const [month, setMonth] = useState(currentMonth);
  const { data, error } = useResource(
    `/budget-goals/chart-data?${monthQuery(month)}`,
  );
  const total =
    data?.categoryBreakdown?.reduce(
      (sum: number, r: any) => sum + Number(r.total),
      0,
    ) || 0;
  return (
    <Screen title="Spending, in perspective">
      <Button secondary title="Back" onPress={() => router.back()} />
      <MonthPicker value={month} onChange={setMonth} />
      <ErrorMessage message={error} />
      <Card>
        <Label muted>Total categorized expenses</Label>
        <Label large>{money(total)}</Label>
      </Card>
      {data?.categoryBreakdown?.map((r: any) => (
        <Card key={r.category}>
          <Label>
            {r.category} · {money(r.total)}
          </Label>
          <View
            accessible
            accessibilityLabel={`${Math.round((r.total / total) * 100)} percent of expenses`}
            style={{
              height: 10,
              borderRadius: 5,
              backgroundColor: "#367dcc",
              width: `${Math.max(1, (r.total / total) * 100)}%`,
            }}
          />
          <Label muted>
            {r.count} entries · {Math.round((r.total / total) * 100)}%
          </Label>
        </Card>
      ))}
      <Label large>Daily spending</Label>
      {data?.dailyTrend?.map((r: any) => (
        <Card key={r.day}>
          <Label>
            {month}-{String(r.day).padStart(2, "0")} · {money(r.total)}
          </Label>
        </Card>
      ))}
    </Screen>
  );
}
