import React, { useEffect, useState, useRef } from "react";
import { Alert } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Screen, Field, Button, ErrorMessage } from "../components/ui";
import { paths, today, useApp, useResource } from "../lib/state";
import { EntryKind } from "../lib/native";
export default function Record() {
  const { kind = "expense", id } = useLocalSearchParams<{
    kind: EntryKind;
    id: string;
  }>();
  const { api } = useApp();
  const { data, error: loadError } = useResource(
    `${paths[kind] || paths.expense}/${id}`,
  );
  const [title, setTitle] = useState(""),
    [amount, setAmount] = useState(""),
    [date, setDate] = useState(today),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const initialized = useRef("");
  useEffect(() => {
    if (data && initialized.current !== id) {
      initialized.current = id;
      setTitle(data.title || data.personName || "");
      setAmount(String(data.amount));
      setDate(data.date?.slice(0, 10));
      setReason(data.reason || "");
    }
  }, [data, id]);
  const debt = kind === "borrow" || kind === "lend";
  const action = async (method: string, suffix = "", body?: any) => {
    setBusy(true);
    try {
      await api(`${paths[kind]}/${id}${suffix}`, method, body);
      router.back();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen title={`Edit ${kind}`}>
      <Button secondary title="Back" onPress={() => router.back()} />
      <ErrorMessage message={loadError || error} />
      <Field
        label={debt ? "Person" : "Title"}
        value={title}
        onChangeText={setTitle}
      />
      <Field
        label="Amount (₹)"
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
      />
      <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} />
      {debt && <Field label="Reason" value={reason} onChangeText={setReason} />}
      <Button
        title="Save changes"
        disabled={busy || !data}
        onPress={() =>
          action("PUT", "", {
            amount,
            date,
            ...(debt ? { personName: title, reason } : { title }),
          })
        }
      />
      {debt && !data?.isPaid && (
        <Button
          secondary
          title="Mark as paid"
          disabled={busy}
          onPress={() =>
            Alert.alert(
              "Confirm repayment",
              kind === "borrow"
                ? "This settles the debt and creates its repayment expense."
                : "This settles the lent amount.",
              [
                { text: "Cancel" },
                {
                  text: "Confirm",
                  onPress: () =>
                    action("PATCH", "/mark-paid", { paidDate: today() }),
                },
              ],
            )
          }
        />
      )}
      <Button
        secondary
        title="Delete entry"
        disabled={busy}
        onPress={() =>
          Alert.alert(
            "Delete this entry?",
            "This removes the entry from your tracking totals and history.",
            [
              { text: "Cancel" },
              {
                text: "Delete",
                style: "destructive",
                onPress: () => action("DELETE"),
              },
            ],
          )
        }
      />
    </Screen>
  );
}
