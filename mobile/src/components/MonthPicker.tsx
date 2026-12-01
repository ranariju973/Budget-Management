import React from "react";
import { View } from "react-native";
import { Button, Label, s } from "./ui";
import { today } from "../lib/state";
export function currentMonth() {
  return today().slice(0, 7);
}
export function MonthPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (month: string) => void;
}) {
  const move = (n: number) => {
    const d = new Date(`${value}-15T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + n);
    onChange(d.toISOString().slice(0, 7));
  };
  return (
    <View style={s.row}>
      <Button secondary title="‹" onPress={() => move(-1)} />
      <Label>
        {new Date(`${value}-15T12:00:00Z`).toLocaleDateString("en-IN", {
          month: "long",
          year: "numeric",
          timeZone: "Asia/Kolkata",
        })}
      </Label>
      <Button secondary title="›" onPress={() => move(1)} />
    </View>
  );
}
export const monthQuery = (month: string) =>
  `month=${Number(month.slice(5))}&year=${month.slice(0, 4)}`;
