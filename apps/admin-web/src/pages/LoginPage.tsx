import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { LockKeyhole, Moon, Sun } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useThemeMode } from '@/lib/theme';
import { Button, Field, LoadingBlock } from '@/components/ui';
import { errorMessage } from '@/lib/hooks';
import { BRAND_LOGO } from '@/lib/storage';

export function LoginPage() {
  const { staff, loading, signIn } = useAuth();
  const { name, setMode } = useThemeMode();
  const location = useLocation();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading) {
    return (
      <div className="login-screen">
        <LoadingBlock label="Checking your session…" />
      </div>
    );
  }

  if (staff) {
    const from = (location.state as { from?: string } | null)?.from ?? '/';
    return <Navigate to={from} replace />;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!code.trim()) {
      setError('Enter your staff access code or phone number.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(code.trim());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-screen">
      <button
        type="button"
        className="icon-btn login-theme"
        aria-label={name === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        onClick={() => setMode(name === 'dark' ? 'light' : 'dark')}
      >
        {name === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
      </button>
      <div className="login-card">
        <div className="login-brand">
          <img src={BRAND_LOGO} alt="Twin Cakery" />
          <div>
            <div className="eyebrow">Twin Cakery</div>
            <h1>Operations center</h1>
          </div>
        </div>
        <p className="login-copy">
          Orders, kitchen, stock, deliveries, catalogue, rewards and the website — in one place. Sign in with your
          administrator access code.
        </p>
        <form onSubmit={submit} className="login-form">
          <Field label="Staff access code or phone" hint="Demo administrator code: ADMIN1">
            <div className="input-with-icon">
              <LockKeyhole size={16} />
              <input
                className="input"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="ADMIN1"
                autoComplete="username"
                autoFocus
              />
            </div>
          </Field>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <Button type="submit" variant="strong" loading={busy} className="btn-block">
            Sign in to operations
          </Button>
        </form>
        <p className="login-note">
          Production, sales, care and rider teams use the Twin Cakery Ops mobile app. This workspace is for
          administrators.
        </p>
      </div>
    </div>
  );
}
