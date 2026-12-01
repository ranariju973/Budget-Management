import React, { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import * as Crypto from "expo-crypto";
import {
  Screen,
  Card,
  Field,
  Button,
  Choices,
  Label,
  ErrorMessage,
} from "../../components/ui";
import Native, { EntryKind } from "../../lib/native";
import { useApp, today } from "../../lib/state";
export default function Add() {
  const { kind } = useLocalSearchParams<{ kind?: EntryKind }>();
  return (
    <AddForm
      key={kind || "expense"}
      initialKind={
        kind && ["income", "expense", "borrow", "lend"].includes(kind)
          ? kind
          : "expense"
      }
    />
  );
}
function AddForm({ initialKind }: { initialKind: EntryKind }) {
  const { session, refresh } = useApp();
  const [kind, setKind] = useState<EntryKind>(initialKind),
    [title, setTitle] = useState(""),
    [amount, setAmount] = useState(""),
    [date, setDate] = useState(today),
    [reason, setReason] = useState(""),
    [id, setId] = useState(Crypto.randomUUID),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const save = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await Native.enqueue(
        session.userId,
        kind,
        JSON.stringify({
          clientEntryId: id,
          amount,
          date,
          ...(["borrow", "lend"].includes(kind)
            ? { personName: title, reason }
            : { title }),
        }),
      );
      setTitle("");
      setAmount("");
      setReason("");
      setId(Crypto.randomUUID());
      setMessage(
        "Saved on this phone. Upload will continue in the background.",
      );
      await refresh();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen
      title="Add an entry"
      subtitle="A few seconds now. A clearer picture later."
    >
      <Choices
        values={["income", "expense", "borrow", "lend"]}
        value={kind}
        onChange={(v) => setKind(v as EntryKind)}
      />
      <Card>
        <Field
          label={
            kind === "borrow" || kind === "lend" ? "Person’s name" : "Title"
          }
          value={title}
          onChangeText={setTitle}
          maxLength={200}
        />
        <Field
          label="Amount (₹)"
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
        />
        <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} />
        {["borrow", "lend"].includes(kind) && (
          <Field
            label="Reason (optional)"
            value={reason}
            onChangeText={setReason}
          />
        )}
        <ErrorMessage message={error} />
        {message && <Label color="#46a874">{message}</Label>}
        <Button
          title={busy ? "Saving…" : "Save entry"}
          disabled={busy || !title.trim() || !amount}
          onPress={save}
        />
      </Card>
    </Screen>
  );
}
