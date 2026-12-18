import { Link } from 'react-router-dom';
import { BrandMark } from './Navbar';

export function Footer() {
  return (
    <footer className="border-t border-clay/70 bg-parchment px-5 py-12 lg:px-8">
      <div className="mx-auto grid max-w-[1200px] gap-10 md:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <Link to="/" aria-label="Andaaz Se home"><BrandMark /></Link>
          <p className="mt-5 max-w-sm text-sm leading-7 text-tamarind-muted">Preserving the recipes, voices, and intuitive traditions that make every family kitchen unique.</p>
        </div>
        <div>
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-terracotta">Explore</p>
          <div className="grid gap-3 text-sm font-semibold">
            <a href="/#story">About</a>
            <a href="/#features">Features</a>
            <a href="/#how-it-works">How It Works</a>
          </div>
        </div>
        <div>
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-terracotta">Family space</p>
          <div className="grid gap-3 text-sm font-semibold">
            <Link to="/login">Login</Link>
            <Link to="/signup">Sign Up</Link>
            <a href="mailto:hello@andaazse.com">Contact</a>
          </div>
        </div>
      </div>
      <div className="mx-auto mt-10 flex max-w-[1200px] flex-col gap-3 border-t border-clay pt-6 text-xs text-tamarind-muted sm:flex-row sm:items-center sm:justify-between">
        <span>© 2026 Andaaz Se. Made with care for family traditions.</span>
        <a href="/privacy">Privacy Policy</a>
      </div>
    </footer>
  );
}
