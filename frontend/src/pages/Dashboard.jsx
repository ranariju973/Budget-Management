import Shell from '../design/components/Shell';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import useExpenseReminder from '../hooks/useExpenseReminder';
export default function Dashboard() {
  const { user, logout } = useAuth();
  const { darkMode, toggleTheme } = useTheme();
  useExpenseReminder();
  return <Shell initialSection={new URLSearchParams(window.location.search).get('section') === 'split' ? 'split' : 'dashboard'} user={user} theme={darkMode ? 'dark' : 'light'} toggleTheme={toggleTheme} onLogout={logout} />;
}
