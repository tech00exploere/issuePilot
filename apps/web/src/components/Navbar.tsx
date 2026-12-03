'use client';

import type { AuthUser } from '@issuepilot/shared';
import { Compass, FolderGit2, Lock, LogOut, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { logout } from '@/lib/api';

interface NavbarProps {
  user: AuthUser | null;
}

export function Navbar({ user }: NavbarProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
      router.push('/');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#090d16]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href={user ? '/dashboard' : '/'} className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400 ring-1 ring-indigo-500/40">
              <Compass className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight text-white">
              Issue<span className="text-indigo-400">Pilot</span>
            </span>
          </Link>

          {user && (
            <nav className="hidden items-center gap-1 sm:flex">
              <Link
                href="/dashboard"
                className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800/70 hover:text-white"
              >
                <FolderGit2 className="h-4 w-4 text-slate-400" />
                Repositories
              </Link>
            </nav>
          )}
        </div>

        {user && (
          <div className="flex items-center gap-3">
            <span
              className={`hidden items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 sm:inline-flex ${
                user.hasPrivateScope
                  ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30'
                  : 'bg-slate-800 text-slate-300 ring-slate-700'
              }`}
              title={
                user.hasPrivateScope
                  ? 'Authorized for public and private repositories'
                  : 'Authorized for public repositories only'
              }
            >
              {user.hasPrivateScope ? (
                <Lock className="h-3 w-3" />
              ) : (
                <ShieldCheck className="h-3 w-3" />
              )}
              {user.hasPrivateScope ? 'Public + Private' : 'Public Repos'}
            </span>

            <div className="flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/70 py-1 pl-1.5 pr-3">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.username}
                  className="h-6 w-6 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">
                  {user.username.slice(0, 1).toUpperCase()}
                </div>
              )}
              <span className="text-xs font-medium text-slate-200">@{user.username}</span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{signingOut ? 'Signing out...' : 'Sign out'}</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
