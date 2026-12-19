import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const navLinks = [
  { label: 'Home', href: '/' },
  { label: 'Our Story', href: '/#story' },
  { label: 'How It Works', href: '/#how-it-works' },
  { label: 'Features', href: '/#features' },
];

export function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className={`relative flex h-9 w-9 items-center justify-center rounded-full border ${light ? 'border-white/50' : 'border-terracotta/30'}`}>
        <span className={`h-5 w-5 rounded-full ${light ? 'bg-white' : 'bg-terracotta'}`} />
        <span className={`absolute h-7 w-1.5 rounded-full ${light ? 'bg-turmeric' : 'bg-turmeric'} opacity-90`} />
      </span>
      <span className={`font-serif text-xl font-semibold tracking-tight ${light ? 'text-white' : 'text-tamarind'}`}>
        Andaaz <em className="font-medium">Se</em>
      </span>
    </div>
  );
}

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`no-print fixed inset-x-0 top-0 z-50 transition-all duration-300 ${scrolled ? 'border-b border-clay/80 bg-parchment/90 py-2 shadow-[0_8px_30px_-20px_rgba(45,30,23,.35)] backdrop-blur-xl' : 'bg-transparent py-4'}`}>
      <div className="mx-auto flex max-w-[1200px] items-center justify-between px-5 lg:px-8">
        <Link to="/" aria-label="Andaaz Se home"><BrandMark /></Link>
        <nav className="hidden items-center gap-7 lg:flex" aria-label="Main navigation">
          {navLinks.map((link) => (
            <a key={link.label} href={link.href} className="text-[13px] font-semibold text-tamarind/75 transition-colors hover:text-terracotta">
              {link.label}
            </a>
          ))}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          <Link to="/login" className="rounded-full px-4 py-2.5 text-[13px] font-bold text-tamarind transition hover:text-terracotta">Login</Link>
          <Link to="/signup" className="rounded-full bg-terracotta px-5 py-3 text-[13px] font-bold text-white shadow-[0_10px_24px_-12px_rgba(200,90,50,.75)] transition hover:-translate-y-0.5 hover:bg-terracotta-dark">Sign Up</Link>
        </div>
        <button type="button" onClick={() => setOpen((value) => !value)} className="flex h-10 w-10 items-center justify-center rounded-full border border-clay bg-white/80 lg:hidden" aria-label="Toggle menu" aria-expanded={open}>
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="mx-5 mt-3 rounded-2xl border border-clay bg-white p-4 shadow-warm lg:hidden">
            {navLinks.map((link) => <a key={link.label} href={link.href} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-3 text-sm font-semibold hover:bg-parchment">{link.label}</a>)}
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-clay pt-3">
              <Link to="/login" className="rounded-full border border-clay px-4 py-3 text-center text-sm font-bold">Login</Link>
              <Link to="/signup" className="rounded-full bg-terracotta px-4 py-3 text-center text-sm font-bold text-white">Sign Up</Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
