import { FormEvent, useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthShell } from '../components/AuthShell';
import { useAuth } from '../auth';

export function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') || '').trim();
    const password = String(data.get('password') || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      await login(email, password);
      setSuccess('Welcome back.');
      navigate('/library', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      image="https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=1400&q=88"
      eyebrow="The family kitchen"
      message="Every recipe begins with a memory."
    >
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }}>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-terracotta">Welcome back</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">Return to your family archive.</h1>
        <form onSubmit={submit} className="mt-9 space-y-5" noValidate>
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-bold">Email address</label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tamarind-muted" />
              <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" className="h-14 w-full rounded-2xl border border-clay bg-white pl-11 pr-4 text-sm outline-none transition placeholder:text-tamarind-muted/55 focus:border-terracotta focus:ring-4 focus:ring-terracotta/10" />
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor="password" className="text-sm font-bold">Password</label>
              <button type="button" className="text-xs font-bold text-terracotta">Forgot password?</button>
            </div>
            <div className="relative">
              <LockKeyhole className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tamarind-muted" />
              <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" className="h-14 w-full rounded-2xl border border-clay bg-white pl-11 pr-12 text-sm outline-none transition placeholder:text-tamarind-muted/55 focus:border-terracotta focus:ring-4 focus:ring-terracotta/10" />
              <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-tamarind-muted hover:bg-parchment" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <label className="flex items-center gap-3 text-sm text-tamarind-muted">
            <input type="checkbox" name="remember" className="h-4 w-4 rounded border-clay accent-terracotta" />
            Remember me
          </label>
          {error && <p role="alert" className="rounded-xl border border-terracotta/20 bg-terracotta/5 px-4 py-3 text-sm text-terracotta">{error}</p>}
          {success && <p role="status" className="rounded-xl border border-cardamom/20 bg-cardamom-soft px-4 py-3 text-sm text-cardamom">{success}</p>}
          <button type="submit" disabled={loading} className="flex h-14 w-full items-center justify-center rounded-full bg-terracotta text-sm font-bold text-white shadow-[0_16px_35px_-18px_rgba(200,90,50,.8)] transition hover:-translate-y-0.5 hover:bg-terracotta-dark disabled:cursor-not-allowed disabled:opacity-70">
            {loading ? <><LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> Signing in...</> : 'Login'}
          </button>
        </form>
        <p className="mt-7 text-center text-sm text-tamarind-muted">New to Andaaz Se? <Link to="/signup" className="font-bold text-terracotta hover:underline">Create an account</Link></p>
      </motion.div>
    </AuthShell>
  );
}
