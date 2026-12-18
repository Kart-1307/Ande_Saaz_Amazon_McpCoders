import { motion } from 'framer-motion';
import { ArrowRight, AudioLines, Check, Mic2, ShieldCheck, Sparkles, Volume2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Footer } from '../components/Footer';
import { Navbar } from '../components/Navbar';

const reveal = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.2 },
  transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1] as const },
};

const storyCards = [
  {
    number: '01',
    title: 'A fading memory',
    text: 'Traditional family recipes are often passed by voice, gesture, and memory. When a loved one is gone, those details can disappear.',
  },
  {
    number: '02',
    title: 'Beyond measurements',
    text: '“Konjam,” “oru kai alavu,” and “some ghee” carry meaning that rigid numbers can never fully explain.',
  },
  {
    number: '03',
    title: 'The senses tell a story',
    text: 'The right aroma, texture, sound, and shade of gold are often more important than a written instruction.',
  },
];

const steps = [
  { number: '01', title: 'Record', text: 'Capture a family recipe in the voice of the person who knows it best.', icon: Mic2 },
  { number: '02', title: 'Listen', text: 'Your recording is gently transcribed, preserving names, accents, and culinary language.', icon: AudioLines },
  { number: '03', title: 'Understand', text: 'AI organizes the recipe without inventing missing quantities or unsupported details.', icon: Sparkles },
  { number: '04', title: 'Preserve', text: 'Keep the original voice, story, and finished recipe together for generations.', icon: Volume2 },
];

export function LandingPage() {
  return (
    <div className="overflow-hidden bg-parchment">
      <Navbar />

      <main>
        <section className="relative min-h-[760px] pt-28 lg:min-h-[820px] lg:pt-32">
          <div className="absolute inset-y-0 right-0 w-[44%] bg-[linear-gradient(135deg,#f3ead9_0%,#eadbc2_100%)]" />
          <div className="relative mx-auto grid max-w-[1200px] items-center gap-10 px-5 lg:grid-cols-[46%_54%] lg:px-8">
            <motion.div initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.75 }} className="relative z-10 pt-10 lg:pt-16">
              <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-clay bg-white/75 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.16em] text-cardamom backdrop-blur">
                <span className="h-1.5 w-1.5 rounded-full bg-turmeric" />
                A living family archive
              </div>
              <h1 className="max-w-[620px] font-serif text-[3.25rem] font-semibold leading-[0.98] tracking-[-0.045em] text-tamarind sm:text-[4.35rem] lg:text-[5.15rem]">
                Some recipes are never <em className="font-medium text-terracotta">written.</em>
              </h1>
              <p className="mt-7 max-w-[520px] text-[15px] leading-7 text-tamarind-muted sm:text-[17px] sm:leading-8">
                Every family has recipes that live in memories, voices, and little kitchen secrets. Preserve those traditions with the power of voice and AI.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link to="/signup" className="group inline-flex items-center justify-center gap-3 rounded-full bg-terracotta px-7 py-4 text-sm font-bold text-white shadow-[0_16px_35px_-18px_rgba(200,90,50,.8)] transition hover:-translate-y-1 hover:bg-terracotta-dark">
                  Preserve Your Heritage
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <a href="#story" className="inline-flex items-center justify-center rounded-full border border-clay bg-white/60 px-7 py-4 text-sm font-bold text-tamarind transition hover:border-terracotta/40 hover:bg-white">
                  Discover Our Story
                </a>
              </div>
            </motion.div>

            <motion.div initial={{ opacity: 0, scale: 0.97, x: 30 }} animate={{ opacity: 1, scale: 1, x: 0 }} transition={{ duration: 0.9, delay: 0.12 }} className="relative h-[500px] sm:h-[580px] lg:h-[690px]">
              <div className="absolute bottom-0 left-0 right-[-80px] top-6 overflow-hidden rounded-t-[220px] bg-tamarind shadow-[0_35px_80px_-30px_rgba(45,30,23,.38)] sm:right-[-140px]">
                <img src="https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=1400&q=88" alt="Traditional Indian cooking in a warm family kitchen" className="h-full w-full object-cover object-center" />
                <div className="absolute inset-0 bg-gradient-to-t from-tamarind/30 via-transparent to-transparent" />
              </div>
              <motion.div animate={{ y: [0, -7, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }} className="absolute bottom-16 left-[-16px] w-[230px] rounded-[20px] border border-white/50 bg-[#FFFDF8]/95 p-4 shadow-[0_20px_50px_-20px_rgba(45,30,23,.45)] backdrop-blur sm:left-[-48px] sm:w-[280px] sm:p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-terracotta">Original voice</p>
                    <p className="mt-1 font-serif text-base font-semibold">Paati's filter coffee</p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-turmeric text-tamarind"><Volume2 className="h-4 w-4" /></span>
                </div>
                <div className="mt-4 flex h-9 items-center gap-[3px]" aria-label="Animated audio waveform">
                  {[10,18,26,14,31,22,38,20,28,16,34,24,12,29,18,35,21,14].map((height, index) => (
                    <motion.span key={index} animate={{ height: [height * 0.5, height, height * 0.6] }} transition={{ duration: 1.2, repeat: Infinity, delay: index * 0.035 }} className="w-1 rounded-full bg-terracotta/75" />
                  ))}
                </div>
              </motion.div>
            </motion.div>
          </div>
        </section>

        <section id="story" className="border-y border-clay/70 bg-[#F8F0E2] py-24 sm:py-32">
          <div className="mx-auto max-w-[1200px] px-5 lg:px-8">
            <motion.div {...reveal} className="grid gap-8 lg:grid-cols-[1fr_1.15fr]">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-terracotta">Our story</p>
                <h2 className="mt-5 max-w-[560px] font-serif text-4xl font-semibold leading-[1.08] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
                  More than food. <em className="font-medium text-cardamom">It's our heritage.</em>
                </h2>
              </div>
              <p className="max-w-xl self-end text-[15px] leading-8 text-tamarind-muted lg:pb-2 lg:justify-self-end">
                The first kitchen is often our grandmother's. But her wisdom rarely arrives in a neat recipe card. It lives in pauses, gestures, familiar smells, and phrases only she can explain.
              </p>
            </motion.div>
            <div className="mt-16 grid gap-px overflow-hidden rounded-[28px] border border-clay bg-clay md:grid-cols-3">
              {storyCards.map((card, index) => (
                <motion.article {...reveal} transition={{ ...reveal.transition, delay: index * 0.08 }} key={card.number} className="group min-h-[280px] bg-[#FFFDF8] p-8 sm:p-10">
                  <span className="font-serif text-sm italic text-turmeric">{card.number}</span>
                  <h3 className="mt-12 font-serif text-2xl font-semibold">{card.title}</h3>
                  <p className="mt-4 text-sm leading-7 text-tamarind-muted">{card.text}</p>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="py-24 sm:py-32">
          <div className="mx-auto max-w-[1200px] px-5 lg:px-8">
            <motion.div {...reveal} className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-terracotta">How it works</p>
              <h2 className="mt-5 font-serif text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">From a loved voice to a lasting memory.</h2>
            </motion.div>
            <div className="mt-16 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              {steps.map((step, index) => {
                const Icon = step.icon;
                return (
                  <motion.article {...reveal} transition={{ ...reveal.transition, delay: index * 0.08 }} key={step.number} className="relative rounded-[24px] border border-clay bg-white/55 p-7">
                    <div className="flex items-center justify-between">
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-cardamom text-white"><Icon className="h-5 w-5" /></span>
                      <span className="font-serif text-sm italic text-turmeric">{step.number}</span>
                    </div>
                    <h3 className="mt-14 font-serif text-2xl font-semibold">{step.title}</h3>
                    <p className="mt-3 text-sm leading-7 text-tamarind-muted">{step.text}</p>
                  </motion.article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="features" className="bg-tamarind py-24 text-white sm:py-32">
          <div className="mx-auto max-w-[1200px] px-5 lg:px-8">
            <motion.div {...reveal} className="grid items-end gap-8 lg:grid-cols-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-turmeric">Designed to remember</p>
                <h2 className="mt-5 max-w-lg font-serif text-4xl font-semibold leading-[1.08] tracking-[-0.03em] sm:text-5xl">Every detail that makes it theirs.</h2>
              </div>
              <p className="max-w-lg text-sm leading-7 text-white/65 lg:justify-self-end">Preserve more than instructions. Keep the rhythm, language, sensory cues, and personal wisdom that turn an ingredient list into an heirloom.</p>
            </motion.div>
            <div className="mt-14 grid gap-5 lg:grid-cols-[1.25fr_.75fr]">
              <motion.div {...reveal} className="group relative min-h-[440px] overflow-hidden rounded-[28px]">
                <img src="https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=1200&q=86" alt="Traditional Indian dishes prepared for a family meal" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.025]" />
                <div className="absolute inset-0 bg-gradient-to-t from-tamarind via-tamarind/10 to-transparent" />
                <div className="absolute bottom-0 p-8 sm:p-10">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-turmeric">Voice &amp; story</p>
                  <h3 className="mt-3 max-w-md font-serif text-3xl font-semibold">Original voices, preserved exactly as remembered.</h3>
                </div>
              </motion.div>
              <motion.div {...reveal} className="grid gap-5">
                {[
                  ['Traditional measurements', 'Keep “konjam,” “a little,” and “just enough” as meaningful oral knowledge.'],
                  ['Sensory instructions', 'Capture aroma, texture, sound, and visual cues alongside every step.'],
                  ['Missing information', 'Clearly mark what was never stated instead of quietly inventing it.'],
                ].map(([title, text]) => (
                  <article key={title} className="rounded-[24px] border border-white/10 bg-white/[0.055] p-7">
                    <Check className="h-5 w-5 text-turmeric" />
                    <h3 className="mt-5 font-serif text-xl font-semibold">{title}</h3>
                    <p className="mt-2 text-sm leading-6 text-white/60">{text}</p>
                  </article>
                ))}
              </motion.div>
            </div>
          </div>
        </section>

        <section className="py-24 sm:py-32">
          <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 lg:grid-cols-2 lg:px-8">
            <motion.div {...reveal}>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-terracotta">AI with respect</p>
              <h2 className="mt-5 font-serif text-4xl font-semibold leading-[1.06] tracking-[-0.03em] sm:text-6xl">AI that respects every word.</h2>
              <p className="mt-6 max-w-xl text-[15px] leading-8 text-tamarind-muted">A family recipe should never become less authentic because a machine filled in the gaps. Our approach preserves uncertainty instead of disguising it as fact.</p>
              <div className="mt-8 inline-flex items-center gap-2 rounded-full bg-cardamom-soft px-4 py-2 text-xs font-bold text-cardamom"><ShieldCheck className="h-4 w-4" />Honest by design</div>
            </motion.div>
            <motion.div {...reveal} className="rounded-[28px] border border-clay bg-[#FFFDF8] p-6 shadow-warm sm:p-8">
              <div className="border-b border-clay pb-6">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-tamarind-muted">Original voice</p>
                <p className="mt-3 font-serif text-2xl leading-relaxed">“Add some ghee and a little salt.”</p>
              </div>
              <div className="grid gap-3 pt-6 sm:grid-cols-3">
                {[['Ghee', 'Some'], ['Salt', 'A little'], ['Exact quantity', 'Not specified']].map(([label, value]) => (
                  <div key={label} className="rounded-2xl bg-parchment p-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-tamarind-muted">{label}</p>
                    <p className="mt-2 font-serif text-lg text-terracotta">{value}</p>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </section>

        <section className="px-5 pb-16 lg:px-8">
          <motion.div {...reveal} className="mx-auto flex max-w-[1200px] flex-col items-center rounded-[32px] bg-terracotta px-6 py-16 text-center text-white sm:px-12 sm:py-20">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/70">Begin your family archive</p>
            <h2 className="mt-5 max-w-3xl font-serif text-4xl font-semibold leading-[1.08] tracking-[-0.03em] sm:text-6xl">Every family has a story worth preserving.</h2>
            <p className="mt-5 max-w-xl text-sm leading-7 text-white/80">Keep the recipes, voices, and traditions alive for generations.</p>
            <Link to="/signup" className="mt-8 inline-flex items-center gap-3 rounded-full bg-white px-7 py-4 text-sm font-bold text-terracotta shadow-xl transition hover:-translate-y-1">Create Your Family Space <ArrowRight className="h-4 w-4" /></Link>
          </motion.div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
