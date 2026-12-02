import Shell from '../design/components/Shell';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import useExpenseReminder from '../hooks/useExpenseReminder';
export default function Dashboard() {
  const { user, logout } = useAuth();
  const { darkMode, toggleTheme } = useTheme();
  const { search } = useLocation();
  useExpenseReminder();
  return <Shell initialSection={new URLSearchParams(search).get('section') === 'split' ? 'split' : 'dashboard'} user={user} theme={darkMode ? 'dark' : 'light'} toggleTheme={toggleTheme} onLogout={logout} />;
}
