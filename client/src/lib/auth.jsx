import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!localStorage.getItem('sf_token')) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
    } catch {
      localStorage.removeItem('sf_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const login = async (token) => {
    localStorage.setItem('sf_token', token);
    await refresh();
  };
  const logout = () => {
    localStorage.removeItem('sf_token');
    setUser(null);
  };

  const isAdmin = !!user && (user.user_type === 'ADMIN' || user.roles?.includes('ADMIN'));
  const isFaculty = user?.user_type === 'FACULTY';
  const isStudent = user?.user_type === 'STUDENT';

  return <AuthContext.Provider value={{ user, loading, login, logout, refresh, isAdmin, isFaculty, isStudent }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
