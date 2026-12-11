import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '../lib/api';

interface User {
  id: string;
  femoId: number;
  femoMail: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  coverUrl?: string;
  bio?: string;
  location?: string;
  website?: string;
  publicEmail?: string;
  phoneNumber?: string;
  birthday?: string;
  gender?: string;
  country?: string;
  city?: string;
  verified?: boolean;
  isCreator?: boolean;
  isBusiness?: boolean;
  profile?: {
    firstName: string;
    lastName: string;
    avatarUrl?: string;
    coverImage?: string;
    bio?: string;
    country?: string;
    city?: string;
    birthday?: string;
    gender?: string;
    skills?: string[];
    skillsPublic?: boolean;
    socials?: Record<string, string>;
    fieldVisibility?: Record<string, boolean>;
  };
  isVip?: boolean;
  vipExpiresAt?: string;
  isCreatorCertified?: boolean;
  roles?: string[];
  createdAt?: string;
  isOnboardingCompleted: boolean;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  mfaEnabled: boolean;
  stats?: {
    postsCount: number;
    followersCount: number;
    followingCount: number;
  };
  isUnder18: boolean;
  language?: string;
}

interface RegisterData {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  birthday: string;
  gender: string;
  country: string;
  termsAccepted: boolean;
  privacyAccepted: boolean;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean | null;
  login: (email: string, password: string) => Promise<void>;
  loginWithIdentifier: (identifier: string, password: string) => Promise<any>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => void;
  updateUserProfile: (updates: Partial<User>) => void;
  refreshUser: () => Promise<void>;
  authReady: boolean;
  isAuthLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    // Check for stored auth token on mount
    const storedToken = localStorage.getItem('femo_access_token') || localStorage.getItem('token');
    const storedUser = localStorage.getItem('femo_user');

    if (storedToken && storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser);
        setToken(storedToken);
        setUser(parsedUser);
        setIsAuthenticated(true);
        // Sync with backend to get latest state (onboarding status, age, etc.)
        setTimeout(() => {
          refreshUser();
        }, 100);
      } catch (e) {
        console.error('Failed to parse stored user', e);
        localStorage.removeItem('femo_user');
        localStorage.removeItem('femo_access_token');
        localStorage.removeItem('token');
        setIsAuthenticated(false);
      }
    } else {
      setIsAuthenticated(false);
    }
    setAuthReady(true);
  }, []);

  const login = async (email: string, password: string) => {
    try {
      const { data } = await api.post('/auth/login', { email, password });

      const authToken = data.access_token;
      const userData = data.user;

      // 1. Save token FIRST
      localStorage.setItem('femo_access_token', authToken);
      localStorage.setItem('token', authToken);
      localStorage.setItem('femo_user', JSON.stringify(userData));
      localStorage.setItem('profileCompleted', userData.isOnboardingCompleted ? 'true' : 'false');

      // 2. Update auth state SECOND
      setToken(authToken);
      setUser(userData);
      setIsAuthenticated(true);
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  };

  const loginWithIdentifier = async (identifier: string, password: string) => {
    try {
      const { data } = await api.post('/auth/login/identifier', {
        identifier: identifier.trim().toLowerCase(),
        password
      }, {
        headers: {
          'x-device-id': localStorage.getItem('deviceId') || 'web-default',
        }
      });

      if (data.mfaRequired) return data;

      const authToken = data.access_token;
      const userData = data.user;

      // 1. Save token FIRST
      localStorage.setItem('femo_access_token', authToken);
      localStorage.setItem('token', authToken);
      localStorage.setItem('femo_user', JSON.stringify(userData));
      localStorage.setItem('profileCompleted', userData.isOnboardingCompleted ? 'true' : 'false');

      // 2. Update auth state SECOND
      setToken(authToken);
      setUser(userData);
      setIsAuthenticated(true);

      return data;
    } catch (error) {
      // Never create a local/mock session when the real API rejects or is unavailable.
      // Keep the user signed out and surface the real error to the login form.
      console.error('Login request failed:', error);
      throw error;
    }
  };

  const register = async (registerData: RegisterData) => {
    try {
      const { data } = await api.post('/auth/register', registerData);

      const authToken = data.access_token;
      const userData = data.user;

      // 1. Save token FIRST
      localStorage.setItem('femo_access_token', authToken);
      localStorage.setItem('token', authToken);
      localStorage.setItem('femo_user', JSON.stringify(userData));
      localStorage.setItem('profileCompleted', userData.isOnboardingCompleted ? 'true' : 'false');

      // 2. Update auth state SECOND
      setToken(authToken);
      setUser(userData);
      setIsAuthenticated(true);
    } catch (error) {
      console.error('Registration error:', error);
      throw error;
    }
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setUser(null);
      setToken(null);
      setIsAuthenticated(false);
      localStorage.removeItem('femo_access_token');
      localStorage.removeItem('token');
      localStorage.removeItem('femo_user');
      localStorage.removeItem('profileCompleted');
    }
  };

  const updateUserProfile = async (updates: Partial<User>) => {
    if (user) {
      // 1. Optimistic Update (Local)
      const updatedUser = { ...user, ...updates };
      setUser(updatedUser);
      localStorage.setItem('femo_user', JSON.stringify(updatedUser));
      if (updatedUser.isOnboardingCompleted !== undefined) {
        localStorage.setItem('profileCompleted', updatedUser.isOnboardingCompleted ? 'true' : 'false');
      }

      // 2. Persist only editable profile metadata. Avatar and cover files are
      // saved by their multipart endpoints; never send base64 image data here.
      const payload: Record<string, any> = {};
      if (updates.username !== undefined) payload.username = updates.username;
      if (updates.website !== undefined) payload.website = updates.website;
      if (updates.publicEmail !== undefined) payload.publicEmail = updates.publicEmail;
      if (updates.phoneNumber !== undefined) payload.phoneNumber = updates.phoneNumber;
      if (updates.bio !== undefined) payload['profile.bio'] = updates.bio;
      if (updates.city !== undefined) payload['profile.city'] = updates.city;
      if (updates.location !== undefined) payload['profile.city'] = updates.location;
      if (updates.profile) {
        const profileUpdates = updates.profile as Record<string, any>;
        for (const key of ['bio', 'city', 'skills', 'socials', 'skillsPublic', 'fieldVisibility']) {
          if (profileUpdates[key] !== undefined) payload[`profile.${key}`] = profileUpdates[key];
        }
      }
      if (Object.keys(payload).length > 0) {
        try {
          await api.patch('/users/me/profile', payload);
        } catch (error) {
          console.error('Failed to sync profile update to backend:', error);
        }
      }
    }
  };

  const refreshUser = async () => {
    try {
      const { data } = await api.get('/users/me');
      const serverUser = data.user || data;
      setUser((currentUser) => {
        // Never let a partial /users/me response replace a known profile image
        // with an empty value during a hard refresh. Prefer the canonical
        // top-level avatarUrl, then the nested profile avatarUrl.
        const sameAccount = !!currentUser && String(currentUser.id) === String(serverUser.id);
        const currentAvatar = sameAccount
          ? (currentUser.avatarUrl || currentUser.profile?.avatarUrl)
          : undefined;
        const serverAvatar = serverUser.avatarUrl || serverUser.profile?.avatarUrl;
        const mergedUser = {
          ...(sameAccount ? currentUser : {}),
          ...serverUser,
          avatarUrl: serverAvatar || currentAvatar,
          profile: {
            ...(sameAccount ? currentUser?.profile : {}),
            ...(serverUser.profile || {}),
            avatarUrl: serverUser.profile?.avatarUrl || serverUser.avatarUrl || currentUser?.profile?.avatarUrl,
          },
        };
        localStorage.setItem('femo_user', JSON.stringify(mergedUser));
        return mergedUser;
      });
    } catch (error) {
      console.error('Refresh user error:', error);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        login,
        loginWithIdentifier,
        register,
        logout,
        updateUserProfile,
        refreshUser,
        authReady,
        isAuthLoading: !authReady
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};


