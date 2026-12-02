import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { joinGroup } from '../services/splitGroupService';
import { JoinInvite } from '../design/components/Auth';
import toast from 'react-hot-toast';
export default function JoinGroup() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [busy, setBusy] = useState(false);
  useEffect(() => { sessionStorage.setItem('pendingInvite', token); }, [token]);
  const join = async () => {
    if (!isAuthenticated) { navigate('/login'); return; }
    if (busy) return;
    setBusy(true);
    try {
      const response = await joinGroup(token);
      sessionStorage.removeItem('pendingInvite');
      toast.success('Joined ' + (response.data.group?.name || 'the group'));
      navigate('/?section=split');
    } catch (e) { toast.error(e.response?.data?.message || 'Could not join this group'); }
    finally { setBusy(false); }
  };
  return <JoinInvite code={token} busy={busy} signedIn={isAuthenticated} onJoin={join} onDecline={() => { sessionStorage.removeItem('pendingInvite'); navigate('/'); }} />;
}
