import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { OAuthCallback as CallbackView } from '../design/components/Auth';

const OAuthCallback = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { setToken } = useAuth();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const token = new URLSearchParams(location.hash.slice(1)).get('token') || params.get('token');

    const handleOAuth = () => {
      if (token) {
        localStorage.setItem('token', token);
        setToken(token);
        toast.success('Successfully logged in with Google!');
        navigate(sessionStorage.getItem('pendingInvite') ? '/join/' + encodeURIComponent(sessionStorage.getItem('pendingInvite')) : '/', { replace: true });
      } else {
        toast.error('Google login failed. No token received.');
        navigate('/login');
      }
    };

    handleOAuth();
  }, [location, navigate, setToken]);

  return <CallbackView />;
};

export default OAuthCallback;
