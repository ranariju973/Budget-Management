import React from "react";
import { router } from "expo-router";
import { Screen, Card, Label, Button } from "../../components/ui";
export default function Tools() {
  return (
    <Screen
      title="A wider view"
      subtitle="Explore your spending and plan what comes next."
    >
      {(
        [
          ["Search", "Find income, expenses and people.", "/search"],
          ["Analytics", "See where your money goes.", "/analytics"],
          ["Split groups", "Share expenses and settle together.", "/groups"],
          [
            "Budget goals",
            "Set limits for your spending categories.",
            "/goals",
          ],
        ] as const
      ).map(([title, text, route]) => (
        <Card key={title}>
          <Label large>{title}</Label>
          <Label muted>{text}</Label>
          <Button
            secondary
            title={`Open ${title.toLowerCase()}`}
            onPress={() => router.push(route)}
          />
        </Card>
      ))}
    </Screen>
  );
}
