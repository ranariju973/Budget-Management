import React, { useState } from "react";
import { Alert, Share } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  Screen,
  Card,
  Field,
  Label,
  Button,
  ErrorMessage,
} from "../components/ui";
import { useApp, useResource, money, today } from "../lib/state";
export default function Group() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    { api, session } = useApp(),
    { data, error: loadError } = useResource(`/split-groups/${id}`);
  const [name, setName] = useState<string | null>(null),
    [title, setTitle] = useState(""),
    [amount, setAmount] = useState(""),
    [paidBy, setPaidBy] = useState(session?.userId || ""),
    [date, setDate] = useState(today),
    [editing, setEditing] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const g = data?.group,
    admin = g?.members?.some(
      (m: any) => m.userId === session?.userId && m.role === "admin",
    );
  const action = async (suffix: string, method: string, body?: any) => {
    setBusy(true);
    try {
      setError("");
      return await api(`/split-groups/${id}${suffix}`, method, body);
    } catch (e: any) {
      setError(e.message);
      return null;
    } finally {
      setBusy(false);
    }
  };
  const confirm = (message: string, fn: () => void) =>
    Alert.alert(message, "Please confirm this group change.", [
      { text: "Cancel" },
      { text: "Confirm", onPress: fn },
    ]);
  return (
    <Screen
      title={g?.name || "Split group"}
      subtitle={g?.isSettled ? "Settled" : "Shared spending, clear balances."}
    >
      <Button secondary title="Back" onPress={() => router.back()} />
      <ErrorMessage message={error || loadError} />
      <Card>
        <Label large>{money(data?.settlement?.totalExpense)}</Label>
        <Label muted>Equal share: {money(data?.settlement?.fairShare)}</Label>
        {data?.settlement?.transfers?.map((t: any, i: number) => (
          <Label key={i}>
            {t.from.name} → {t.to.name}: {money(t.amount)}
          </Label>
        ))}
        {data?.settlement?.balances?.map((b: any) => (
          <Label key={b.userId}>
            {b.name} · paid {money(b.paid)} · balance {money(b.balance)}
          </Label>
        ))}
      </Card>
      {!g?.isSettled && (
        <Card>
          <Label large>{editing ? "Edit expense" : "Add shared expense"}</Label>
          <Field label="Title" value={title} onChangeText={setTitle} />
          <Field
            label="Amount (₹)"
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
          />
          <Field
            label="Date (YYYY-MM-DD)"
            value={date}
            onChangeText={setDate}
          />
          <Label muted>Paid by</Label>
          {g?.members?.map((m: any) => (
            <Button
              key={m.userId}
              title={m.name}
              secondary={paidBy !== m.userId}
              onPress={() => setPaidBy(m.userId)}
            />
          ))}
          <Button
            title="Save shared expense"
            disabled={busy || !title.trim() || !(Number(amount) > 0)}
            onPress={async () => {
              const result = await action(
                `/expenses${editing ? "/" + editing : ""}`,
                editing ? "PUT" : "POST",
                { title, amount: Number(amount), paidBy, date },
              );
              if (result) {
                setTitle("");
                setAmount("");
                setEditing("");
              }
            }}
          />
          {editing && (
            <Button
              secondary
              title="Cancel editing"
              onPress={() => {
                setEditing("");
                setTitle("");
                setAmount("");
              }}
            />
          )}
        </Card>
      )}
      {data?.expenses?.map((e: any) => (
        <Card key={e._id}>
          <Label>
            {e.title} · {money(e.amount)}
          </Label>
          <Label muted>
            {e.date?.slice(0, 10)} ·{" "}
            {g?.members?.find((m: any) => m.userId === e.paidBy)?.name}
          </Label>
          {!g?.isSettled && (admin || e.addedBy === session?.userId) && (
            <>
              <Button
                secondary
                title="Edit"
                onPress={() => {
                  setEditing(e._id);
                  setTitle(e.title);
                  setAmount(String(e.amount));
                  setDate(e.date.slice(0, 10));
                  setPaidBy(e.paidBy);
                }}
              />
              <Button
                secondary
                title="Delete expense"
                onPress={() =>
                  confirm("Delete shared expense?", () =>
                    action(`/expenses/${e._id}`, "DELETE"),
                  )
                }
              />
            </>
          )}
        </Card>
      ))}
      <Card>
        <Label large>Members</Label>
        {g?.members?.map((m: any) => (
          <Card key={m.userId}>
            <Label>
              {m.name} · {m.role}
            </Label>
            {admin && m.role !== "admin" && (
              <Button
                secondary
                title="Remove member"
                onPress={() =>
                  confirm(`Remove ${m.name}?`, () =>
                    action(`/remove/${m.userId}`, "DELETE"),
                  )
                }
              />
            )}
          </Card>
        ))}
        {admin && (
          <>
            <Field
              label="Group name"
              value={name ?? g?.name ?? ""}
              onChangeText={setName}
            />
            <Button
              secondary
              title="Rename group"
              disabled={busy}
              onPress={() => action("", "PUT", { name: name ?? g?.name })}
            />
            <Button
              secondary
              title="Create and share invite"
              disabled={busy}
              onPress={async () => {
                const result = await action("/invite", "POST");
                if (result)
                  await Share.share({
                    message: `${result.inviteLink}\nOpen in FinKart Preview: finkartexpo://join/${result.inviteToken}`,
                  });
              }}
            />
            {!g?.isSettled && (
              <Button
                secondary
                title="Mark group settled"
                onPress={() =>
                  confirm("Mark all balances settled?", () =>
                    action("/settle", "PATCH"),
                  )
                }
              />
            )}
            <Button
              secondary
              title="Delete group"
              onPress={() =>
                confirm("Delete this group and its expenses?", async () => {
                  if (await action("", "DELETE")) router.back();
                })
              }
            />
          </>
        )}
        <Button
          secondary
          title="Leave group"
          onPress={() =>
            confirm("Leave this group?", async () => {
              if (await action("/leave", "POST")) router.back();
            })
          }
        />
      </Card>
    </Screen>
  );
}
