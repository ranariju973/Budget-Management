import React, { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Screen, Card, Label, Button, ErrorMessage } from "../components/ui";
import { useResource, paths, money } from "../lib/state";
import { EntryKind } from "../lib/native";
import {
  currentMonth,
  monthQuery,
  MonthPicker,
} from "../components/MonthPicker";
export default function Records() {
  const { kind = "expense", month: initial } = useLocalSearchParams<{
      kind: EntryKind;
      month?: string;
    }>(),
    [month, setMonth] = useState(initial || currentMonth());
  const { data, error } = useResource(
    `${paths[kind] || paths.expense}?${monthQuery(month)}`,
  );
  return (
    <Screen title={`${kind} entries`}>
      <Button secondary title="Back" onPress={() => router.back()} />
      <MonthPicker value={month} onChange={setMonth} />
      <ErrorMessage message={error} />
      {data?.map((r: any) => (
        <Card key={r._id}>
          <Label>
            {r.title || r.personName} · {money(r.amount)}
          </Label>
          <Label muted>
            {r.date?.slice(0, 10)}
            {r.isPaid ? " · Paid" : ""}
          </Label>
          <Button
            secondary
            title="Edit entry"
            onPress={() =>
              router.push({
                pathname: "/record",
                params: { kind, id: r._id, month },
              })
            }
          />
        </Card>
      ))}
    </Screen>
  );
}
