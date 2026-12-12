import { API_BASE_URL } from '../config';

export const AdminRole = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  MANAGER: 'MANAGER',
  SUPPORT_AGENT: 'SUPPORT_AGENT',
  COMPLAINT_SPECIALIST: 'COMPLAINT_SPECIALIST',
  GENERAL_STAFF: 'GENERAL_STAFF',
} as const;
export type AdminRoleType = typeof AdminRole[keyof typeof AdminRole];
export interface AdminUser {
  id: string;
  firstName: string;
  lastName: string;
  serviceNumber?: string;
  role: AdminRoleType;
}
const TOKEN_KEY = 'femo_admin_access_token';
const USER_KEY = 'femo_admin_user';

class AdminAuthService {
  async login(firstName: string, lastName: string, serviceNumber: string, secretKey: string): Promise<AdminUser | null> {
    const response = await fetch(`${API_BASE_URL}/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firstName, lastName, serviceNumber, secretKey }),
    });
    if (!response.ok) {
      let message = 'Admin authentication failed';
      try { const body = await response.json(); message = body.message || message; } catch { /* ignore */ }
      throw new Error(Array.isArray(message) ? message.join(', ') : message);
    }
    const result = await response.json();
    if (!result.access_token || !result.user) throw new Error('Invalid authentication response from server');
    sessionStorage.setItem(TOKEN_KEY, result.access_token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(result.user));
    return result.user as AdminUser;
  }
  logout() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  }
  getToken() { return sessionStorage.getItem(TOKEN_KEY); }
  getCurrentUser(): AdminUser | null {
    try {
      const token = this.getToken();
      const raw = sessionStorage.getItem(USER_KEY);
      if (!token || !raw) return null;
      const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (!payload.exp || payload.exp * 1000 <= Date.now()) { this.logout(); return null; }
      return JSON.parse(raw) as AdminUser;
    } catch { this.logout(); return null; }
  }
}
export const adminAuthService = new AdminAuthService();
