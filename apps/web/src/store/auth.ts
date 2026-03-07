import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { UserData } from '@/lib/api';

interface AuthState {
  user: UserData | null;
  token: string | null;
  setAuth: (user: UserData, token: string) => void;
  logout: () => void;
  isAuthenticated: () => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      setAuth: (user, token) => {
        localStorage.setItem('st_token', token);
        set({ user, token });
      },
      logout: () => {
        localStorage.removeItem('st_token');
        set({ user: null, token: null });
      },
      isAuthenticated: () => !!get().token,
    }),
    {
      name: 'shadowtrack-auth',
      partialize: (state) => ({ user: state.user, token: state.token }),
    }
  )
);
