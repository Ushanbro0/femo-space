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

export const canAccessAdminPath = (admin: AdminUser | null, path: string): boolean => {
  if (!admin) return false;
  if (admin.role === AdminRole.SUPER_ADMIN) return true;
  if (path === '/staff-salary' || path.startsWith('/staff-salary/')) return admin.role === AdminRole.A_PLUS_ACCOUNTANT;
  if (path === '/tasks' || path.startsWith('/tasks/')) return admin.role === AdminRole.A_PLUS_ACCOUNTANT;
  if (path === '/staff' || path.startsWith('/staff/')) return false;
  const leadershipRoles: AdminRoleType[] = [AdminRole.MANAGER_1, AdminRole.MANAGER_2, AdminRole.CEO, AdminRole.ADMIN, AdminRole.MANAGER];
  if (leadershipRoles.includes(admin.role)) return true;
  if (path === '/' || path === '/inbox') return true;
  if (path === '/support' || path.startsWith('/support/') || path === '/account-center' || path.startsWith('/account-center/')) {
    const supportRoles: AdminRoleType[] = [AdminRole.SUPPORT_AGENT, AdminRole.ADMIN, AdminRole.MANAGER, AdminRole.MANAGER_1, AdminRole.MANAGER_2, AdminRole.CEO];
    return supportRoles.includes(admin.role);
  }
  const department = (admin.department || '').toLowerCase();
  const access: Record<string, string[]> = {
    '/users': ['customer support', 'trust & safety', 'trust and safety', 'operations'],
    '/complaints': ['customer support', 'trust & safety', 'trust and safety', 'legal & compliance', 'legal and compliance'],
    '/kyc': ['kyc & verification', 'trust & safety', 'trust and safety', 'customer support', 'legal & compliance'],
    '/verifications': ['kyc & verification', 'trust & safety', 'trust and safety', 'customer support', 'legal & compliance'],
    '/marketplace': ['creator partnerships', 'sales & business development', 'sales and business development', 'operations'],
    '/payments': ['finance & accounting', 'finance and accounting'],
    '/vip-purchases': ['finance & accounting', 'finance and accounting'],
    '/ads': ['marketing', 'content & community', 'content and community', 'creator partnerships'],
    '/monetization': ['finance & accounting', 'finance and accounting', 'creator partnerships', 'marketing'],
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
