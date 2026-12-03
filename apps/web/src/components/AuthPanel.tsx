'use client';

import type { AuthConfig } from '@issuepilot/shared';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Github,
  KeyRound,
  Lock,
  Sparkles,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  ApiError,
  getAuthConfig,
  getCurrentUser,
  getGitHubOAuthUrl,
  loginWithPat,
} from '@/lib/api';

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_not_configured:
    'GitHub OAuth App credentials are not set in .env yet. Use a Personal Access Token below to sign in right away, or add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.',
  invalid_oauth_state: 'OAuth security verification failed. Please try signing in again.',
  oauth_exchange_failed: 'Failed to exchange the GitHub OAuth code for an access token.',
  access_denied: 'GitHub sign-in was cancelled.',
};

export function AuthPanel() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const authErrorCode = searchParams.get('authError');

  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [includePrivate, setIncludePrivate] = useState(false);
  const [showPatForm, setShowPatForm] = useState(false);
  const [patToken, setPatToken] = useState('');
  const [submittingPat, setSubmittingPat] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    authErrorCode ? AUTH_ERROR_MESSAGES[authErrorCode] || 'GitHub authentication failed.' : null,
  );

  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        const [user, authCfg] = await Promise.all([
          getCurrentUser().catch(() => null),
          getAuthConfig().catch(() => ({ oauthConfigured: false, patEnabled: true })),
        ]);
        if (!mounted) return;
        if (user) {
          router.replace('/dashboard');
          return;
        }
        setConfig(authCfg);
        if (!authCfg.oauthConfigured) {
          setShowPatForm(true);
        }
      } finally {
        if (mounted) {
          setCheckingSession(false);
        }
      }
    }

    void init();
    return () => {
      mounted = false;
    };
  }, [router]);

  const handlePatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmittingPat(true);

    try {
      await loginWithPat(patToken);
      router.push('/dashboard');
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Could not connect to IssuePilot API. Make sure the backend is running.');
      }
    } finally {
      setSubmittingPat(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
        <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent" />
        <p className="mt-3 text-sm text-slate-400">Checking session...</p>
      </div>
    );
  }

  const oauthReady = config?.oauthConfigured ?? false;

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-2xl shadow-black/40 backdrop-blur-sm sm:p-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">Connect your GitHub account</h2>
          <p className="mt-1 text-sm text-slate-400">
            Select any open-source or authorized repository to explore.
          </p>
        </div>
        <div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30 sm:flex">
          <Sparkles className="h-5 w-5" />
        </div>
      </div>

      {errorMessage && (
        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="mt-6 space-y-4">
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-sm transition hover:border-slate-700">
          <input
            type="checkbox"
            checked={includePrivate}
            onChange={(e) => setIncludePrivate(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-700 bg-slate-900 text-indigo-500 focus:ring-indigo-500"
          />
          <div>
            <div className="flex items-center gap-1.5 font-medium text-slate-200">
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              Authorize private repositories (<code className="text-xs text-indigo-300">repo</code> scope)
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Leave unchecked to grant public-repository access only.
            </p>
          </div>
        </label>

        {oauthReady ? (
          <a
            href={getGitHubOAuthUrl(includePrivate)}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-slate-200"
          >
            <Github className="h-4 w-4" />
            Continue with GitHub OAuth
          </a>
        ) : (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            GitHub OAuth is awaiting <code className="text-amber-100">GITHUB_CLIENT_ID</code> /{' '}
            <code className="text-amber-100">GITHUB_CLIENT_SECRET</code> in <code className="text-amber-100">.env</code>.
            Use a Personal Access Token below for instant local access.
          </div>
        )}

        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowPatForm((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950/50 px-3.5 py-2.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
          >
            <span className="flex items-center gap-2">
              <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
              Sign in with Personal Access Token (Dev Quickstart)
            </span>
            {showPatForm ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showPatForm && (
            <form
              onSubmit={handlePatSubmit}
              className="mt-3 space-y-3 rounded-xl border border-slate-800 bg-slate-950/80 p-4"
            >
              <div>
                <label htmlFor="pat-input" className="block text-xs font-medium text-slate-300">
                  GitHub Personal Access Token
                </label>
                <input
                  id="pat-input"
                  type="password"
                  value={patToken}
                  onChange={(e) => setPatToken(e.target.value)}
                  placeholder="ghp_... or github_pat_..."
                  required
                  className="mt-1.5 w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 font-mono text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                  Encrypted at rest with AES-256-GCM. Use <code className="text-slate-300">public_repo</code> for open-source exploration, or add <code className="text-slate-300">repo</code> for private repos.
                </p>
              </div>
              <button
                type="submit"
                disabled={submittingPat || !patToken.trim()}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submittingPat ? 'Verifying with GitHub...' : 'Verify & Connect'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
