import React, { useState } from 'react';
import { Loader2, LogIn, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { db } from '@/lib/db';

type Props = {
  title: string;
  description: string;
  defaultMode?: 'signin' | 'signup';
  onSignedIn?: () => void;
};

export const AuthPanel: React.FC<Props> = ({
  title,
  description,
  defaultMode = 'signin',
  onSignedIn,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup'>(defaultMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'signup') {
        const { data, error: signUpError } = await db.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
        });
        if (signUpError) throw new Error(signUpError.message);
        if (!data.session) {
          setNotice('Account created. Check your inbox to confirm your email, then sign in.');
          setMode('signin');
        } else {
          onSignedIn?.();
        }
      } else {
        const { error: signInError } = await db.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (signInError) throw new Error(signInError.message);
        onSignedIn?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md rounded-2xl bg-card p-7 ring-1 ring-border shadow-sm">
      <h1 className="font-display text-2xl font-extrabold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <Label htmlFor="auth-email">Email address</Label>
          <Input
            id="auth-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="auth-password">Password</Label>
          <Input
            id="auth-password"
            type="password"
            required
            minLength={8}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1.5"
          />
          {mode === 'signup' && (
            <p className="mt-1 text-xs text-muted-foreground">At least 8 characters.</p>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p className="rounded-xl bg-secondary px-4 py-3 text-sm text-secondary-foreground">
            {notice}
          </p>
        )}

        <Button type="submit" size="lg" disabled={busy} className="h-12 w-full rounded-xl">
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : mode === 'signup' ? (
            <>
              <UserPlus className="mr-2 h-4 w-4" />
              Create account
            </>
          ) : (
            <>
              <LogIn className="mr-2 h-4 w-4" />
              Sign in
            </>
          )}
        </Button>
      </form>

      <button
        type="button"
        onClick={() => {
          setMode(mode === 'signin' ? 'signup' : 'signin');
          setError(null);
        }}
        className="mt-5 w-full text-center text-sm font-semibold text-primary hover:underline"
      >
        {mode === 'signin' ? 'New here? Create an account' : 'Already have an account? Sign in'}
      </button>
    </div>
  );
};

export default AuthPanel;
