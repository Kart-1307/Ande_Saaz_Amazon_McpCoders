import type { RecipeStatus } from '../types/recipe';

const STATUS_STYLES: Record<RecipeStatus, { label: string; dot: string; classes: string }> = {
  AWAITING_UPLOAD: {
    label: 'Awaiting Upload',
    dot: 'bg-tamarind-muted',
    classes: 'bg-parchment-deep text-tamarind-muted border-clay',
  },
  AUDIO_UPLOADED: {
    label: 'Audio Uploaded',
    dot: 'bg-turmeric',
    classes: 'bg-turmeric-soft text-tamarind border-turmeric/40',
  },
  TRANSCRIPTION_PENDING: {
    label: 'Transcription Pending',
    dot: 'bg-terracotta animate-pulse',
    classes: 'bg-turmeric-soft text-terracotta-dark border-terracotta/30',
  },
  EXTRACTION_PENDING: {
    label: 'Extracting Recipe',
    dot: 'bg-terracotta animate-pulse',
    classes: 'bg-turmeric-soft text-terracotta-dark border-terracotta/30',
  },
  VERIFICATION_PENDING: {
    label: 'Verifying Details',
    dot: 'bg-cardamom animate-pulse',
    classes: 'bg-cardamom-soft text-cardamom border-cardamom/30',
  },
  TRANSCRIBING: {
    label: 'Transcribing',
    dot: 'bg-terracotta animate-pulse',
    classes: 'bg-turmeric-soft text-terracotta-dark border-terracotta/30',
  },
  EXTRACTING: {
    label: 'Extracting',
    dot: 'bg-terracotta animate-pulse',
    classes: 'bg-turmeric-soft text-terracotta-dark border-terracotta/30',
  },
  READY: {
    label: 'Recipe Ready',
    dot: 'bg-cardamom',
    classes: 'bg-cardamom-soft text-cardamom border-cardamom/30',
  },
  FAILED: {
    label: 'Needs Attention',
    dot: 'bg-terracotta',
    classes: 'bg-terracotta/10 text-terracotta-dark border-terracotta/30',
  },
};

export function RecipeStatusBadge({ status }: { status: RecipeStatus }) {
  const cfg = STATUS_STYLES[status] ?? STATUS_STYLES.AWAITING_UPLOAD;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${cfg.classes}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}
