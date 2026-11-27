/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  APPLIANCE_SPECS,
  ApplianceId,
  CameraPreset,
  FULL_TOUR_STEPS,
  INTERACTIVE_VOICEOVER_AUDIO,
  PLTA_CAMERAS,
  PltaFocusId,
  SceneMode,
  SMARTHOME_OVERVIEW_CAMERA,
  SMARTHOME_TOUR_START_INDEX,
} from './data/curriculum';
import { SceneViewport } from './components/SceneViewport';
import { ControlDock } from './components/ControlDock';
import { QuizModal } from './components/QuizModal';
import { VoiceoverModal } from './components/VoiceoverModal';
import { soundEngine } from './utils/soundEngine';

export default function App() {
  const [sceneMode, setSceneMode] = useState<SceneMode>('plta');
  const [damOpen, setDamOpen] = useState<number>(35);
  const [pltaFocus, setPltaFocus] = useState<PltaFocusId>('overview');

  const [selectedAppliance, setSelectedAppliance] = useState<ApplianceId | null>(null);
  const [xrayEnabled, setXrayEnabled] = useState<boolean>(true);
  const [appliancePowerOn, setAppliancePowerOn] = useState<Record<ApplianceId, boolean>>({
    kulkas: true,
    blender: true,
    kipas: true,
    speaker: true,
  });

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>(PLTA_CAMERAS.overview);
  const [cameraTransitionId, setCameraTransitionId] = useState<number>(0);

  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);

  // Full 9-step Voiceover-Synced Guided Tour state
  const [isTourActive, setIsTourActive] = useState<boolean>(false);
  const [isTourPaused, setIsTourPaused] = useState<boolean>(false);
  const [tourStepIndex, setTourStepIndex] = useState<number>(0);
  const [tourSubtitle, setTourSubtitle] = useState<string>('');
  const [tourProgress, setTourProgress] = useState<number>(0);

  const fallbackTimerRef = useRef<number | null>(null);
  const firedMidCuesRef = useRef<Set<number>>(new Set());

  // Exploration progress & Modals
  const [exploredTargets, setExploredTargets] = useState<Set<string>>(() => new Set());
  const [quizOpen, setQuizOpen] = useState<boolean>(false);
  const [quizSessionKey, setQuizSessionKey] = useState<number>(0);
  const [quizFocusTarget, setQuizFocusTarget] = useState<ApplianceId | 'plta' | undefined>(undefined);
  const [quizScoreText, setQuizScoreText] = useState<string | null>(null);
  const [voiceoverOpen, setVoiceoverOpen] = useState<boolean>(false);
  const [boyActionNotice, setBoyActionNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const prevDamOpenRef = useRef<number>(35);

  const playOptionalVo = useCallback((url?: string) => {
    if (url) {
      soundEngine.playVoiceover(url);
    }
  }, []);

  const getApplianceXrayVo = (id: ApplianceId): string => {
    switch (id) {
      case 'kulkas':
        return INTERACTIVE_VOICEOVER_AUDIO.xrayKulkas;
      case 'blender':
        return INTERACTIVE_VOICEOVER_AUDIO.xrayBlender;
      case 'kipas':
        return INTERACTIVE_VOICEOVER_AUDIO.xrayKipas;
      case 'speaker':
        return INTERACTIVE_VOICEOVER_AUDIO.xraySpeaker;
    }
  };

  const currentTourStep = isTourActive ? FULL_TOUR_STEPS[tourStepIndex] ?? null : null;

  const triggerCamera = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraTransitionId((id) => id + 1);
  }, []);

  const markExplored = useCallback((key: string) => {
    setExploredTargets((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const clearFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const stopTour = useCallback(() => {
    setIsTourActive(false);
    setIsTourPaused(false);
    setTourProgress(0);
    setDockCollapsed(false);
    clearFallbackTimer();
    soundEngine.stopVoiceover();
  }, [clearFallbackTimer]);

  // Keyboard shortcut 'H' to collapse/expand HUD dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Unlock Web Audio on first touch/click so natural outdoor birdsong & water ambiance can play gently
  useEffect(() => {
    const handleFirstGesture = () => {
      soundEngine.unlock();
    };
    window.addEventListener('pointerdown', handleFirstGesture, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', handleFirstGesture);
  }, []);

  // Sync guided explanation state so chirping birds are audible ONLY when explanation is NOT playing
  useEffect(() => {
    soundEngine.setExplanationActive(isTourActive && !isTourPaused);
    soundEngine.setBirdAmbientEnabled(sceneMode === 'plta');
  }, [isTourActive, isTourPaused, sceneMode]);

  // Update procedural ambient audio
  useEffect(() => {
    if (sceneMode === 'plta') {
      const level = Math.max(0.18, damOpen / 100);
      soundEngine.updateAmbient(level, (damOpen / 100) * 0.75, 78 + (damOpen / 100) * 55);
    } else {
      const anyOn = selectedAppliance ? appliancePowerOn[selectedAppliance] : false;
      const freq =
        selectedAppliance === 'blender'
          ? 210
          : selectedAppliance === 'speaker'
            ? 145
            : selectedAppliance === 'kipas'
              ? 115
              : 85;
      soundEngine.updateAmbient(0, anyOn ? 0.55 : 0.12, freq);
    }
  }, [sceneMode, damOpen, selectedAppliance, appliancePowerOn]);

  // Cleanup voiceover audio on unmount
  useEffect(() => {
    return () => {
      clearFallbackTimer();
      soundEngine.stopVoiceover();
    };
  }, [clearFallbackTimer]);

  // Start playing a specific step (0..8) synced tightly to its recorded WAV track
  const startTourStep = useCallback(
    (idx: number) => {
      const step = FULL_TOUR_STEPS[idx];
      if (!step) {
        stopTour();
        return;
      }

      clearFallbackTimer();
      firedMidCuesRef.current = new Set();

      setIsTourActive(true);
      setIsTourPaused(false);
      setTourStepIndex(idx);
      setTourSubtitle(step.subtitle);
      setTourProgress(0);

      // Switch 3D scene seamlessly if needed (e.g. Step 5 PLTA -> Step 6 Rumah Pintar!)
      setSceneMode(step.scene);
      triggerCamera(step.camera);

      if (step.damOpenTarget !== undefined) {
        setDamOpen(step.damOpenTarget);
        markExplored('plta');
      }

      if (step.scene === 'smarthome') {
        setSelectedAppliance(step.applianceFocus ?? null);
        if (step.enableXray !== undefined) {
          setXrayEnabled(step.enableXray);
        }
        if (step.applianceFocus) {
          markExplored(step.applianceFocus);
        }
      }

      const advanceNext = () => {
        if (idx + 1 < FULL_TOUR_STEPS.length) {
          startTourStep(idx + 1);
        } else {
          // End of full tour: keep exploration progress marked so Quiz button stands out!
          stopTour();
        }
      };

      soundEngine.playVoiceover(step.audioUrl, {
        onTimeUpdate: (currentTime, duration) => {
          const total = duration > 0 ? duration : step.durationSec;
          setTourProgress(Math.min(1, currentTime / total));

          // Fire mid-clip camera & X-Ray choreography right on beat with the narrator's voice!
          if (step.midCues) {
            step.midCues.forEach((cue, cueIdx) => {
              if (currentTime >= cue.atSec && !firedMidCuesRef.current.has(cueIdx)) {
                firedMidCuesRef.current.add(cueIdx);
                if (cue.camera) triggerCamera(cue.camera);
                if (cue.damOpenTarget !== undefined) setDamOpen(cue.damOpenTarget);
                if (cue.applianceFocus !== undefined) {
                  setSelectedAppliance(cue.applianceFocus);
                  if (cue.applianceFocus) markExplored(cue.applianceFocus);
                }
                if (cue.enableXray !== undefined) setXrayEnabled(cue.enableXray);
                if (cue.subtitle) setTourSubtitle(cue.subtitle);
              }
            });
          }
        },
        onEnded: () => {
          advanceNext();
        },
        onError: () => {
          // Graceful fallback timer if audio cannot play
          fallbackTimerRef.current = window.setTimeout(advanceNext, step.durationSec * 1000);
        },
      });
    },
    [clearFallbackTimer, markExplored, stopTour, triggerCamera]
  );

  // Interactive Handlers
  const handleSwitchScene = (nextMode: SceneMode) => {
    soundEngine.unlock();
    soundEngine.playClick();
    stopTour();
    setSceneMode(nextMode);
    if (nextMode === 'plta') {
      setPltaFocus('overview');
      triggerCamera(PLTA_CAMERAS.overview);
      playOptionalVo(INTERACTIVE_VOICEOVER_AUDIO.panelPlta);
    } else {
      setSelectedAppliance(null);
      triggerCamera(SMARTHOME_OVERVIEW_CAMERA);
      playOptionalVo(INTERACTIVE_VOICEOVER_AUDIO.panelSmartHome);
    }
  };

  const handleChangeDamOpen = (val: number) => {
    soundEngine.unlock();
    if (isTourActive) stopTour();
    const prev = prevDamOpenRef.current;
    prevDamOpenRef.current = val;
    setDamOpen(val);
    if (val >= 25) {
      markExplored('plta');
    }
    if (val <= 2 && prev > 2) {
      playOptionalVo(INTERACTIVE_VOICEOVER_AUDIO.damClosed);
    } else if (val >= 75 && prev < 75) {
      playOptionalVo(INTERACTIVE_VOICEOVER_AUDIO.damFullOpen);
    }
  };

  const handleSelectPltaFocus = useCallback(
    (focus: PltaFocusId) => {
      soundEngine.unlock();
      soundEngine.playClick();
      if (isTourActive) stopTour();
      setPltaFocus(focus);
      triggerCamera(PLTA_CAMERAS[focus]);
      const focusVoMap: Record<PltaFocusId, string | undefined> = {
        overview: INTERACTIVE_VOICEOVER_AUDIO.pltaOverview,
        dam: INTERACTIVE_VOICEOVER_AUDIO.pltaDam,
        turbine: INTERACTIVE_VOICEOVER_AUDIO.pltaTurbine,
        sutet: INTERACTIVE_VOICEOVER_AUDIO.pltaSutet,
        village: INTERACTIVE_VOICEOVER_AUDIO.pltaVillage,
      };
      playOptionalVo(focusVoMap[focus]);
    },
    [isTourActive, stopTour, triggerCamera, playOptionalVo]
  );

  const handleSelectAppliance = useCallback(
    (id: ApplianceId | null) => {
      soundEngine.unlock();
      if (isTourActive) stopTour();
      setSelectedAppliance(id);
      if (id) {
        setXrayEnabled(true);
        soundEngine.playXrayToggle(true);
        triggerCamera(APPLIANCE_SPECS[id].camera);
        markExplored(id);
        playOptionalVo(getApplianceXrayVo(id));
      } else {
        soundEngine.playClick();
        triggerCamera(SMARTHOME_OVERVIEW_CAMERA);
        playOptionalVo(INTERACTIVE_VOICEOVER_AUDIO.smartHomeAllRooms);
      }
    },
    [isTourActive, stopTour, triggerCamera, markExplored, playOptionalVo]
  );

  const handleToggleXray = () => {
    soundEngine.unlock();
    setXrayEnabled((prev) => {
      const next = !prev;
      soundEngine.playXrayToggle(next);
      if (!next) {
        playOptionalVo(INTERACTIVE_VOICEOVER_AUDIO.xrayOff);
      } else if (selectedAppliance) {
        playOptionalVo(getApplianceXrayVo(selectedAppliance));
      }
      return next;
    });
  };

  const handleToggleAppliancePower = (id: ApplianceId) => {
    soundEngine.unlock();
    soundEngine.playClick();
    setAppliancePowerOn((prev) => {
      const nextOn = !prev[id];
      playOptionalVo(nextOn ? INTERACTIVE_VOICEOVER_AUDIO.boyTurnOn : INTERACTIVE_VOICEOVER_AUDIO.boyTurnOff);
      return { ...prev, [id]: nextOn };
    });
  };

  const handleBoyDragStart = useCallback(() => {
    soundEngine.unlock();
    if (isTourActive) stopTour();
    playOptionalVo(INTERACTIVE_VOICEOVER_AUDIO.boyPickUp);
  }, [isTourActive, stopTour, playOptionalVo]);

  const handleBoyToggleAppliance = useCallback(
    (id: ApplianceId) => {
      soundEngine.unlock();
      if (isTourActive) stopTour();
      markExplored(id);
      setSelectedAppliance(id);
      setXrayEnabled(true);
      setAppliancePowerOn((prev) => {
        const nextOn = !prev[id];
        soundEngine.playXrayToggle(nextOn);
        playOptionalVo(nextOn ? INTERACTIVE_VOICEOVER_AUDIO.boyTurnOn : INTERACTIVE_VOICEOVER_AUDIO.boyTurnOff);
        const name = APPLIANCE_SPECS[id].name;
        setBoyActionNotice(
          nextOn
            ? `Budi menyalakan ${name} (ON)`
            : `Budi mematikan ${name} (OFF)`
        );
        if (noticeTimerRef.current !== null) {
          window.clearTimeout(noticeTimerRef.current);
        }
        noticeTimerRef.current = window.setTimeout(() => {
          setBoyActionNotice(null);
        }, 4200);
        return { ...prev, [id]: nextOn };
      });
    },
    [isTourActive, stopTour, markExplored, playOptionalVo]
  );

  const handleToggleTour = () => {
    soundEngine.unlock();
    soundEngine.playClick();
    if (!isTourActive) {
      setDockCollapsed(true);
      const startIndex = sceneMode === 'plta' ? 0 : SMARTHOME_TOUR_START_INDEX;
      startTourStep(startIndex);
    } else if (!isTourPaused) {
      setIsTourPaused(true);
      soundEngine.pauseVoiceover();
    } else {
      setIsTourPaused(false);
      soundEngine.resumeVoiceover();
    }
  };

  const handlePrevTourStep = () => {
    soundEngine.unlock();
    soundEngine.playClick();
    if (tourStepIndex > 0) {
      startTourStep(tourStepIndex - 1);
    }
  };

  const handleNextTourStep = () => {
    soundEngine.unlock();
    soundEngine.playClick();
    if (tourStepIndex + 1 < FULL_TOUR_STEPS.length) {
      startTourStep(tourStepIndex + 1);
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    soundEngine.setMuted(nextMuted);
    if (!nextMuted) {
      soundEngine.unlock();
      soundEngine.playClick();
    }
  };

  const handleOpenQuiz = (target?: ApplianceId | 'plta') => {
    soundEngine.unlock();
    soundEngine.playClick();
    stopTour();
    setQuizFocusTarget(target);
    setQuizSessionKey((k) => k + 1);
    setQuizOpen(true);
    playOptionalVo(INTERACTIVE_VOICEOVER_AUDIO.panelQuiz);
  };

  const handleOpenVoiceover = () => {
    soundEngine.unlock();
    soundEngine.playClick();
    stopTour();
    setVoiceoverOpen(true);
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#7cc4fa]">
      {/* Isolated Full-Bleed Three.js WebGL Viewport */}
      <SceneViewport
        sceneMode={sceneMode}
        damOpen={damOpen}
        selectedAppliance={selectedAppliance}
        xrayEnabled={xrayEnabled}
        appliancePowerOn={appliancePowerOn}
        cameraPreset={cameraPreset}
        cameraTransitionId={cameraTransitionId}
        onSelectAppliance={handleSelectAppliance}
        onSelectPltaFocus={handleSelectPltaFocus}
        onBoyDragStart={handleBoyDragStart}
        onBoyToggleAppliance={handleBoyToggleAppliance}
      />

      {/* Minimal Top Bar & Collapsible Bottom Control Dock */}
      <ControlDock
        sceneMode={sceneMode}
        onSwitchScene={handleSwitchScene}
        damOpen={damOpen}
        onChangeDamOpen={handleChangeDamOpen}
        pltaFocus={pltaFocus}
        onSelectPltaFocus={handleSelectPltaFocus}
        selectedAppliance={selectedAppliance}
        onSelectAppliance={handleSelectAppliance}
        xrayEnabled={xrayEnabled}
        onToggleXray={handleToggleXray}
        appliancePowerOn={appliancePowerOn}
        onToggleAppliancePower={handleToggleAppliancePower}
        dockCollapsed={dockCollapsed}
        onToggleDock={() => setDockCollapsed((c) => !c)}
        isTourActive={isTourActive}
        isTourPaused={isTourPaused}
        currentTourStep={currentTourStep}
        tourSubtitle={tourSubtitle}
        tourStepIndex={tourStepIndex}
        tourTotalSteps={FULL_TOUR_STEPS.length}
        tourProgress={tourProgress}
        onToggleTour={handleToggleTour}
        onStopTour={stopTour}
        onPrevTourStep={handlePrevTourStep}
        onNextTourStep={handleNextTourStep}
        muted={muted}
        onToggleMute={handleToggleMute}
        onOpenQuiz={handleOpenQuiz}
        onOpenVoiceover={handleOpenVoiceover}
        showQuizPrompt={exploredTargets.size > 0}
        exploredCount={exploredTargets.size}
        quizScoreText={quizScoreText}
        boyActionNotice={boyActionNotice}
      />

      {/* Interactive Energy Concept Quiz Modal */}
      <QuizModal
        key={quizSessionKey}
        open={quizOpen}
        onClose={() => setQuizOpen(false)}
        initialFilter={sceneMode}
        focusTarget={quizFocusTarget}
        onCompleteScore={(correct, total) => setQuizScoreText(`${correct}/${total}`)}
      />

      {/* Voiceover Script & Individual Track Preview Modal */}
      <VoiceoverModal open={voiceoverOpen} onClose={() => setVoiceoverOpen(false)} />
    </main>
  );
}
