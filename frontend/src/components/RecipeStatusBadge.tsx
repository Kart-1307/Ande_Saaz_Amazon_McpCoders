import type { RecipeStatus } from '../types/recipe';

const STATUS_STYLES: Record<RecipeStatus, { label: string; classes: string }> = {
  AWAITING_UPLOAD: {
    label: 'Awaiting Upload',
    classes: 'bg-parchment-deep text-tamarind-muted border-clay',
  },
  TRANSCRIBING: {
    label: 'Transcribing',
    classes: 'bg-turmeric-soft text-tamarind border-turmeric/40',
  },
  EXTRACTING: {
    label: 'Strands AI',
    classes: 'bg-turmeric-soft text-tamarind border-turmeric/40',
  },
  READY: {
    label: 'Ready',
    classes: 'bg-cardamom-soft text-cardamom border-cardamom/30',
  },
  FAILED: {
    label: 'Needs Attention',
    classes: 'bg-terracotta/10 text-terracotta-dark border-terracotta/30',
  },
};

export function RecipeStatusBadge({ status }: { status: RecipeStatus }) {
  const cfg = STATUS_STYLES[status] ?? STATUS_STYLES.AWAITING_UPLOAD;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}
