import { API_BASE_URL } from '../config';

export const AdminRole = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  MANAGER_1: 'MANAGER_1',
  MANAGER_2: 'MANAGER_2',
  CEO: 'CEO',
  ADMIN: 'ADMIN',
  MANAGER: 'MANAGER',
  A_PLUS_ACCOUNTANT: 'A_PLUS_ACCOUNTANT',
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
  department?: string;
  jobTitle?: string;
}
const TOKEN_KEY = 'femo_admin_access_token';
const USER_KEY = 'femo_admin_user';
const leadershipRoles: AdminRoleType[] = [AdminRole.MANAGER_1, AdminRole.MANAGER_2, AdminRole.CEO, AdminRole.ADMIN, AdminRole.MANAGER];

export const canAccessAdminPath = (admin: AdminUser | null, path: string): boolean => {
  if (!admin) return false;
  if (admin.role === AdminRole.SUPER_ADMIN) return true;
  if (path === '/staff-salary' || path.startsWith('/staff-salary/')) return admin.role === AdminRole.A_PLUS_ACCOUNTANT;\n  if (path === '/tasks' || path.startsWith('/tasks/')) return true;
  if (path === '/staff' || path.startsWith('/staff/')) return false;
  if (leadershipRoles.includes(admin.role)) return true;
  if (path === '/' || path === '/inbox') return true;
  const department = (admin.department || '').toLowerCase();
  const access: Record<string, string[]> = {
    '/users': ['customer support', 'trust & safety', 'trust and safety', 'operations'],
    '/complaints': ['customer support', 'trust & safety', 'trust and safety', 'legal & compliance', 'legal and compliance'],
    '/kyc': ['kyc & verification', 'trust & safety', 'trust and safety', 'customer support', 'legal & compliance'],
    '/verifications': ['kyc & verification', 'trust & safety', 'trust and safety', 'customer support', 'legal & compliance'],
    '/marketplace': ['creator partnerships', 'sales & business development', 'sales and business development', 'operations'],
    '/payments': ['finance & accounting', 'finance and accounting'],
    '/ads': ['marketing', 'content & community', 'content and community', 'creator partnerships'],
    '/creators': ['creator partnerships', 'content & community', 'content and community', 'marketing'],
    '/ai-tools': ['engineering & development', 'engineering and development', 'product & design', 'product and design'],
    '/analytics': ['data & analytics', 'data and analytics', 'marketing', 'finance & accounting'],
    '/security': ['security', 'engineering & development', 'engineering and development', 'trust & safety', 'trust and safety'],
    '/settings': ['administration', 'operations', 'human resources'],
    '/performance': ['human resources', 'administration', 'operations'],
    '/moderation': ['trust & safety', 'trust and safety', 'content & community', 'content and community'],
  };
  const allowed = access[path];
  return !!allowed && allowed.some(value => department.includes(value));
};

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
