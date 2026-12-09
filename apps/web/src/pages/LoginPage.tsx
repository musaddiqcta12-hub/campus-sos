import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { authApi, getAuth } from '../lib/api';

const QUICK_VOLUNTEERS = [
  { email: 'volunteer1@campus.edu', password: 'Volunteer@123', label: 'Aarav · CPR' },
  { email: 'volunteer2@campus.edu', password: 'Volunteer@123', label: 'Diya · First aid' },
  { email: 'volunteer3@campus.edu', password: 'Volunteer@123', label: 'Kabir · CPR' },
  { email: 'volunteer4@campus.edu', password: 'Volunteer@123', label: 'Ananya · Basic' },
  { email: 'volunteer5@campus.edu', password: 'Volunteer@123', label: 'Rohan · First aid' },
];

export function LoginPage({ mode }: { mode: 'volunteer' | 'admin' }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const autoTried = useRef(false);

  const go = (role: string) => {
    navigate(role === 'ADMIN' || role === 'SECURITY' ? '/admin' : '/volunteer');
  };

  async function signIn(nextEmail = email, nextPassword = password) {
    setBusy(true);
    setError('');
    try {
      const result = await authApi.login(nextEmail, nextPassword);
      go(result.user.role);
    } catch (err: any) {
      setError(err.message ?? t('invalidLogin'));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const as = searchParams.get('as');
    if (mode === 'volunteer' && as && !autoTried.current) {
      autoTried.current = true;
      authApi.logout();
      const password = as.startsWith('security') ? 'Security@123' : 'Volunteer@123';
      signIn(as, password);
      return;
    }
    const auth = getAuth();
    if (auth) {
      go(auth.user.role);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const quick =
    mode === 'admin'
      ? [
          { email: 'admin@campus.edu', password: 'Admin@123', label: 'Campus Admin' },
          { email: 'security1@campus.edu', password: 'Security@123', label: 'Ravi · Security' },
        ]
      : QUICK_VOLUNTEERS;

  return (
    <div className="mx-auto grid min-h-[70vh] max-w-5xl items-center gap-10 py-10 lg:grid-cols-2">
      <div className="hidden lg:block">
        <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-sos">
          {mode === 'admin' ? 'Campus security' : 'Volunteer network'}
        </p>
        <h1 className="mt-4 text-4xl font-black leading-tight">
          {mode === 'admin'
            ? 'Every second is visible. Every responder is accountable.'
            : 'Be the reason someone gets help in 90 seconds.'}
        </h1>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
          {mode === 'admin'
            ? 'Live incidents, volunteer positions, first-aid kit inventory, QR posters and response-time analytics in one console.'
            : 'Go on duty with one tap. Receive the 3 nearest alerts, accept in 20 seconds, grab the closest kit and follow the route.'}
        </p>

        <div className="mt-8 grid grid-cols-3 gap-3">
          {[
            ['3', 'waves of responders'],
            ['20s', 'accept window'],
            ['540s', 'old baseline'],
          ].map(([value, label]) => (
            <div key={label} className="rounded-xl border border-line bg-panel p-4">
              <div className="text-xl font-black text-sos">{value}</div>
              <div className="mt-1 text-[10px] uppercase tracking-wider text-muted">{label}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-3xl border border-line bg-panel p-6 shadow-card sm:p-8">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-black">{t('loginTitle')}</h2>
            <p className="mt-1 text-xs text-muted">{t('loginSub')}</p>
          </div>
          <span className="rounded-full border border-sos/30 bg-sos/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-red-300">
            {mode === 'admin' ? 'Security' : 'Volunteer'}
          </span>
        </div>

        <form
          className="mt-6 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            signIn();
          }}
        >
          <div>
            <label className="label" htmlFor="email">
              {t('email')}
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="input"
              placeholder="volunteer1@campus.edu"
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="password">
              {t('password')}
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="input"
              placeholder="••••••••"
              required
            />
          </div>

          {error && (
            <div className="rounded-xl border border-sos/40 bg-sos/10 px-4 py-3 text-xs text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-sos px-4 py-3.5 text-sm font-black text-white hover:bg-red-600 disabled:opacity-60"
          >
            {busy ? t('signingIn') : t('signIn')}
          </button>
        </form>

        <div className="mt-7 border-t border-line pt-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
            {t('demoAccounts')}
          </p>
          <div className="mt-3 grid gap-2">
            {quick.map((account) => (
              <button
                key={account.email}
                type="button"
                onClick={() => {
                  setEmail(account.email);
                  setPassword(account.password);
                  signIn(account.email, account.password);
                }}
                className="flex items-center justify-between rounded-xl border border-line bg-ink px-3.5 py-3 text-left transition hover:border-sos/50"
              >
                <span>
                  <span className="block text-xs font-bold text-cream">{account.label}</span>
                  <span className="block font-mono text-[10px] text-muted">{account.email}</span>
                </span>
                <span className="text-sos">→</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between text-xs">
          <Link to="/" className="text-muted hover:text-cream">
            ← {t('backToHome')}
          </Link>
          <Link
            to={mode === 'admin' ? '/volunteer/login' : '/admin/login'}
            className="font-semibold text-sos hover:text-red-400"
          >
            {mode === 'admin' ? t('volunteerApp') : t('adminApp')}
          </Link>
        </div>
      </div>
    </div>
  );
}
