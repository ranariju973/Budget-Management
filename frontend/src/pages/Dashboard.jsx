import { useState, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, RefreshCw } from "lucide-react";
import Sidebar from "../components/layout/Sidebar";
import Navbar from "../components/layout/Navbar";
import BottomNav from "../components/layout/BottomNav";
import SummaryCards from "../components/dashboard/SummaryCards";
import IncomeSection from "../components/dashboard/IncomeSection";
import ExpenseSection from "../components/dashboard/ExpenseSection";
import BorrowSection from "../components/dashboard/BorrowSection";
import LendSection from "../components/dashboard/LendSection";
import MonthNavigator from "../components/dashboard/MonthNavigator";
import SpendingCharts from "../components/dashboard/SpendingCharts";
import SearchResults from "../components/search/SearchResults";
import SplitGroupSection from "../components/dashboard/SplitGroupSection";
import ErrorBoundary from "../components/common/ErrorBoundary";
import BudgetBalanceCard from "../components/finance/BudgetBalanceCard";
import TransactionHistory from "../components/finance/TransactionHistory";
import QuickEntry from "../components/finance/QuickEntry";
import useLiveFinance from "../hooks/useLiveFinance";
import useExpenseReminder from "../hooks/useExpenseReminder";
import { getCurrentMonthYear, monthNames } from "../utils/helpers";
import "../finance.css";
import BudgetGoals from "../components/finance/BudgetGoals";
import OutboxStatus from "../components/finance/OutboxStatus";

export default function Dashboard() {
  useExpenseReminder();
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState("dashboard"),
    [refreshKey, setRefreshKey] = useState(0),
    [quick, setQuick] = useState(null);
  const current = getCurrentMonthYear();
  const [month, setMonth] = useState(current.month),
    [year, setYear] = useState(current.year);
  const { data, error, loading, refresh } = useLiveFinance(
    month,
    year,
    refreshKey,
  );
  useEffect(() => {
    const token = sessionStorage.getItem("pendingInvite");
    if (token) {
      sessionStorage.removeItem("pendingInvite");
      navigate(`/join/${token}`);
    }
  }, [navigate]);
  const changed = useCallback(() => setRefreshKey((k) => k + 1), []);
  const props = { month, year, onDataChange: changed };
  const content = () => {
    switch (activeSection) {
      case "income":
        return <IncomeSection {...props} />;
      case "expenses":
        return <ExpenseSection {...props} />;
      case "borrowing":
        return <BorrowSection {...props} />;
      case "lending":
        return <LendSection {...props} />;
      case "goals":
        return <BudgetGoals month={month} year={year} />;
      case "charts":
        return <SpendingCharts month={month} year={year} />;
      case "search":
        return <SearchResults onClose={() => setActiveSection("dashboard")} />;
      case "split":
        return <SplitGroupSection />;
      default:
        return <TransactionHistory {...props} refreshKey={refreshKey} />;
    }
  };
  return (
    <div
      className="finance-app"
      style={{ minHeight: "100vh", background: "var(--color-surface-alt)" }}
    >
      <Sidebar
        activeSection={activeSection}
        setActiveSection={setActiveSection}
      />
      <div className="lg:ml-60 pb-28 lg:pb-0">
        <Navbar setActiveSection={setActiveSection} />
        <main className="finance-main">
          <OutboxStatus />
          <div className="finance-row dashboard-title">
            <div>
              <h1>Dashboard</h1>
            </div>
            <button
              className="finance-primary"
              onClick={() => setQuick("expense")}
            >
              <Plus size={18} />
              Quick add
            </button>
          </div>
          {activeSection === "dashboard" && (
            <BudgetBalanceCard
              balance={data?.summary?.remainingBalance}
              activity={data?.dailyActivity}
              onMidnight={refresh}
              period={`${monthNames[month - 1]} ${year}`}
            />
          )}
          {error && (
            <div role="status" className="finance-notice finance-row">
              <span>{error}</span>
              <button
                className="finance-icon-button"
                onClick={refresh}
                aria-label="Retry dashboard"
              >
                <RefreshCw size={17} />
              </button>
            </div>
          )}
          {!["split", "search"].includes(activeSection) && (
            <>
              <div className="finance-row month-toolbar">
                <MonthNavigator
                  month={month}
                  year={year}
                  onChange={(m, y) => {
                    setMonth(m);
                    setYear(y);
                  }}
                />
              </div>
              <SummaryCards
                summary={data?.summary}
                loading={loading}
                onAdd={setQuick}
                onSelect={setActiveSection}
              />
            </>
          )}
          <ErrorBoundary>
            <div
              className="finance-section"
              key={`${activeSection}-${refreshKey}`}
            >
              {content()}
            </div>
          </ErrorBoundary>
        </main>
      </div>
      <BottomNav
        activeSection={activeSection}
        setActiveSection={setActiveSection}
      />
      {quick && (
        <QuickEntry
          initialType={quick}
          onClose={() => setQuick(null)}
          onSaved={changed}
        />
      )}
    </div>
  );
}
