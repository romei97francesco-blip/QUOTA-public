import type { ReactNode } from 'react';
import { motion, type Variants } from 'motion/react';
import { Logo } from './Logo';
import { Card } from './ui';

const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.09, delayChildren: 0.05 } },
};

const item: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } },
};

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="app-screen relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-10">
      {/* Striscia opaca fissa in cima: su iOS WebKit ne usa il colore come
          riempimento della status bar, evitando il velo sfocato di sistema. */}
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 h-3 bg-canvas" />
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute left-1/2 top-0 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/15 blur-[110px] animate-aurora" />
        <div className="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-accent/15 blur-[120px] animate-aurora [animation-delay:-8s]" />
        <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(ellipse_at_50%_30%,black,transparent_70%)]" />
      </div>

      {/* Floating product vignettes — desktop only, purely decorative. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden lg:block">
        <div className="absolute left-[6%] top-[26%] w-52 -rotate-6 animate-float rounded-2xl border border-line bg-surface/85 p-3 shadow-lift">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-soft font-display text-sm text-primary">
              €
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-ink">Cena sushi</p>
              <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">ieri</p>
            </div>
            <span className="font-display text-sm tnum text-ink">48,00 €</span>
          </div>
        </div>
        <div className="absolute right-[6%] top-[58%] w-52 rotate-6 animate-float-slow rounded-2xl border border-line bg-surface/85 p-3 shadow-lift">
          <p className="label">Ti devono</p>
          <p className="mt-1 font-display text-xl tnum text-positive">+67,82 €</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full w-2/3 rounded-full bg-[linear-gradient(90deg,var(--color-positive),rgba(94,230,168,0.35))]" />
          </div>
        </div>
      </div>

      <div className="w-full max-w-md">
        <motion.div initial="hidden" animate="show" variants={container}>
          <div className="mb-8 flex items-center gap-4">
            <motion.div variants={item} className="relative">
              <span
                aria-hidden
                className="absolute -inset-3 rounded-2xl bg-[conic-gradient(from_0deg,transparent,rgba(201,242,77,0.5),transparent_40%,rgba(143,125,255,0.5),transparent_70%)] opacity-70 blur-md animate-spin-slow"
              />
              <Logo size="lg" className="relative" />
            </motion.div>
            <motion.div variants={item}>
              <span className="font-display text-5xl leading-none text-ink">Quota</span>
              <p className="label mt-2.5">Le spese di casa, in pari</p>
            </motion.div>
          </div>

          <motion.div variants={item}>
            <Card className="p-6">
              <div className="relative">
                <h1 className="font-display text-3xl text-ink">{title}</h1>
                {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
                <div className="mt-5">{children}</div>
              </div>
            </Card>
          </motion.div>

          <motion.p
            variants={item}
            className="mt-6 text-center font-mono text-[10px] uppercase tracking-[0.2em] text-muted"
          >
            Self-hosted · solo per voi
          </motion.p>
        </motion.div>
      </div>
    </div>
  );
}
