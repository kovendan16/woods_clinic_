import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api } from '../api.js';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = loading, null = signed out

  const refresh = useCallback(async () => {
    try {
      const d = await api('/auth/me');
      setUser(d.user);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
  };

  return <AuthCtx.Provider value={{ user, setUser, refresh, logout }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

export const can = (user, perm) => Boolean(user && (user.role === 'admin' || user.permissions?.[perm]));

/** Shows children only to signed-in staff (and optionally a permission). */
export function RequireStaff({ children, perm }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (user === undefined) return <div style={{ padding: 40 }} className="muted">Loading…</div>;
  if (!user) return <Navigate to="/staff/login" replace state={{ from: loc.pathname }} />;
  if (perm && !can(user, perm)) {
    return <div className="panel pad"><h1 className="h3">No access</h1><p className="muted" style={{ marginTop: 8 }}>Ask the admin to give you access to this section.</p></div>;
  }
  return children;
}
