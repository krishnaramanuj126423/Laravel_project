import React, { useState } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import type { BootstrapStatus } from '../services/api';
import { loginAdminAccount, setupAdminAccount } from '../services/api';
import type { UserAccount } from '../types/cms';

interface LoginViewProps {
  bootstrap: BootstrapStatus;
  onAuthenticated: (token: string, user: UserAccount) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  bootstrap,
  onAuthenticated,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // First-run single Admin setup (shown only if no Admin exists yet)
  const [adminUsername, setAdminUsername] = useState('');
  const [studioName, setStudioName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isFirstRunSetup = !bootstrap.adminConfigured;

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!identifier.trim() || !password) {
      setError('Enter your Admin username or email and password.');
      return;
    }
    try {
      setLoading(true);
      const data = await loginAdminAccount({
        identifier: identifier.trim(),
        password,
      });
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      setLoading(true);
      const data = await setupAdminAccount({
        username: adminUsername.trim(),
        email: adminEmail.trim(),
        companyName: studioName.trim() || 'AI Website Studio',
        password: adminPassword,
      });
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not set up Admin account.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen light-studio-bg text-slate-900 flex flex-col">
      {/* Minimal Top Bar */}
      <header className="border-b border-slate-200 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-8">
          <span className="font-display text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Studio AI
          </span>
          <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
            Admin Access
          </span>
        </div>
      </header>

      {/* Centered Light White Admin Login */}
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="mb-6 flex items-center gap-2 text-xs font-medium text-blue-700">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Administrator Login</span>
          </div>

          {error && (
            <p
              role="alert"
              className="mb-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              {error}
            </p>
          )}

          {isFirstRunSetup ? (
            <form onSubmit={handleAdminSetup} className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
                  Create Admin Account
                </h1>
                <p className="mt-1.5 text-sm text-slate-500">
                  Set up your administrator login to enter the AI website development workspace.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Studio Name
                </label>
                <input
                  type="text"
                  required
                  value={studioName}
                  onChange={(e) => setStudioName(e.target.value)}
                  placeholder="AI Website Studio"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Admin Username
                  </label>
                  <input
                    type="text"
                    required
                    value={adminUsername}
                    onChange={(e) => setAdminUsername(e.target.value)}
                    placeholder="admin"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Admin Email
                  </label>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@studio.com"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Password (min 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <span>{loading ? 'Creating Account...' : 'Create Admin & Continue'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
                  Admin Sign In
                </h1>
                <p className="mt-1.5 text-sm text-slate-500">
                  Sign in to access your Gemini AI website development assistant.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Username or Email
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter admin username or email"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <span>{loading ? 'Signing In...' : 'Sign In'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
