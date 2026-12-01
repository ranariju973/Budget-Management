import React, { useState } from "react";
import { router } from "expo-router";
import {
  Screen,
  Card,
  Field,
  Label,
  Button,
  ErrorMessage,
} from "../components/ui";
import { useApp, useResource } from "../lib/state";
export default function Groups() {
  const { api } = useApp(),
    { data, error: loadError } = useResource("/split-groups");
  const [name, setName] = useState(""),
    [invite, setInvite] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    try {
      const g = await api("/split-groups", "POST", { name });
      setName("");
      router.push({ pathname: "/group", params: { id: g._id } });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen title="Split together">
      <Button secondary title="Back" onPress={() => router.back()} />
      <ErrorMessage message={error || loadError} />
      <Card>
        <Field label="New group name" value={name} onChangeText={setName} />
        <Button
          title="Create group"
          disabled={busy || !name.trim()}
          onPress={create}
        />
      </Card>
      <Card>
        <Field
          label="Invite link or token"
          value={invite}
          onChangeText={setInvite}
          autoCapitalize="none"
        />
        <Button
          secondary
          title="Open invitation"
          disabled={!invite.trim()}
          onPress={() =>
            router.push({
              pathname: "/join/[token]",
              params: {
                token: invite.trim().split("/").pop()?.split("?")[0] || "",
              },
            })
          }
        />
      </Card>
      {data?.map((g: any) => (
        <Card key={g._id}>
          <Label large>{g.name}</Label>
          <Label muted>
            {g.members?.length} members · {g.isSettled ? "Settled" : "Active"}
          </Label>
          <Button
            secondary
            title="Open group"
            onPress={() =>
              router.push({ pathname: "/group", params: { id: g._id } })
            }
          />
        </Card>
      ))}
    </Screen>
  );
}
