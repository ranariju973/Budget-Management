import React, { useState } from "react";
import { Screen } from "../../components/ui";
import Transactions from "../../components/Transactions";
import {
  MonthPicker,
  currentMonth,
  monthQuery,
} from "../../components/MonthPicker";
export default function History() {
  const [month, setMonth] = useState(currentMonth);
  return (
    <Screen title="Your activity">
      <MonthPicker value={month} onChange={setMonth} />
      <Transactions key={month} query={monthQuery(month)} />
    </Screen>
  );
}
