import { useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { api, tok } from './api';
import Auth from './pages/Auth.jsx';
import Dashboard from './pages/Dashboard.jsx';
import ShareGate from './pages/ShareGate.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!tok.get()) return setReady(true);
    api('/auth/me').then((d) => setUser(d.user)).catch(() => tok.clear()).finally(() => setReady(true));
  }, []);
  if (!ready) return null;
  const logout = () => { tok.clear(); setUser(null); };
  return (
    <Routes>
      <Route path="/s/:token" element={<ShareGate />} />
      <Route path="/login" element={user ? <Navigate to="/" /> : <Auth onAuth={setUser} />} />
      <Route path="/*" element={user ? <Dashboard user={user} onLogout={logout} /> : <Navigate to="/login" />} />
    </Routes>
  );
}
