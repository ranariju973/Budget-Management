import React, { useState } from "react";
import { Alert } from "react-native";
import { router } from "expo-router";
import {
  Screen,
  Card,
  Field,
  Label,
  Button,
  ErrorMessage,
} from "../components/ui";
import { useApp, useResource, money } from "../lib/state";
import {
  MonthPicker,
  currentMonth,
  monthQuery,
} from "../components/MonthPicker";
export default function Goals() {
  const { api } = useApp(),
    [month, setMonth] = useState(currentMonth),
    [category, setCategory] = useState(""),
    [limit, setLimit] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const { data, error: loadError } = useResource(
    `/budget-goals?${monthQuery(month)}`,
  );
  const action = async (path: string, method: string, body?: any) => {
    setBusy(true);
    try {
      await api(path, method, body);
      setError("");
      setCategory("");
      setLimit("");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen title="Budget goals">
      <Button secondary title="Back" onPress={() => router.back()} />
      <MonthPicker value={month} onChange={setMonth} />
      <ErrorMessage message={error || loadError} />
      <Card>
        <Field
          label="Category (matches the expense title)"
          value={category}
          onChangeText={setCategory}
        />
        <Field
          label="Monthly limit (₹)"
          value={limit}
          onChangeText={setLimit}
          keyboardType="decimal-pad"
        />
        <Button
          title="Save category limit"
          disabled={busy || !category.trim() || !(Number(limit) > 0)}
          onPress={() =>
            action("/budget-goals", "POST", {
              category,
              limit: Number(limit),
              month: Number(month.slice(5)),
              year: Number(month.slice(0, 4)),
            })
          }
        />
      </Card>
      {data?.map((g: any) => (
        <Card key={g._id}>
          <Label>{g.category}</Label>
          <Label color={g.exceeded ? "#d46c64" : undefined}>
            {money(g.spent)} / {money(g.limit)} · {g.percentage}%
          </Label>
          <Button
            secondary
            title="Edit limit"
            onPress={() => {
              setCategory(g.category);
              setLimit(String(g.limit));
            }}
          />
          <Button
            secondary
            title="Delete goal"
            onPress={() =>
              Alert.alert("Delete goal?", g.category, [
                { text: "Cancel" },
                {
                  text: "Delete",
                  onPress: () => action(`/budget-goals/${g._id}`, "DELETE"),
                },
              ])
            }
          />
        </Card>
      ))}
    </Screen>
  );
}
