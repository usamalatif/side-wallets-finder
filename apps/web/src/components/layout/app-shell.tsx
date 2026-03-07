'use client';

import { useEffect } from 'react';
import { Sidebar } from './sidebar';
import { TopBar } from './top-bar';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth';

const NO_SHELL_ROUTES = ['/login', '/register'];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuthStore();
  const noShell = NO_SHELL_ROUTES.includes(pathname);

  useEffect(() => {
    if (!noShell && !user) {
      router.replace('/login');
    }
  }, [noShell, user, router]);

  // Prevent content flash while redirecting
  if (!noShell && !user) return null;

  if (noShell) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        {children}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 ml-56 flex flex-col min-h-screen">
        <TopBar />
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
