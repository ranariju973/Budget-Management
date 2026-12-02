import { nativeAvailable, nativeRequest } from '../services/nativeBridge';
import Auth from '../design/components/Auth';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { getGoogleAuthUrl } from '../services/api';
export default function Login({ register = false }) {
  const { login, signup } = useAuth();
  const navigate = useNavigate();
  return <Auth mode={register ? 'signup' : 'login'} setMode={mode => navigate('/' + mode)}
    onAuth={async ({ name, email, password }) => {
      if (register) await signup(name, email, password); else await login(email, password);
      const invite = sessionStorage.getItem('pendingInvite');
      navigate(invite ? '/join/' + encodeURIComponent(invite) : '/');
    }}
    onGoogle={() => { if (nativeAvailable()) nativeRequest('/native/google', 'POST'); else window.location.href = getGoogleAuthUrl(); }} />;
}
