import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'framer-motion';

interface TiltCardProps {
  children: ReactNode;
  className?: string;
  tiltMax?: number;
  liftY?: number;
  float?: boolean;
  floatDelay?: number;
}

/**
 * Interactive card with optional gentle floating motion, 3D mouse-tracking tilt, and spring hover lift.
 */
export function TiltCard({
  children,
  className = '',
  tiltMax = 6,
  liftY = -6,
  float = false,
  floatDelay = 0,
}: TiltCardProps) {
  const prefersReduced = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const mx = useMotionValue(0);
  const my = useMotionValue(0);

  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [tiltMax, -tiltMax]), {
    stiffness: 260,
    damping: 22,
  });
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-tiltMax, tiltMax]), {
    stiffness: 260,
    damping: 22,
  });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    mx.set((e.clientX - rect.left) / rect.width - 0.5);
    my.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleLeave = () => {
    mx.set(0);
    my.set(0);
  };

  return (
    <motion.div
      animate={
        !prefersReduced && float
          ? {
              y: [0, -8, 0],
            }
          : undefined
      }
      transition={
        !prefersReduced && float
          ? {
              duration: 3.2,
              repeat: Infinity,
              ease: 'easeInOut',
              delay: floatDelay,
            }
          : undefined
      }
      className="h-full"
    >
      <motion.div
        ref={ref}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        whileHover={prefersReduced ? undefined : { y: liftY, scale: 1.02 }}
        whileTap={prefersReduced ? undefined : { scale: 0.99 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        style={
          prefersReduced
            ? undefined
            : {
                transformPerspective: 950,
                rotateX,
                rotateY,
              }
        }
        className={className}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

/**
 * Smoothly animates a numeric stat counter from 0 to target value on mount/update.
 */
export function AnimatedCounter({
  value,
  duration = 0.85,
}: {
  value: number;
  duration?: number;
}) {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(prefersReduced ? value : 0);

  useEffect(() => {
    if (prefersReduced) {
      setDisplay(value);
      return;
    }
    const controls = animate(display, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, prefersReduced]);

  return <span className="tabular-nums">{display}</span>;
}

/**
 * Viewport-aware section reveal with subtle fade, slide, and scale.
 */
export function SectionReveal({
  children,
  className = '',
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.99 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Subtle warm animated background layer with drifting blurred spice-toned gradients
 * and delicate traditional Indian culinary motifs (cardamom, star anise, brass pot).
 */
export function AmbientKitchenBackdrop({
  variant = 'warm',
}: {
  variant?: 'warm' | 'studio';
}) {
  const prefersReduced = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Slowly drifting gradient blobs */}
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : {
                x: [0, 36, -18, 0],
                y: [0, -24, 18, 0],
                scale: [1, 1.07, 0.97, 1],
              }
        }
        transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -left-24 top-12 h-[380px] w-[380px] rounded-full bg-terracotta/[0.07] blur-[90px]"
      />
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : {
                x: [0, -32, 20, 0],
                y: [0, 28, -20, 0],
                scale: [1, 0.95, 1.08, 1],
              }
        }
        transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut' }}
        className={`absolute right-[-100px] top-32 h-[420px] w-[420px] rounded-full blur-[95px] ${
          variant === 'studio' ? 'bg-turmeric/[0.11]' : 'bg-turmeric/[0.09]'
        }`}
      />
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : {
                x: [0, 24, -24, 0],
                y: [0, -18, 12, 0],
              }
        }
        transition={{ duration: 28, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute bottom-[-80px] left-1/3 h-[340px] w-[340px] rounded-full bg-cardamom/[0.06] blur-[90px]"
      />

      {/* Subtle floating traditional Indian culinary motifs */}
      <motion.svg
        viewBox="0 0 64 64"
        animate={prefersReduced ? undefined : { y: [0, -10, 0], rotate: [0, 6, 0] }}
        transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute right-[7%] top-[16%] hidden h-16 w-16 text-terracotta/[0.12] lg:block"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        {/* Star anise motif */}
        <path d="M32 6 L37 22 L54 19 L41 31 L54 44 L37 41 L32 58 L27 41 L10 44 L23 31 L10 19 L27 22 Z" />
        <circle cx="32" cy="32" r="4" />
      </motion.svg>

      <motion.svg
        viewBox="0 0 64 64"
        animate={prefersReduced ? undefined : { y: [0, 9, 0], rotate: [0, -5, 0] }}
        transition={{ duration: 13, repeat: Infinity, ease: 'easeInOut', delay: 1.5 }}
        className="absolute bottom-[14%] left-[4%] hidden h-14 w-14 text-cardamom/[0.13] lg:block"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      >
        {/* Curry leaf / cardamom sprig */}
        <path d="M12 52 C22 36, 36 22, 52 12" />
        <path d="M24 38 C16 32, 16 22, 26 22 C28 29, 27 34, 24 38 Z" />
        <path d="M36 26 C44 26, 48 34, 38 38 C35 33, 35 29, 36 26 Z" />
        <path d="M35 24 C29 17, 32 10, 41 12 C40 18, 38 21, 35 24 Z" />
      </motion.svg>
    </div>
  );
}
