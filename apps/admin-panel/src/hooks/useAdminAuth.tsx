import React, { createContext, useContext, useState, useEffect } from 'react';
import { type AdminUser, adminAuthService } from '../services/adminAuth.service';
import { API_BASE_URL } from '../config';

interface AdminAuthContextType {
  admin: AdminUser | null;
  login: (firstName: string, lastName: string, serviceNumber: string, secretKey: string) => Promise<boolean>;
  logout: () => void;
  isLoading: boolean;
}
const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  useEffect(() => {
    const user = adminAuthService.getCurrentUser();
    const token = adminAuthService.getToken();
    if (!user || !token) { setIsLoading(false); return; }
    fetch(`${API_BASE_URL}/admin/dashboard`, { headers: { Authorization: `Bearer ${token}` } })
      .then(response => { if (!response.ok) throw new Error('Session expired'); setAdmin(user); })
      .catch(() => { adminAuthService.logout(); setAdmin(null); })
      .finally(() => setIsLoading(false));
  }, []);
  const login = async (firstName: string, lastName: string, serviceNumber: string, secretKey: string) => {
    try {
      const user = await adminAuthService.login(firstName, lastName, serviceNumber, secretKey);
      if (!user) return false;
      setAdmin(user);
      return true;
    } catch { return false; }
  };
  const logout = () => { adminAuthService.logout(); setAdmin(null); };
  return <AdminAuthContext.Provider value={{ admin, login, logout, isLoading }}>{children}</AdminAuthContext.Provider>;
};
export const useAdminAuth = () => {
  const context = useContext(AdminAuthContext);
  if (!context) throw new Error('useAdminAuth must be used within an AdminAuthProvider');
  return context;
};
