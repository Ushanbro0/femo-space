import { API_BASE_URL } from '../config';

export const AdminRole = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  MANAGER: 'MANAGER',
  MANAGER_1: 'MANAGER_1',
  MANAGER_2: 'MANAGER_2',
  CEO: 'CEO',
  A_PLUS_ACCOUNTANT: 'A_PLUS_ACCOUNTANT',
  ADMIN: 'ADMIN',
  SUPPORT_AGENT: 'SUPPORT_AGENT',
  COMPLAINT_SPECIALIST: 'COMPLAINT_SPECIALIST',
  GENERAL_STAFF: 'GENERAL_STAFF',
} as const;

export type AdminRoleType = typeof AdminRole[keyof typeof AdminRole];
export interface AdminUser {
  id: string; firstName: string; lastName: string; serviceNumber: string;
  role: AdminRoleType; department?: string; jobTitle?: string; notes?: string; language?: string;
}

const TOKEN_KEY = 'femospace_admin_access_token';
const SESSION_KEY = 'admin_session';

class AdminAuthService {
  private currentUser: AdminUser | null = null;

  constructor() {
    try {
      const saved = localStorage.getItem(SESSION_KEY);
      if (saved) this.currentUser = JSON.parse(saved) as AdminUser;
    } catch {
      localStorage.removeItem(SESSION_KEY);
      this.currentUser = null;
    }
  }

  async login(firstName: string, lastName: string, serviceNumber: string, secretKey: string): Promise<AdminUser | null> {
    const response = await fetch(`${API_BASE_URL}/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firstName: firstName.trim(), lastName: lastName.trim(), serviceNumber: serviceNumber.trim(), secretKey }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.access_token || !result.user) {
      throw new Error(result.message || 'Admin authentication failed');
    }
    const user: AdminUser = {
      id: String(result.user.id),
      firstName: result.user.firstName || firstName.trim(),
      lastName: result.user.lastName || lastName.trim(),
      serviceNumber: serviceNumber.trim(),
      role: result.user.role as AdminRoleType,
      department: result.user.department || '',
      jobTitle: result.user.jobTitle || '',
    };
    localStorage.setItem(TOKEN_KEY, result.access_token);
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    this.currentUser = user;
    return user;
  }

  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  logout() {
    this.currentUser = null;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(SESSION_KEY);
  }

  getCurrentUser(): AdminUser | null {
    const token = this.getToken();
    if (!token) return null;
    return this.currentUser;
  }
}

export const adminAuthService = new AdminAuthService();
