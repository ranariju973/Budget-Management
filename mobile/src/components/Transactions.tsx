import Loader from "./Loader";
import React, { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useResource, money } from "../lib/state";
import { Card, Label, Button, Choices, Field, ErrorMessage, s } from "./ui";
export default function Transactions({
  query = "",
  preview = false,
}: {
  query?: string;
  preview?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const compact = preview && !expanded;
  const [page, setPage] = useState(1),
    [type, setType] = useState("all"),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const dateQuery = /^\d{4}-\d{2}-\d{2}$/.test(from) ? `&from=${from}` : "";
  const toQuery = /^\d{4}-\d{2}-\d{2}$/.test(to) ? `&to=${to}` : "";
  const { data, error, loading } = useResource(
    `/transactions?${query}&page=${page}&limit=${
      compact ? 6 : 15
    }&type=${type}${dateQuery}${toQuery}`
  );
  const change = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(1);
  };
  return (
    <>
      <View style={s.row}>
        <Label large>
          {compact ? "Recent activity" : "Transaction history"}
        </Label>
        {compact && (
          <Button
            secondary
            title="View all"
            onPress={() => setExpanded(true)}
          />
        )}
      </View>
      {!compact && (
        <>
          <Choices
            values={[
              "all",
              "income",
              "expense",
              "borrow",
              "lend",
              "borrow_repayment",
              "lend_repayment",
            ]}
            value={type}
            onChange={change(setType)}
          />
          <Field
            label="From date (YYYY-MM-DD, optional)"
            value={from}
            onChangeText={change(setFrom)}
          />
          <Field
            label="To date (YYYY-MM-DD, optional)"
            value={to}
            onChangeText={change(setTo)}
          />
        </>
      )}
      <ErrorMessage message={error} />
      {loading && !data && (
        <Loader variant="skeleton" label="Loading transactions" />
      )}
      {data?.results?.length === 0 && (
        <Card>
          <Label>No transactions for these filters.</Label>
        </Card>
      )}
      {data?.results?.map((t: any) => (
        <Card key={t.id}>
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Label>{t.title}</Label>
              <Label muted>
                {t.date.slice(0, 10)} · {t.type.replaceAll("_", " ")}
              </Label>
            </View>
            <Label color={t.direction === "credit" ? "#46a874" : "#d46c64"}>
              {t.direction === "credit" ? "+" : "−"}
              {money(t.amount)}
            </Label>
          </View>
          {t.record_id && (
            <Button
              secondary
              title="View entry"
              onPress={() =>
                router.push({
                  pathname: "/record",
                  params: { kind: t.record_type, id: t.record_id },
                })
              }
            />
          )}
        </Card>
      ))}
      {!compact && (
        <View style={s.row}>
          <Button
            title="Previous"
            secondary
            disabled={page <= 1}
            onPress={() => setPage(page - 1)}
          />
          <Label>
            {page} / {Math.max(1, data?.pagination?.totalPages || 1)}
          </Label>
          <Button
            title="Next"
            secondary
            disabled={page >= (data?.pagination?.totalPages || 1)}
            onPress={() => setPage(page + 1)}
          />
        </View>
      )}
    </>
  );
}
