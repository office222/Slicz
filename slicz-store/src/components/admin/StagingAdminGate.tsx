import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Loader2, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getSession, login, logout, StagingApiError } from '@/lib/stagingApi';
import { STAGING_API_BASE_URL } from '@/lib/stagingMode';

/**
 * TEMPORARY staging-administrator gate.
 *
 * This is a single shared staging password validated by the Saveers PHP server.
 * It will be replaced by the permanent Saveers multi-user account-and-role
 * system. It does not touch the customer or merchant sign-in used elsewhere.
 *
 * The password is sent once and never stored anywhere in the browser.
 */
export const StagingAdminGate: React.FC<{
  children: (admin: string) => React.ReactNode;
}> = ({ children }) => {
  const [checking, setChecking] = useState(true);
  const [admin, setAdmin] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unreachable, setUnreachable] = useState(false);

  const restore = useCallback(async () => {
    setChecking(true);
    try {
      const session = await getSession();
      setAdmin(session.authenticated ? (session.admin ?? 'staging_admin') : null);
      setUnreachable(false);
    } catch (err) {
      setAdmin(null);
      setUnreachable(
        err instanceof StagingApiError &&
          (err.code === 'unreachable' || err.code === 'bad_response' || err.status === 404),
      );
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    restore();
  }, [restore]);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const session = await login(password);
      setPassword('');
      setAdmin(session.authenticated ? (session.admin ?? 'staging_admin') : null);
      if (!session.authenticated) setError('Sign-in failed. Check your details and try again later.');
    } catch {
      setPassword('');
      setError('Sign-in failed. Check your details and try again later.');
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    setBusy(true);
    try {
      await logout();
    } finally {
      setAdmin(null);
      setBusy(false);
    }
  };

  if (checking) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!admin) {
    return (
      <div className="mx-auto w-full max-w-md">
        {unreachable && (
          <div className="mb-5 rounded-2xl border border-amber-500/40 bg-amber-500/5 p-5 text-sm">
            <p className="inline-flex items-center gap-2 font-display font-bold text-amber-700 dark:text-amber-400">
              <ShieldAlert className="h-4 w-4" />
              Saveers staging service not reachable from here
            </p>
            <p className="mt-2 text-muted-foreground">
              The staging session cookie is intentionally restricted to the Saveers site, so this
              preview cannot sign in. Open these tools on the Saveers staging address to use them.
              Nothing is saved in this browser instead.
            </p>
            <p className="mt-2 text-xs text-muted-foreground">Service address: {STAGING_API_BASE_URL}</p>
          </div>
        )}

        <form onSubmit={signIn} className="rounded-2xl bg-card p-6 ring-1 ring-border">
          <h3 className="inline-flex items-center gap-2 font-display text-lg font-bold">
            <KeyRound className="h-5 w-5 text-primary" />
            Temporary staging administrator sign-in
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            These import and claim tools are locked until the Saveers server confirms your staging
            administrator session. This temporary shared password will be replaced by proper Saveers
            staff accounts and roles.
          </p>
          <div className="mt-5">
            <Label htmlFor="staging-admin-password">Staging administrator password</Label>
            <Input
              id="staging-admin-password"
              type="password"
              autoComplete="off"
              className="mt-1.5"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
          <Button type="submit" className="mt-5 w-full rounded-xl" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign in'}
          </Button>
          <p className="mt-3 text-center text-xs text-muted-foreground">
            The password is checked by the server and is never stored in this browser.
          </p>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card px-5 py-4 ring-1 ring-border">
        <p className="inline-flex items-center gap-2 text-sm">
          <ShieldCheck className="h-4 w-4 text-primary" />
          Signed in to the Saveers staging service as{' '}
          <span className="font-semibold">{admin}</span>
          <span className="text-muted-foreground">· temporary staging gate</span>
        </p>
        <Button variant="outline" className="rounded-xl" onClick={signOut} disabled={busy}>
          <LogOut className="mr-1.5 h-4 w-4" />
          Sign out
        </Button>
      </div>
      {children(admin)}
    </div>
  );
};

export default StagingAdminGate;
