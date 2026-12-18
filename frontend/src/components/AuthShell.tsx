import { motion } from 'framer-motion';
import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from './Navbar';

type AuthShellProps = {
  image: string;
  message: string;
  eyebrow: string;
  children: ReactNode;
};

export function AuthShell({ image, message, eyebrow, children }: AuthShellProps) {
  return (
    <main className="min-h-screen bg-[#FFFDF8] lg:grid lg:grid-cols-[44%_56%]">
      <section className="relative hidden min-h-screen overflow-hidden lg:block">
        <img src={image} alt="Traditional family cooking" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-tamarind/85 via-tamarind/15 to-tamarind/20" />
        <div className="absolute left-10 top-8"><BrandMark light /></div>
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.15 }} className="absolute bottom-12 left-10 right-10 max-w-lg">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-turmeric">{eyebrow}</p>
          <p className="mt-5 font-serif text-5xl leading-[1.05] text-white">{message}</p>
        </motion.div>
      </section>
      <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[480px]">
          <div className="mb-10 lg:hidden">
            <Link to="/" aria-label="Andaaz Se home"><BrandMark /></Link>
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
