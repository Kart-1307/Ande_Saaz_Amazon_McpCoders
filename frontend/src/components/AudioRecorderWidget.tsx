import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Mic, Pause, Play, RotateCcw, Square, Volume2 } from 'lucide-react';

interface AudioRecorderWidgetProps {
  onAudioCaptured: (
    blob: Blob,
    fileName: string,
    mimeType: string,
    qualityWarning?: string | null
  ) => void;
  disabled?: boolean;
}

function pickSupportedMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return 'audio/webm';
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function AudioRecorderWidget({ onAudioCaptured, disabled }: AudioRecorderWidgetProps) {
  const [state, setState] = useState<'idle' | 'recording' | 'paused' | 'recorded'>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [qualityWarning, setQualityWarning] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const peakRmsRef = useRef<number>(0);
  const startMsRef = useRef<number>(0);

  const stopVisualizer = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopVisualizer();
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const drawLiveMandala = () => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const timeData = new Uint8Array(analyser.fftSize);

    const render = () => {
      analyser.getByteFrequencyData(freqData);
      analyser.getByteTimeDomainData(timeData);

      // Track RMS energy for pre-flight silence detection
      let sumSq = 0;
      for (let i = 0; i < timeData.length; i++) {
        const normalized = (timeData[i] - 128) / 128;
        sumSq += normalized * normalized;
      }
      const rms = Math.sqrt(sumSq / timeData.length);
      if (rms > peakRmsRef.current) peakRmsRef.current = rms;

      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;

      ctx.clearRect(0, 0, w, h);

      // Ambient warm halo scaling with voice volume
      const haloRadius = 38 + Math.min(48, rms * 180);
      const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, haloRadius + 24);
      grad.addColorStop(0, 'rgba(200, 90, 50, 0.34)');
      grad.addColorStop(0.65, 'rgba(217, 155, 38, 0.16)');
      grad.addColorStop(1, 'rgba(250, 245, 236, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, haloRadius + 24, 0, Math.PI * 2);
      ctx.fill();

      // Concentric radial frequency mandala (48 bars)
      const bars = 48;
      const baseRadius = 34;
      for (let i = 0; i < bars; i++) {
        const bin = Math.floor((i / bars) * (freqData.length * 0.6));
        const amp = freqData[bin] / 255;
        const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
        const barLen = 6 + amp * 34;

        const x1 = cx + Math.cos(angle) * baseRadius;
        const y1 = cy + Math.sin(angle) * baseRadius;
        const x2 = cx + Math.cos(angle) * (baseRadius + barLen);
        const y2 = cy + Math.sin(angle) * (baseRadius + barLen);

        ctx.strokeStyle = amp > 0.45 ? '#C85A32' : '#D99B26';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      rafRef.current = requestAnimationFrame(render);
    };

    rafRef.current = requestAnimationFrame(render);
  };

  const drawRecordedWaveform = async (blob: Blob) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    try {
      const arrayBuf = await blob.arrayBuffer();
      const tempCtx = new AudioContext();
      const decoded = await tempCtx.decodeAudioData(arrayBuf);
      const samples = decoded.getChannelData(0);
      await tempCtx.close();

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const barCount = 64;
      const step = Math.max(1, Math.floor(samples.length / barCount));
      const barWidth = w / barCount;

      for (let i = 0; i < barCount; i++) {
        let max = 0;
        const offset = i * step;
        for (let j = 0; j < step && offset + j < samples.length; j++) {
          const val = Math.abs(samples[offset + j]);
          if (val > max) max = val;
        }
        const barH = Math.max(6, max * (h * 0.78));
        const x = i * barWidth + 1;
        const y = (h - barH) / 2;

        ctx.fillStyle = i % 2 === 0 ? '#C85A32' : '#4E6E58';
        ctx.beginPath();
        ctx.roundRect(x, y, Math.max(2, barWidth - 3), barH, 3);
        ctx.fill();
      }
    } catch {
      // Skip waveform if browser cannot decode container offline
    }
  };

  const startTimer = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
  };

  const stopTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const startRecording = async () => {
    setMicError(null);
    setQualityWarning(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError(
        'Live microphone recording is unavailable in this browser. Please upload an audio file using the dropzone.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const mimeType = pickSupportedMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      peakRmsRef.current = 0;
      startMsRef.current = Date.now();

      recorder.ondataavailable = (evt) => {
        if (evt.data.size > 0) chunksRef.current.push(evt.data);
      };

      recorder.onstop = () => {
        stopTimer();
        stopVisualizer();
        stream.getTracks().forEach((t) => t.stop());
        if (audioCtx.state !== 'closed') void audioCtx.close();

        const durationMs = Date.now() - startMsRef.current;
        const baseMime = mimeType.split(';')[0];
        const ext = baseMime.includes('mp4') ? 'mp4' : baseMime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: baseMime });

        let warn: string | null = null;
        if (durationMs < 1500) {
          warn = 'Recording is very short (<1.5s). Consider speaking a full cooking step for better transcription.';
        } else if (peakRmsRef.current < 0.012) {
          warn = 'Very low microphone volume detected. Check your mic input or speak closer before uploading.';
        }
        setQualityWarning(warn);

        if (previewUrl) URL.revokeObjectURL(previewUrl);
        const url = URL.createObjectURL(blob);
        setPreviewUrl(url);
        setState('recorded');
        void drawRecordedWaveform(blob);
        onAudioCaptured(blob, `family-recipe-${Date.now()}.${ext}`, baseMime, warn);
      };

      recorderRef.current = recorder;
      recorder.start(200);
      setElapsedSeconds(0);
      setState('recording');
      startTimer();
      drawLiveMandala();
    } catch {
      setMicError(
        'Microphone permission was denied or no mic was found. You can drag and drop any existing voice note on the right.'
      );
    }
  };

  const pauseRecording = () => {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.pause();
      stopTimer();
      stopVisualizer();
      setState('paused');
    }
  };

  const resumeRecording = () => {
    if (recorderRef.current?.state === 'paused') {
      recorderRef.current.resume();
      startTimer();
      drawLiveMandala();
      setState('recording');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const resetRecording = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setQualityWarning(null);
    setIsPlayingPreview(false);
    setElapsedSeconds(0);
    setState('idle');
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx && canvasRef.current) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
  };

  const togglePreview = () => {
    const el = previewAudioRef.current;
    if (!el) return;
    if (isPlayingPreview) {
      el.pause();
      setIsPlayingPreview(false);
    } else {
      void el.play();
      setIsPlayingPreview(true);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="relative overflow-hidden rounded-3xl border border-clay/90 bg-white/90 p-6 shadow-warm backdrop-blur"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-terracotta">
            Studio Voice Capture
          </span>
          <h2 className="font-serif text-xl font-bold text-tamarind">
            Record Spoken Recipe
          </h2>
        </div>
        <span className="rounded-full border border-clay bg-parchment px-3.5 py-1 font-mono text-sm font-semibold tabular-nums text-tamarind">
          {formatDuration(elapsedSeconds)}
        </span>
      </div>

      {micError && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-terracotta/30 bg-terracotta/10 p-3.5 text-sm text-terracotta-dark">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{micError}</span>
        </div>
      )}

      <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-clay/80 bg-gradient-to-b from-parchment/80 to-parchment-deep/40 p-5">
        {/* Live 60fps Frequency Mandala / Waveform Canvas */}
        <div className="relative flex w-full items-center justify-center">
          <canvas
            ref={canvasRef}
            width={340}
            height={state === 'recorded' ? 88 : 170}
            className="max-w-full"
          />

          {state === 'idle' && (
            <motion.button
              type="button"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.96 }}
              disabled={disabled}
              onClick={startRecording}
              className="absolute inline-flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-terracotta to-terracotta-dark text-white shadow-lg shadow-terracotta/30 transition disabled:opacity-50"
              aria-label="Start microphone recording"
            >
              <Mic className="h-8 w-8" />
            </motion.button>
          )}

          {(state === 'recording' || state === 'paused') && (
            <div className="pointer-events-none absolute flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-terracotta shadow-md">
              <Mic className={`h-6 w-6 ${state === 'recording' ? 'animate-pulse' : ''}`} />
            </div>
          )}
        </div>

        {state === 'idle' && (
          <p className="mt-1 text-center text-xs text-tamarind-muted">
            Tap the mic and speak naturally—<em>“some ghee”</em>, <em>“konjam”</em>, or <em>“until raw smell goes”</em>.
          </p>
        )}

        {(state === 'recording' || state === 'paused') && (
          <div className="mt-2 flex items-center gap-3">
            {state === 'recording' ? (
              <button
                type="button"
                onClick={pauseRecording}
                className="inline-flex items-center gap-1.5 rounded-full border border-clay bg-white px-4 py-2 text-xs font-semibold text-tamarind shadow-sm hover:bg-parchment-deep"
              >
                <Pause className="h-3.5 w-3.5" />
                Pause
              </button>
            ) : (
              <button
                type="button"
                onClick={resumeRecording}
                className="inline-flex items-center gap-1.5 rounded-full border border-cardamom bg-cardamom-soft px-4 py-2 text-xs font-semibold text-cardamom hover:bg-cardamom/20"
              >
                <Play className="h-3.5 w-3.5" />
                Resume
              </button>
            )}

            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center gap-1.5 rounded-full bg-tamarind px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-tamarind/90"
            >
              <Square className="h-3.5 w-3.5" />
              Stop &amp; Inspect
            </button>
          </div>
        )}

        {state === 'recorded' && previewUrl && (
          <div className="mt-3 w-full space-y-3">
            <audio
              ref={previewAudioRef}
              src={previewUrl}
              onEnded={() => setIsPlayingPreview(false)}
              className="hidden"
            />
            <div className="flex items-center justify-between gap-2 rounded-xl border border-clay bg-white/90 px-3.5 py-2.5">
              <button
                type="button"
                onClick={togglePreview}
                className="inline-flex items-center gap-2 text-xs font-semibold text-tamarind hover:text-terracotta"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-terracotta text-white">
                  {isPlayingPreview ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
                </span>
                <Volume2 className="h-3.5 w-3.5 text-cardamom" />
                <span>Play Captured Voice ({formatDuration(elapsedSeconds)})</span>
              </button>

              <button
                type="button"
                onClick={resetRecording}
                className="inline-flex items-center gap-1 text-xs font-medium text-tamarind-muted hover:text-terracotta"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Re-record
              </button>
            </div>

            {qualityWarning ? (
              <div className="flex items-start gap-2 rounded-xl border border-turmeric/50 bg-turmeric-soft px-3 py-2 text-xs text-tamarind">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-terracotta" />
                <span>{qualityWarning}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs font-medium text-cardamom">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Audio pre-flight passed: clear voice energy detected.
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}
