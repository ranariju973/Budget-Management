import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useState, useEffect } from "react";
import { router } from "expo-router";
import { Screen, Label, Card, Button, ErrorMessage } from "../../components/ui";
import Balance from "../../components/Balance";
import Transactions from "../../components/Transactions";
import {
  MonthPicker,
  currentMonth,
  monthQuery,
} from "../../components/MonthPicker";
import { useApp, useResource, money } from "../../lib/state";
export default function Home() {
  const { session, status, refresh } = useApp(),
    [month, setMonth] = useState(currentMonth);
  const { data, error } = useResource(`/dashboard?${monthQuery(month)}`);
  useEffect(() => { AsyncStorage.getItem("pendingInvite").then(async token => { if (token) { await AsyncStorage.removeItem("pendingInvite"); router.push({ pathname: "/join/[token]", params: { token } }); } }); }, []);
  const pending =
    status?.entries.filter((e: any) => e.state !== "synced").length || 0;
  return (
    <Screen
      title={`Hello, ${session?.name?.split(" ")[0] || "there"}.`}
    >
      <ErrorMessage message={error} />
      {status && !status.online && <Label muted>Offline · new entries will wait in your outbox.</Label>}
      {pending > 0 && (
        <Button
          secondary
          title={`${pending} entries waiting to sync · View outbox`}
          onPress={() => router.push("/profile")}
        />
      )}
      <Balance balance={data?.summary?.remainingBalance} activity={data?.dailyActivity} month={month} onMidnight={refresh} />
      <Label muted>TRACKING TOTALS · SELECTED MONTH</Label>
      <MonthPicker value={month} onChange={setMonth} />
      {(
        [
          ["Income", "income", "income"],
          ["Expenses", "expense", "totalExpenses"],
          ["Borrowed", "borrow", "totalBorrowing"],
          ["Lent", "lend", "totalLent"],
        ] as const
      ).map(([label, kind, key]) => (
        <Card key={kind}>
          <Label>{label}</Label>
          <Label large>{data?.summary ? money(data.summary[key]) : "—"}</Label>
          <Button
            secondary
            title={`+ Add ${kind}`}
            onPress={() => router.push({ pathname: "/add", params: { kind } })}
          />
          <Button
            secondary
            title="View entries"
            onPress={() =>
              router.push({ pathname: "/records", params: { kind, month } })
            }
          />
        </Card>
      ))}
      <Transactions key={month} query={monthQuery(month)} />
    </Screen>
  );
}
