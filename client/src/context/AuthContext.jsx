import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from '../services/api.js';
import {
  firebaseLoginEmail,
  firebaseLoginGoogle,
  firebaseLogout,
  firebaseRegisterEmail,
  isFirebaseClientConfigured,
} from '../services/firebase.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [integrationStatus, setIntegrationStatus] = useState(null);

  const refreshNotificationsCount = useCallback(async () => {
    if (!getStoredToken()) {
      setUnreadCount(0);
      return;
    }
    try {
      const data = await api.getNotifications();
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Ignore transient errors
    }
  }, []);

  const hydrate = useCallback(async () => {
    try {
      const sys = await api.getSystemStatus().catch(() => null);
      if (sys?.integrations) setIntegrationStatus(sys.integrations);

      if (!getStoredToken()) {
        setUser(null);
        setLoading(false);
        return;
      }
      const me = await api.me();
      setUser(me.user);
      if (me.integrationStatus) setIntegrationStatus(me.integrationStatus);
      await refreshNotificationsCount();
    } catch {
      setStoredToken('');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [refreshNotificationsCount]);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const loginWithEmail = async ({ email, password }) => {
    if (isFirebaseClientConfigured && integrationStatus?.firebaseAuth === 'firebase-admin-live') {
      const idToken = await firebaseLoginEmail(email, password);
      const data = await api.exchangeFirebase({ idToken });
      setStoredToken(data.token || idToken);
      setUser(data.user);
      if (data.integrationStatus) setIntegrationStatus(data.integrationStatus);
      await refreshNotificationsCount();
      return data.user;
    }
    const data = await api.login({ email, password });
    setStoredToken(data.token);
    setUser(data.user);
    if (data.integrationStatus) setIntegrationStatus(data.integrationStatus);
    await refreshNotificationsCount();
    return data.user;
  };

  const registerWithEmail = async ({ name, email, password, campusId, department }) => {
    if (isFirebaseClientConfigured && integrationStatus?.firebaseAuth === 'firebase-admin-live') {
      const idToken = await firebaseRegisterEmail(name, email, password);
      const data = await api.exchangeFirebase({ idToken, name, campusId, department });
      setStoredToken(data.token || idToken);
      setUser(data.user);
      if (data.integrationStatus) setIntegrationStatus(data.integrationStatus);
      await refreshNotificationsCount();
      return data.user;
    }
    const data = await api.register({ name, email, password, campusId, department });
    setStoredToken(data.token);
    setUser(data.user);
    if (data.integrationStatus) setIntegrationStatus(data.integrationStatus);
    await refreshNotificationsCount();
    return data.user;
  };

  const loginWithGoogle = async () => {
    const googleSession = await firebaseLoginGoogle();
    const data = await api.exchangeFirebase({
      idToken: googleSession.idToken,
      name: googleSession.name,
      photoUrl: googleSession.photoUrl,
    });
    setStoredToken(data.token || googleSession.idToken);
    setUser(data.user);
    if (data.integrationStatus) setIntegrationStatus(data.integrationStatus);
    await refreshNotificationsCount();
    return data.user;
  };

  const logout = async () => {
    await firebaseLogout().catch(() => {});
    setStoredToken('');
    setUser(null);
    setUnreadCount(0);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        unreadCount,
        integrationStatus,
        isFirebaseClientConfigured,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        logout,
        refreshNotificationsCount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
