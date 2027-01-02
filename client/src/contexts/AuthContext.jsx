import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

function safeSaveUser(userObj) {
  if (!userObj) return;
  try {
    const slimUser = { ...userObj };
    if (typeof slimUser.avatar_url === 'string' && slimUser.avatar_url.startsWith('data:') && slimUser.avatar_url.length > 2048) {
      delete slimUser.avatar_url;
    }
    localStorage.setItem('user', JSON.stringify(slimUser));
  } catch (e) {
    console.warn('Could not persist user object to localStorage:', e.message);
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      localStorage.removeItem('user');
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      api.get('/auth/me')
        .then(data => {
          if (data?.user) {
            setUser(data.user);
            safeSaveUser(data.user);
          }
        })
        .catch((err) => {
          if (err?.status === 401 || err?.status === 403) {
            logout();
          }
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = useCallback(async (email, password) => {
    const data = await api.post('/auth/login', { email, password });
    try {
      localStorage.setItem('token', data.token);
      if (data.refreshToken) localStorage.setItem('refreshToken', data.refreshToken);
    } catch (e) {
      console.warn('Could not persist token to localStorage:', e.message);
    }
    safeSaveUser(data.user);
    setUser(data.user);
    return data.user;
  }, []);

  const completeLogin = useCallback((data) => {
    try {
      localStorage.setItem('token', data.token);
      if (data.refreshToken) localStorage.setItem('refreshToken', data.refreshToken);
    } catch (e) {
      console.warn('Could not persist token to localStorage:', e.message);
    }
    safeSaveUser(data.user);
    setUser(data.user);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    setUser(null);
  }, []);

  const updateUser = useCallback((updates) => {
    setUser(prev => {
      const updated = { ...prev, ...updates };
      safeSaveUser(updated);
      return updated;
    });
  }, []);

  const value = {
    user,
    loading,
    login,
    completeLogin,
    logout,
    updateUser,
    isAuthenticated: !!user,
    isEmployee: user?.role === 'employee',
    isManager: ['manager', 'controller', 'admin', 'boss'].includes(user?.role),
    isController: ['controller', 'manager', 'admin', 'boss'].includes(user?.role),
    isBoss: user?.role === 'boss' || user?.employee_id === 'ADMIN001' || user?.email === 'boss@safesolutions.com',
    isSysAdmin: ['admin', 'manager', 'controller', 'boss'].includes(user?.role),
    isAdmin: ['admin', 'boss', 'controller', 'manager'].includes(user?.role),
    isSuperAdmin: ['admin', 'boss', 'controller', 'manager'].includes(user?.role),
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
