import { FormEvent, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthShell } from '../components/AuthShell';
import { useAuth } from '../auth';

export function SignupPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const { signup } = useAuth();
  const navigate = useNavigate();

  const strength = useMemo(() => {
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    return score;
  }, [password]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') || '').trim();
    const email = String(data.get('email') || '').trim();
    const agreed = data.get('terms') === 'on';
    if (name.length < 2) { setError('Please enter your full name.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('Please enter a valid email address.'); return; }
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    if (password !== confirmPassword) { setError('Passwords do not match.'); return; }
    if (!agreed) { setError('Please agree to the Terms and Privacy Policy.'); return; }
    setLoading(true);
    try {
      await signup(name, email, password, String(data.get('familyName') || '').trim());
      setSuccess('Your family space is ready.');
      navigate('/library', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account creation failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      image="https://images.unsplash.com/photo-1515003197210-e0cd71810b5f?auto=format&fit=crop&w=1400&q=88"
      eyebrow="A legacy to share"
      message="Preserve the flavours. Remember the voices."
    >
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }}>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-terracotta">Start preserving</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">Create Your Family Space.</h1>
        <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
          <div>
            <label htmlFor="signup-name" className="mb-2 block text-sm font-bold">Full name</label>
            <div className="relative">
              <UserRound className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tamarind-muted" />
              <input id="signup-name" name="name" autoComplete="name" placeholder="Your full name" className="h-13 w-full rounded-2xl border border-clay bg-white py-3.5 pl-11 pr-4 text-sm outline-none transition placeholder:text-tamarind-muted/55 focus:border-terracotta focus:ring-4 focus:ring-terracotta/10" />
            </div>
          </div>
          <div>
            <label htmlFor="signup-email" className="mb-2 block text-sm font-bold">Email address</label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tamarind-muted" />
              <input id="signup-email" name="email" type="email" autoComplete="email" placeholder="you@example.com" className="h-13 w-full rounded-2xl border border-clay bg-white py-3.5 pl-11 pr-4 text-sm outline-none transition placeholder:text-tamarind-muted/55 focus:border-terracotta focus:ring-4 focus:ring-terracotta/10" />
            </div>
          </div>
          <div>
            <label htmlFor="signup-password" className="mb-2 block text-sm font-bold">Password</label>
            <div className="relative">
              <LockKeyhole className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tamarind-muted" />
              <input id="signup-password" name="password" value={password} onChange={(event) => setPassword(event.target.value)} type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="At least 8 characters" className="h-13 w-full rounded-2xl border border-clay bg-white py-3.5 pl-11 pr-12 text-sm outline-none transition placeholder:text-tamarind-muted/55 focus:border-terracotta focus:ring-4 focus:ring-terracotta/10" />
              <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-tamarind-muted hover:bg-parchment" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
            </div>
            {password && (
              <div className="mt-2">
                <div className="grid grid-cols-4 gap-1.5">{[1,2,3,4].map((level) => <span key={level} className={`h-1 rounded-full ${strength >= level ? (strength <= 1 ? 'bg-terracotta' : strength === 2 ? 'bg-turmeric' : 'bg-cardamom') : 'bg-clay'}`} />)}</div>
                <p className="mt-1.5 text-xs text-tamarind-muted">{strength <= 1 ? 'Weak password' : strength === 2 ? 'Fair password' : strength === 3 ? 'Strong password' : 'Excellent password'}</p>
              </div>
            )}
          </div>
          <div>
            <label htmlFor="confirm-password" className="mb-2 block text-sm font-bold">Confirm password</label>
            <div className="relative">
              <LockKeyhole className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tamarind-muted" />
              <input id="confirm-password" name="confirmPassword" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} type={showConfirm ? 'text' : 'password'} autoComplete="new-password" placeholder="Repeat your password" className={`h-13 w-full rounded-2xl border bg-white py-3.5 pl-11 pr-12 text-sm outline-none transition placeholder:text-tamarind-muted/55 focus:ring-4 ${confirmPassword && password !== confirmPassword ? 'border-terracotta focus:ring-terracotta/10' : 'border-clay focus:border-terracotta focus:ring-terracotta/10'}`} />
              <button type="button" onClick={() => setShowConfirm((value) => !value)} className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-tamarind-muted hover:bg-parchment" aria-label={showConfirm ? 'Hide password' : 'Show password'}>{showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
            </div>
            {confirmPassword && password !== confirmPassword && <p className="mt-1.5 text-xs text-terracotta">Passwords do not match.</p>}
          </div>
          <div>
            <label htmlFor="family-name" className="mb-2 block text-sm font-bold">Family name <span className="font-normal text-tamarind-muted">(optional)</span></label>
            <input id="family-name" name="familyName" placeholder="e.g. The Subramanian Family" className="h-13 w-full rounded-2xl border border-clay bg-white py-3.5 px-4 text-sm outline-none transition placeholder:text-tamarind-muted/55 focus:border-terracotta focus:ring-4 focus:ring-terracotta/10" />
          </div>
          <label className="flex items-start gap-3 pt-1 text-xs leading-5 text-tamarind-muted">
            <input type="checkbox" name="terms" className="mt-0.5 h-4 w-4 shrink-0 accent-terracotta" />
            <span>I agree to the <a href="/terms" className="font-bold text-tamarind">Terms</a> and <a href="/privacy" className="font-bold text-tamarind">Privacy Policy</a>.</span>
          </label>
          {error && <p role="alert" className="rounded-xl border border-terracotta/20 bg-terracotta/5 px-4 py-3 text-sm text-terracotta">{error}</p>}
          {success && <p role="status" className="rounded-xl border border-cardamom/20 bg-cardamom-soft px-4 py-3 text-sm text-cardamom">{success}</p>}
          <button type="submit" disabled={loading} className="flex h-14 w-full items-center justify-center rounded-full bg-terracotta text-sm font-bold text-white shadow-[0_16px_35px_-18px_rgba(200,90,50,.8)] transition hover:-translate-y-0.5 hover:bg-terracotta-dark disabled:cursor-not-allowed disabled:opacity-70">
            {loading ? <><LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> Creating...</> : 'Create Account'}
          </button>
        </form>
        <p className="mt-5 text-center text-sm text-tamarind-muted">Already have a family space? <Link to="/login" className="font-bold text-terracotta hover:underline">Login</Link></p>
      </motion.div>
    </AuthShell>
  );
}
