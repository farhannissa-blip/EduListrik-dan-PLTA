import { useMemo, useState } from 'react';
import { Award, CheckCircle2, ChevronRight, RotateCcw, X, XCircle } from 'lucide-react';
import {
  ApplianceId,
  INTERACTIVE_VOICEOVER_AUDIO,
  QUIZ_QUESTIONS,
  QuizQuestion,
  SceneMode,
} from '../data/curriculum';
import { soundEngine } from '../utils/soundEngine';

interface QuizModalProps {
  open: boolean;
  onClose: () => void;
  initialFilter: 'all' | SceneMode;
  focusTarget?: ApplianceId | 'plta';
  onCompleteScore: (correct: number, total: number) => void;
}

export function QuizModal({
  open,
  onClose,
  initialFilter,
  focusTarget,
  onCompleteScore,
}: QuizModalProps) {
  const [filterMode, setFilterMode] = useState<'all' | SceneMode>(initialFilter);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [finished, setFinished] = useState(false);

  const questions: QuizQuestion[] = useMemo(() => {
    const base =
      filterMode === 'all'
        ? QUIZ_QUESTIONS
        : QUIZ_QUESTIONS.filter((q) => q.scene === filterMode);
    if (!focusTarget) return base;
    // Put questions directly related to the recently interacted object first!
    return [...base].sort((a, b) => {
      const aMatch = a.relatedTarget === focusTarget ? 0 : 1;
      const bMatch = b.relatedTarget === focusTarget ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [filterMode, focusTarget]);

  if (!open) return null;

  const currentQ = questions[currentIdx] ?? questions[0];
  const isAnswered = selectedOpt !== null;
  const isCorrect = isAnswered && selectedOpt === currentQ.correctIndex;

  const handleSelectOption = (idx: number) => {
    if (isAnswered) return;
    setSelectedOpt(idx);
    const updated = { ...answers, [currentQ.id]: idx };
    setAnswers(updated);
    const correct = idx === currentQ.correctIndex;
    soundEngine.playQuizFeedback(correct);
    soundEngine.playVoiceover(
      correct ? INTERACTIVE_VOICEOVER_AUDIO.quizCorrect : INTERACTIVE_VOICEOVER_AUDIO.quizWrong
    );
  };

  const handleNext = () => {
    soundEngine.stopVoiceover();
    soundEngine.playClick();
    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((i) => i + 1);
      setSelectedOpt(null);
    } else {
      const correctCount = questions.reduce(
        (acc, q) => acc + (answers[q.id] === q.correctIndex ? 1 : 0),
        0
      );
      onCompleteScore(correctCount, questions.length);
      setFinished(true);
    }
  };

  const handleRestart = (nextFilter: 'all' | SceneMode = filterMode) => {
    soundEngine.stopVoiceover();
    soundEngine.playClick();
    setFilterMode(nextFilter);
    setCurrentIdx(0);
    setSelectedOpt(null);
    setAnswers({});
    setFinished(false);
  };

  const handleClose = () => {
    soundEngine.stopVoiceover();
    onClose();
  };

  const correctTotal = questions.reduce(
    (acc, q) => acc + (answers[q.id] === q.correctIndex ? 1 : 0),
    0
  );

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(2, 6, 23, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Kuis Konsep Energi"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Kuis Konsep Energi Interaktif</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Uji pemahamanmu tentang Asal Energi Listrik (PLTA) dan Perubahan Energi di Rumah Pintar.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup Kuis"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="px-6 pt-4 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950 border border-slate-800">
            {(
              [
                ['plta', 'Topik PLTA'],
                ['smarthome', 'Topik Rumah Pintar'],
                ['all', 'Semua Soal (8)'],
              ] as ['plta' | 'smarthome' | 'all', string][]
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => handleRestart(mode)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  filterMode === mode
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {!finished && (
            <span className="text-xs font-mono-tabular text-slate-400">
              Soal {currentIdx + 1} dari {questions.length}
            </span>
          )}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto custom-scroll flex-1">
          {finished ? (
            <div className="text-center py-6">
              <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center mx-auto mb-4">
                <Award className="w-8 h-8 text-emerald-400" />
              </div>
              <h3 className="text-xl font-bold text-slate-100">
                Skor Akhir: <span className="font-mono-tabular text-emerald-400">{correctTotal}/{questions.length}</span>
              </h3>
              <p className="text-sm text-slate-300 mt-2 max-w-md mx-auto leading-relaxed">
                {correctTotal === questions.length
                  ? 'Luar biasa! Kamu menguasai seluruh konsep pembangkit listrik PLTA dan perubahan energi pada peralatan rumah tangga.'
                  : correctTotal >= Math.ceil(questions.length * 0.6)
                    ? 'Kerja bagus! Kamu sudah memahami sebagian besar konsep energi. Coba inspeksi lagi mode X-Ray untuk nilai sempurna.'
                    : 'Ayo eksplorasi lagi bendungan PLTA dan klik benda-benda di Rumah Pintar 3D untuk mengamati perubahan energinya, lalu ulangi kuis!'}
              </p>

              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => handleRestart(filterMode)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Ulangi Kuis</span>
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold cursor-pointer"
                >
                  Kembali ke Scene 3D
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div className="text-xs font-medium text-sky-400 mb-2">{currentQ.topicTag}</div>
              <h3 className="text-base sm:text-lg font-semibold text-slate-100 leading-snug mb-5">
                {currentQ.question}
              </h3>

              <div className="space-y-2.5">
                {currentQ.options.map((opt, idx) => {
                  let styleClass =
                    'border-slate-700 bg-slate-800/70 text-slate-200 hover:border-sky-400/70 hover:bg-slate-800';
                  if (isAnswered) {
                    if (idx === currentQ.correctIndex) {
                      styleClass = 'border-emerald-500 bg-emerald-950/60 text-emerald-100';
                    } else if (idx === selectedOpt) {
                      styleClass = 'border-rose-500 bg-rose-950/60 text-rose-100';
                    } else {
                      styleClass = 'border-slate-800 bg-slate-900/50 text-slate-500';
                    }
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleSelectOption(idx)}
                      className={`w-full text-left px-4 py-3 rounded-xl border transition-colors flex items-start justify-between gap-3 cursor-pointer disabled:cursor-default ${styleClass}`}
                    >
                      <span className="text-sm leading-relaxed">
                        <span className="font-mono-tabular font-semibold mr-2.5 opacity-75">
                          {String.fromCharCode(65 + idx)}.
                        </span>
                        {opt}
                      </span>
                      {isAnswered && idx === currentQ.correctIndex && (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                      )}
                      {isAnswered && idx === selectedOpt && idx !== currentQ.correctIndex && (
                        <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Educational Feedback Panel */}
              {isAnswered && (
                <div
                  className={`mt-5 p-4 rounded-xl border ${
                    isCorrect
                      ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-100'
                      : 'bg-amber-950/40 border-amber-700/60 text-amber-100'
                  }`}
                >
                  <div className="text-xs font-semibold mb-1">
                    {isCorrect ? 'Benar — Penjelasan Konsep' : 'Belum Tepat — Penjelasan Konsep'}
                  </div>
                  <p className="text-sm leading-relaxed text-slate-200">{currentQ.explanation}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {!finished && (
          <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-between">
            <span className="text-xs text-slate-400">
              {isAnswered ? 'Lanjutkan ke soal berikutnya' : 'Pilih salah satu jawaban di atas'}
            </span>
            <button
              type="button"
              disabled={!isAnswered}
              onClick={handleNext}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <span>{currentIdx + 1 < questions.length ? 'Soal Berikutnya' : 'Lihat Hasil Skor'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
