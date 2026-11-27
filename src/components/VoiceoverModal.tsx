import { useEffect, useState } from 'react';
import { Check, Copy, Download, Mic, Square, Volume2, X } from 'lucide-react';
import { formatVoiceoverPlainText, VOICEOVER_SCRIPT_SECTIONS } from '../data/curriculum';
import { soundEngine } from '../utils/soundEngine';

interface VoiceoverModalProps {
  open: boolean;
  onClose: () => void;
}

export function VoiceoverModal({ open, onClose }: VoiceoverModalProps) {
  const [copied, setCopied] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open && playingId) {
      soundEngine.stopVoiceover();
      setPlayingId(null);
    }
  }, [open, playingId]);

  if (!open) return null;

  const handleClose = () => {
    soundEngine.stopVoiceover();
    setPlayingId(null);
    onClose();
  };

  const handlePreviewTrack = (id: string, audioUrl: string) => {
    soundEngine.unlock();
    if (playingId === id) {
      soundEngine.stopVoiceover();
      setPlayingId(null);
      return;
    }
    setPlayingId(id);
    soundEngine.playVoiceover(audioUrl, {
      onEnded: () => setPlayingId(null),
      onError: () => setPlayingId(null),
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatVoiceoverPlainText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownload = () => {
    const content = formatVoiceoverPlainText();
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Naskah-Voiceover-Lab-Energi-3D.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(2, 6, 23, 0.80)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Naskah & Audio Voiceover"
    >
      <div className="w-full max-w-3xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
              <Mic className="w-4 h-4 text-sky-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold text-slate-100 truncate">
                Naskah &amp; Audio Voiceover (30 Track Aktif)
              </h2>
              <p className="text-xs text-slate-400">
                Seluruh rekaman voiceover Tur Otomatis (01–09) dan Interaksi 3D (10–30) telah terpasang
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Tersalin!' : 'Salin'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh .TXT</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Tutup Naskah"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Script + Preview List */}
        <div className="p-6 overflow-y-auto custom-scroll space-y-5 flex-1">
          {VOICEOVER_SCRIPT_SECTIONS.map((seg, idx) => {
            const isPlaying = playingId === seg.id;
            return (
              <section
                key={seg.id}
                className="pb-5 border-b border-slate-800 last:border-b-0 last:pb-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono-tabular font-semibold text-sky-400">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span className="font-semibold text-slate-100">{seg.title}</span>
                    <span className="text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-amber-300">{seg.sceneLabel}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handlePreviewTrack(seg.id, seg.audioUrl)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isPlaying
                        ? 'bg-amber-400 text-slate-950 font-semibold'
                        : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {isPlaying ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5 text-sky-400" />}
                    <span>{isPlaying ? 'Hentikan' : `Putar ${seg.timeRange}`}</span>
                  </button>
                </div>

                <div className="text-xs text-slate-400 mb-2">
                  <span className="text-slate-300 font-medium">Aksi Kamera:</span> {seg.cameraCue}
                </div>

                <p className="text-sm sm:text-[15px] text-slate-100 leading-relaxed bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3">
                  “{seg.script}”
                </p>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
