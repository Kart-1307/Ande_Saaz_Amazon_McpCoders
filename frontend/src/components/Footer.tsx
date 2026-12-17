import { ShieldCheck } from 'lucide-react';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-clay bg-parchment-deep/50">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-tamarind-muted sm:flex-row sm:px-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-cardamom" />
          <span>
            <strong className="font-semibold text-tamarind">Andaaz Se</strong> — Preserving oral
            culinary heritage without fabricating a single gram.
          </span>
        </div>
        <div className="text-xs">
          Team MCPcoders · Winter Hacks 2026 (WeMakeDevs × AWS)
        </div>
      </div>
    </footer>
  );
}
