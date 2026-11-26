import {
  BookOpenText,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
  Home,
  Pause,
  Play,
  Power,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  APPLIANCE_SPECS,
  ApplianceId,
  PltaFocusId,
  SceneMode,
  TourStep,
} from '../data/curriculum';

interface ControlDockProps {
  sceneMode: SceneMode;
  onSwitchScene: (mode: SceneMode) => void;
  damOpen: number;
  onChangeDamOpen: (val: number) => void;
  pltaFocus: PltaFocusId;
  onSelectPltaFocus: (focus: PltaFocusId) => void;
  selectedAppliance: ApplianceId | null;
  onSelectAppliance: (id: ApplianceId | null) => void;
  xrayEnabled: boolean;
  onToggleXray: () => void;
  appliancePowerOn: Record<ApplianceId, boolean>;
  onToggleAppliancePower: (id: ApplianceId) => void;
  dockCollapsed: boolean;
  onToggleDock: () => void;
  isTourActive: boolean;
  isTourPaused: boolean;
  currentTourStep: TourStep | null;
  tourSubtitle: string;
  tourStepIndex: number;
  tourTotalSteps: number;
  tourProgress: number; // 0..1 within current audio clip
  onToggleTour: () => void;
  onStopTour: () => void;
  onPrevTourStep: () => void;
  onNextTourStep: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onOpenQuiz: (target?: ApplianceId | 'plta') => void;
  onOpenVoiceover: () => void;
  showQuizPrompt: boolean;
  exploredCount: number;
  quizScoreText: string | null;
  boyActionNotice: string | null;
}

export function ControlDock({
  sceneMode,
  onSwitchScene,
  damOpen,
  onChangeDamOpen,
  pltaFocus,
  onSelectPltaFocus,
  selectedAppliance,
  onSelectAppliance,
  xrayEnabled,
  onToggleXray,
  appliancePowerOn,
  onToggleAppliancePower,
  dockCollapsed,
  onToggleDock,
  isTourActive,
  isTourPaused,
  currentTourStep,
  tourSubtitle,
  tourStepIndex,
  tourTotalSteps,
  tourProgress,
  onToggleTour,
  onStopTour,
  onPrevTourStep,
  onNextTourStep,
  muted,
  onToggleMute,
  onOpenQuiz,
  onOpenVoiceover,
  showQuizPrompt,
  exploredCount,
  quizScoreText,
  boyActionNotice,
}: ControlDockProps) {
  const waterFlowM3s = Math.round(damOpen * 4.8);
  const turbineRpm = Math.round(damOpen * 3.6);
  const powerMw = (damOpen * 1.25).toFixed(1);
  const litHouses = damOpen < 6 ? 0 : Math.min(5, Math.ceil((damOpen / 100) * 5));

  const activeApplianceSpec = selectedAppliance ? APPLIANCE_SPECS[selectedAppliance] : null;

  return (
    <>
      {/* =====================================================================
          MINIMAL TOP BAR (Zero viewport occlusion, solid rgba — no backdrop-blur)
      ===================================================================== */}
      <header className="fixed top-0 left-0 right-0 z-20 pointer-events-none px-4 py-3 md:px-6 md:py-4 flex items-center justify-between gap-3">
        {/* Zone 1: Clean Title Wordmark */}
        <div
          className="pointer-events-auto flex items-center gap-3 px-3.5 py-2 rounded-xl border border-slate-700/80 shadow-lg"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.90)' }}
        >
          <Zap className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          <span className="text-sm md:text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
            Lab Energi 3D
          </span>
          <span className="hidden lg:inline text-xs text-slate-400 whitespace-nowrap">
            · {sceneMode === 'plta' ? 'Topik A: Asal Energi Listrik' : 'Topik C: Perubahan Energi & Teknologi'}
          </span>
        </div>

        {/* Zone 2: Scene Switcher Segmented Control */}
        <div
          className="pointer-events-auto flex items-center gap-1 p-1 rounded-xl border border-slate-700/80 shadow-lg"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
          role="tablist"
          aria-label="Pilih Scene 3D"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sceneMode === 'plta'}
            onClick={() => onSwitchScene('plta')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs md:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              sceneMode === 'plta'
                ? 'bg-sky-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>PLTA 3D</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sceneMode === 'smarthome'}
            onClick={() => onSwitchScene('smarthome')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs md:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              sceneMode === 'smarthome'
                ? 'bg-amber-400 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Rumah Pintar 3D</span>
          </button>
        </div>

        {/* Zone 3: Concise Actions (Voiceover Script, Quiz, Audio) */}
        <div
          className="pointer-events-auto flex items-center gap-1.5 p-1 rounded-xl border border-slate-700/80 shadow-lg"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.90)' }}
        >
          <button
            type="button"
            onClick={onOpenVoiceover}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Buka Naskah & Daftar Track Voiceover"
          >
            <FileText className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Naskah VO</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenQuiz(sceneMode === 'plta' ? 'plta' : selectedAppliance ?? undefined)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showQuizPrompt
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
            }`}
            title="Buka Kuis Interaktif"
          >
            <BookOpenText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Kuis{quizScoreText ? ` (${quizScoreText})` : ''}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
            className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            title={muted ? 'Suara Mati' : 'Suara Aktif'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-sky-400" />}
          </button>
        </div>
      </header>

      {/* =====================================================================
          UNIFIED COLLAPSIBLE BOTTOM DOCK
      ===================================================================== */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[94vw] max-w-[940px] flex flex-col items-center pointer-events-none">
        {/* Contextual Concept / Auto-Tour Voiceover Strip */}
        {(currentTourStep || (sceneMode === 'smarthome' && (activeApplianceSpec || boyActionNotice))) && !dockCollapsed && (
          <div
            className="pointer-events-auto w-full mb-2 px-4 py-3 rounded-xl border border-slate-700/90 shadow-xl flex flex-col gap-2"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.94)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {currentTourStep ? (
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-sky-400 font-medium mb-0.5">
                    <span className="font-mono-tabular">
                      Bagian {tourStepIndex + 1}/{tourTotalSteps}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-100 font-semibold truncate">{currentTourStep.title}</span>
                    {tourSubtitle && (
                      <>
                        <span className="hidden md:inline text-slate-500" aria-hidden="true">
                          ·
                        </span>
                        <span className="hidden md:inline text-amber-300 truncate">{tourSubtitle}</span>
                      </>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed line-clamp-2 sm:line-clamp-none">
                    {currentTourStep.narration}
                  </p>
                </div>
              ) : activeApplianceSpec ? (
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs mb-0.5">
                    <span className="font-semibold text-amber-400">{activeApplianceSpec.name}</span>
                    <span className="text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-300">{activeApplianceSpec.room}</span>
                    <span className="text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-sky-300 font-medium">{activeApplianceSpec.energyFlow}</span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {boyActionNotice ? `${boyActionNotice} — ` : ''}
                    {activeApplianceSpec.shortDesc}
                  </p>
                </div>
              ) : boyActionNotice ? (
                <div className="min-w-0 flex-1 text-xs sm:text-sm text-emerald-300 font-medium">
                  {boyActionNotice}
                </div>
              ) : null}

              {/* Quick Contextual Controls */}
              <div className="flex items-center gap-1.5 shrink-0">
                {currentTourStep ? (
                  <>
                    <button
                      type="button"
                      onClick={onPrevTourStep}
                      disabled={tourStepIndex <= 0}
                      aria-label="Bagian Sebelumnya"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onToggleTour}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {isTourPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      <span>{isTourPaused ? 'Lanjutkan' : 'Jeda'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onNextTourStep}
                      disabled={tourStepIndex >= tourTotalSteps - 1}
                      aria-label="Bagian Berikutnya"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onStopTour}
                      aria-label="Hentikan Tur"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/70 text-slate-300 hover:text-rose-200 cursor-pointer"
                      title="Hentikan Tur"
                    >
                      <Square className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : activeApplianceSpec ? (
                  <>
                    <button
                      type="button"
                      onClick={onToggleXray}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        xrayEnabled
                          ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {xrayEnabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>X-Ray {xrayEnabled ? 'Aktif' : 'Mati'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleAppliancePower(activeApplianceSpec.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                        appliancePowerOn[activeApplianceSpec.id]
                          ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                          : 'bg-slate-800 text-slate-400 border border-slate-700'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{appliancePowerOn[activeApplianceSpec.id] ? 'Nyala' : 'Mati'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenQuiz(activeApplianceSpec.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <BookOpenText className="w-3.5 h-3.5" />
                      <span>Kuis Benda Ini</span>
                    </button>
                  </>
                ) : null}
              </div>
            </div>

            {/* Clean linear audio progress bar during active tour */}
            {currentTourStep && (
              <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-transform duration-150 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, tourProgress))})` }}
                />
              </div>
            )}
          </div>
        )}

        {/* Collapse / Expand Handle */}
        <button
          type="button"
          onClick={onToggleDock}
          className="pointer-events-auto flex items-center gap-1.5 px-3.5 py-1 rounded-t-lg border border-b-0 border-slate-700/80 text-[11px] font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tampilkan Kontrol (H)</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sembunyikan Panel (H)</span>
            </>
          )}
        </button>

        {/* Main Horizontal Control Dock */}
        {!dockCollapsed && (
          <div
            className="pointer-events-auto w-full rounded-xl border border-slate-700/80 shadow-2xl px-4 py-3"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.94)' }}
          >
            {sceneMode === 'plta' ? (
              <div className="flex flex-col gap-3">
                {/* Row 1: Sluice Gate Slider + Live Tabular Metrics */}
                <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-5">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <label htmlFor="dam-slider" className="font-semibold text-slate-100">
                        Bukaan Pintu Air Bendungan
                      </label>
                      <span className="font-mono-tabular font-semibold text-sky-400">{damOpen}%</span>
                    </div>
                    <input
                      id="dam-slider"
                      type="range"
                      min={0}
                      max={100}
                      value={damOpen}
                      onChange={(e) => onChangeDamOpen(Number(e.target.value))}
                      className="sluice-slider"
                      style={{
                        background: `linear-gradient(to right, #38bdf8 0%, #38bdf8 ${damOpen}%, #334155 ${damOpen}%, #334155 100%)`,
                      }}
                    />
                  </div>

                  {/* Clean Unboxed Tabular Metrics */}
                  <div className="flex items-center justify-between md:justify-end gap-4 text-xs border-t md:border-t-0 md:border-l border-slate-700/80 pt-2 md:pt-0 md:pl-5 shrink-0">
                    <div>
                      <div className="text-[11px] text-slate-400">Debit Air</div>
                      <div className="font-mono-tabular font-semibold text-sky-300">{waterFlowM3s} m³/s</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Turbin</div>
                      <div className="font-mono-tabular font-semibold text-slate-100">{turbineRpm} RPM</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Daya Listrik</div>
                      <div className="font-mono-tabular font-semibold text-amber-400">{powerMw} MW</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Rumah Nyala</div>
                      <div className="font-mono-tabular font-semibold text-emerald-400">{litHouses}/5</div>
                    </div>
                  </div>
                </div>

                {/* Row 2: Camera Presets + Auto-Tour Trigger */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                  <div className="flex items-center gap-1 overflow-x-auto">
                    {(
                      [
                        ['overview', 'Semua'],
                        ['dam', 'Bendungan'],
                        ['turbine', 'Turbin & Generator'],
                        ['sutet', 'Menara SUTET'],
                        ['village', 'Desa 3D'],
                      ] as [PltaFocusId, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectPltaFocus(id)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          pltaFocus === id
                            ? 'bg-slate-700 text-white'
                            : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden lg:inline text-[11px] text-slate-400">
                      Seret putar 360° · Cubit/Gulir zoom
                    </span>
                    <button
                      type="button"
                      onClick={onToggleTour}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isTourActive && !isTourPaused ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isTourActive
                          ? isTourPaused
                            ? 'Lanjutkan Penjelasan'
                            : 'Jeda Penjelasan'
                          : 'Putar Penjelasan Otomatis'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Smart Home Scene Controls */
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => onSelectAppliance(null)}
                      className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedAppliance === null
                          ? 'bg-slate-700 text-white'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                      }`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Semua Ruangan</span>
                    </button>
                    {(['kulkas', 'blender', 'kipas', 'speaker'] as ApplianceId[]).map((id) => {
                      const spec = APPLIANCE_SPECS[id];
                      const active = selectedAppliance === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSelectAppliance(id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-amber-400 text-slate-950 font-semibold'
                              : 'bg-slate-800/80 text-slate-200 hover:bg-slate-700'
                          }`}
                        >
                          {spec.name}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={onToggleTour}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isTourActive && !isTourPaused ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isTourActive
                          ? isTourPaused
                            ? 'Lanjutkan Penjelasan'
                            : 'Jeda Penjelasan'
                          : 'Putar Penjelasan Otomatis'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1.5 border-t border-slate-800">
                  <span>
                    Seret karakter anak ke Kulkas, Blender, Kipas, atau Speaker untuk menyalakan/mematikan alat · Klik alat untuk X-Ray.
                  </span>
                  <span className="font-mono-tabular text-slate-300 whitespace-nowrap ml-3">
                    Terinspeksi: {exploredCount}/5 objek
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
