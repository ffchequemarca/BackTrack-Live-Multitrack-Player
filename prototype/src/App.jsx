import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Check,
  Library,
  ListMusic,
  SlidersHorizontal,
  Usb,
} from "lucide-react";
import {
  HARDWARE_PROFILES,
  NEG_INF_DB,
  createInitialLogs,
  createInitialSetlists,
  createInitialSongs,
  createInitialTemporarySetlist,
  dbToLinear,
  formatRate,
} from "./data/initialState";
import { Brand, NavButton, TopBar } from "./components/Common";
import {
  FatalAudioOverlay,
  UsbSafeStoppedOverlay,
} from "./components/RecoveryOverlays";
import { LibraryScreen } from "./screens/LibraryScreen";
import { SetlistEditorScreen, SetlistsScreen } from "./screens/SetlistsScreen";
import { MixerScreen } from "./screens/MixerScreen";
import { StageModeScreen } from "./screens/StageModeScreen";
import { RoutingScreen } from "./screens/RoutingScreen";
import { MonitorClickScreen } from "./screens/MonitorClickScreen";
import { AudioDeviceScreen } from "./screens/AudioDeviceScreen";
import { DiagnosticsScreen } from "./screens/DiagnosticsScreen";

const NAV_ITEMS = [
  { id: "library", label: "Biblioteca", icon: Library },
  { id: "setlists", label: "Setlists", icon: ListMusic },
  { id: "mixer", label: "Mezclador", icon: SlidersHorizontal },
  { id: "audio", label: "Audio / USB", icon: Usb },
];

const EMPTY_SOLO = { FOH_1: [], FOH_2: [], FOH_3: [], MONITOR: [] };

export default function App() {
  const [screen, setScreen] = useState("library");
  const [subScreen, setSubScreen] = useState(null); // { type, id? }
  const [mobilePreview, setMobilePreview] = useState(false);

  const [songs, setSongs] = useState(createInitialSongs);
  const [setlists, setSetlists] = useState(createInitialSetlists);
  const [tempSetlist, setTempSetlist] = useState(createInitialTemporarySetlist);
  const [activeSetlistId, setActiveSetlistId] = useState("sl-perm-1");

  const [selectedSongId, setSelectedSongId] = useState("song-1");
  const [transportState, setTransportState] = useState("READY");
  // IDLE | LOADING | READY | PLAYING | PAUSED | SONG_ERROR | SAFE_STOPPED_USB_ERROR | SAFE_STOPPED_AUDIO_ERROR
  const [seconds, setSeconds] = useState(0);

  const [activeBus, setActiveBus] = useState("MONITOR");
  const [soloByBus, setSoloByBus] = useState(EMPTY_SOLO);
  const [stageMode, setStageMode] = useState(false);
  const [touchLock, setTouchLock] = useState(false);
  const [keepAwake, setKeepAwake] = useState(true);

  const [hardwareState, setHardwareState] = useState({
    profileId: "UMC22",
    connected: true,
    authorized: true,
    reconnectStatus: "compatible", // disconnected | compatible | incompatible
    sampleRate: 48000,
    bufferFrames: 64,
    micPermission: true,
    notifPermission: true,
    batteryExcluded: true,
  });

  const [xrunCount, setXrunCount] = useState(0);
  const [fatalErrorCode, setFatalErrorCode] = useState(null);
  const [audioFocusBanner, setAudioFocusBanner] = useState(false);
  const [mixSaveState, setMixSaveState] = useState("saved"); // saved | saving | error
  const [startupRecovery, setStartupRecovery] = useState({
    ready: true,
    quarantinedItems: [],
    inconsistencies: [],
  });
  const [logs, setLogs] = useState(createInitialLogs);
  const [toast, setToast] = useState("");

  const [meterTick, setMeterTick] = useState(0);

  const loadTimerRef = useRef(null);
  const saveTimerRef = useRef(null);
  const bootTimeRef = useRef(Date.now());
  const seqRef = useRef(4);

  const hardware = useMemo(
    () => ({
      ...hardwareState,
      profile: HARDWARE_PROFILES[hardwareState.profileId],
    }),
    [hardwareState]
  );

  const activeSetlist = useMemo(() => {
    if (tempSetlist && activeSetlistId === tempSetlist.id) return tempSetlist;
    return setlists.find((s) => s.id === activeSetlistId) || setlists[0] || null;
  }, [setlists, tempSetlist, activeSetlistId]);

  const selectedSong = useMemo(
    () => songs.find((s) => s.id === selectedSongId) || null,
    [songs, selectedSongId]
  );

  const songIndexInSetlist = useMemo(() => {
    if (!activeSetlist || !selectedSongId) return -1;
    return activeSetlist.songIds.indexOf(selectedSongId);
  }, [activeSetlist, selectedSongId]);

  const nextSong = useMemo(() => {
    if (!activeSetlist || songIndexInSetlist < 0) return null;
    const nextId = activeSetlist.songIds[songIndexInSetlist + 1];
    return nextId ? songs.find((s) => s.id === nextId) || null : null;
  }, [activeSetlist, songIndexInSetlist, songs]);

  function addLog(code, message, level = "info") {
    const elapsedMs = Date.now() - bootTimeRef.current;
    const sec = Math.floor(elapsedMs / 1000);
    const ms = String(elapsedMs % 1000).padStart(3, "0");
    const hh = String(Math.floor(sec / 3600)).padStart(2, "0");
    const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
    const ss = String(sec % 60).padStart(2, "0");
    const seq = seqRef.current++;
    setLogs((prev) => [
      { id: `ev-${seq}`, seq, monoMs: `${hh}:${mm}:${ss}.${ms}`, level, code, message },
      ...prev.slice(0, 49),
    ]);
  }

  function showToast(msg) {
    setToast(msg);
  }

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  // Refresco de medidores a 30 FPS (33 ms) solo durante reproducción activa (PLAYING)
  useEffect(() => {
    if (transportState !== "PLAYING") return;
    const interval = setInterval(() => {
      setMeterTick((t) => (t + 1) % 10000);
    }, 33);
    return () => clearInterval(interval);
  }, [transportState]);

  // Estado semántico unificado de la señal de Entrada Física (alineado con RF-14)
  function computeInputMonitorStatus(targetSong, isLoadedInTransport) {
    if (
      !hardware.connected ||
      !hardware.authorized ||
      transportState === "SAFE_STOPPED_USB_ERROR" ||
      transportState === "SAFE_STOPPED_AUDIO_ERROR"
    ) {
      return { active: false, label: "SILENCIO SEGURO", short: "SEGURO", tone: "danger" };
    }
    if (!hardware.micPermission) {
      return { active: false, label: "MIC OFF (ERR-04)", short: "MIC OFF", tone: "amber" };
    }
    if (!targetSong?.selectedPhysicalInput) {
      return { active: false, label: "SIN ENTRADA", short: "SIN IN", tone: "dim" };
    }
    if (targetSong.inputMuted) {
      return { active: false, label: "INPUT MUTEADO", short: "MUTED", tone: "danger" };
    }
    if (isLoadedInTransport && transportState === "PLAYING") {
      return { active: true, label: "SEÑAL EN VIVO", short: "EN VIVO", tone: "cyan" };
    }
    if (isLoadedInTransport && transportState === "PAUSED") {
      return { active: false, label: "EN PAUSA (SILENCIO)", short: "PAUSA", tone: "amber" };
    }
    if (isLoadedInTransport && transportState === "LOADING") {
      return { active: false, label: "CARGANDO (SILENCIO)", short: "CARGA", tone: "amber" };
    }
    return { active: false, label: "DETENIDO (SILENCIO)", short: "STOP", tone: "dim" };
  }

  const inputMonitorStatus = useMemo(
    () => computeInputMonitorStatus(selectedSong, true),
    [hardware.connected, hardware.authorized, hardware.micPermission, selectedSong, transportState]
  );

  // Cálculo determinista de medidores Pico / GR con techo duro -6.0 dBFS (RF-14: silencio total fuera de PLAYING)
  const meters = useMemo(() => {
    const result = { tick: meterTick };
    const isPlaying = transportState === "PLAYING";

    hardware.profile.buses.forEach((busId, busIdx) => {
      if (!isPlaying || !selectedSong || !selectedSong.busRoutes[busId]) {
        result[busId] = { peakDbfs: -60, grDb: 0 };
        return;
      }
      const soloList = soloByBus[busId] || [];
      const hasSolo = soloList.length > 0;
      let sumLinear = 0;

      selectedSong.stems.forEach((stem, sIdx) => {
        if (stem.isSourceMuted) return;
        if (stem.isClick && selectedSong.isClickMuted) return;
        if (busId === "MONITOR" && !stem.isClick && stem.sends.MONITOR.isMuted) return;
        if (stem.isClick && busId !== "MONITOR") {
          if (!selectedSong.allowClickToExternalOutput || selectedSong.clickExternalBusId !== busId) {
            return;
          }
        }
        if (hasSolo) {
          const isSoloed = soloList.includes(stem.id);
          const clickSoloSafe = stem.isClick && busId === "MONITOR";
          if (!isSoloed && !clickSoloSafe) return;
        }
        const g = dbToLinear(stem.sourceGainDb) * dbToLinear(stem.sends[busId]?.gainDb);
        if (g <= 0) return;
        // Oscilación musical suave determinista
        const wave = 0.72 + 0.28 * Math.abs(Math.sin((meterTick + sIdx * 7 + busIdx * 5) * 0.14));
        sumLinear += (stem.basePeak / 100) * 0.32 * g * wave;
      });

      // Entrada física exclusiva en Monitor — solo activa durante PLAYING y con captura habilitada
      if (busId === "MONITOR" && inputMonitorStatus.active) {
        const inLin = dbToLinear(selectedSong.inputGainDb);
        const wave = 0.6 + 0.4 * Math.abs(Math.sin((meterTick + 3) * 0.1));
        sumLinear += 0.22 * inLin * wave;
      }

      if (sumLinear <= 0.0005) {
        result[busId] = { peakDbfs: -60, grDb: 0 };
        return;
      }

      const rawDb = 20 * Math.log10(sumLinear);
      // Techo estricto del Peak Limiter en -6.0 dBFS (0 dB overshoot digital)
      const grDb = rawDb > -6.0 ? Math.min(12, rawDb - -6.0) : 0;
      const peakDbfs = Math.min(-6.0, rawDb);
      result[busId] = { peakDbfs, grDb };
    });

    return result;
  }, [hardware.profile.buses, inputMonitorStatus.active, selectedSong, soloByBus, transportState, meterTick]);

  // Avance de reloj durante PLAYING
  useEffect(() => {
    if (transportState !== "PLAYING" || !selectedSong) return;
    const timer = setInterval(() => {
      setSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [transportState, selectedSong]);

  // Detección limpia de SONG_END (sin loop ni auto-reproducción)
  useEffect(() => {
    if (transportState === "PLAYING" && selectedSong && seconds >= selectedSong.durationSec) {
      handleSongEnd();
    }
  }, [seconds, transportState, selectedSong, nextSong]);

  function clearLoadTimer() {
    if (loadTimerRef.current) {
      clearTimeout(loadTimerRef.current);
      loadTimerRef.current = null;
    }
  }

  function triggerMixAutoSave() {
    setMixSaveState("saving");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      setMixSaveState("saved");
    }, 320);
  }

  function loadSongWithPreload(songId, { navigateToMixer = false, reason = "SELECT_SONG" } = {}) {
    if (transportState === "PLAYING") {
      showToast("Bloqueado durante PLAYING (RF-18)");
      return;
    }
    const target = songs.find((s) => s.id === songId);
    if (!target) return;

    clearLoadTimer();
    setSoloByBus(EMPTY_SOLO);
    setSelectedSongId(songId);
    setSeconds(0);
    setTransportState("LOADING");
    addLog(reason, `Precarga secuencial iniciada: "${target.title}" (${formatRate(target.sampleRate)}).`);
    if (navigateToMixer) {
      setSubScreen(null);
      setScreen("mixer");
    }

    loadTimerRef.current = setTimeout(() => {
      if (!target.integrityOk) {
        setTransportState("SONG_ERROR");
        addLog("LOAD_FAIL", `ERR-06 en "${target.title}": ${target.integrityError}`, "error");
      } else {
        setTransportState("READY");
        setSeconds(0);
        addLog("LOAD_OK", `"${target.title}" lista en READY (00:00). Esperando PLAY manual.`);
      }
      loadTimerRef.current = null;
    }, 420);
  }

  function handleSongEnd() {
    if (nextSong) {
      addLog("SONG_END", `Fin natural de "${selectedSong?.title}". Precargando "${nextSong.title}" (disparo manual).`);
      showToast(`Fin de canción — Precargando "${nextSong.title}" (Play manual)`);
      loadSongWithPreload(nextSong.id, { reason: "SONG_END_PRELOAD" });
    } else {
      setTransportState("READY");
      setSeconds(0);
      addLog("SONG_END", `Fin de la última canción del setlist. Transporte en READY (00:00).`);
      showToast("Fin de la última canción — Listo en 00:00 (Play manual)");
    }
  }

  function handlePlayPause() {
    if (transportState === "PLAYING") {
      setTransportState("PAUSED");
      addLog("PAUSE", `Pausa en ${selectedSong?.title}.`);
    } else if (transportState === "READY" || transportState === "PAUSED") {
      setAudioFocusBanner(false);
      setTransportState("PLAYING");
      addLog("PLAY", `Reproducción iniciada: "${selectedSong?.title}".`);
    }
  }

  function handleStop() {
    if (transportState !== "PLAYING" && transportState !== "PAUSED") return;
    // Simula confirmación diferida engineStopped (≤ 20 ms) antes de mostrar 00:00
    setTimeout(() => {
      setTransportState("READY");
      setSeconds(0);
      addLog("STOP", `Detención confirmada (engineStopped ≤ 20 ms) → 00:00.`);
    }, 20);
  }

  function handleCancelLoad() {
    clearLoadTimer();
    setTransportState("IDLE");
    setSelectedSongId(null);
    setSeconds(0);
    addLog("CANCEL_LOAD", "Precarga cancelada por el usuario → IDLE.");
  }

  function handlePrev() {
    if (!activeSetlist || songIndexInSetlist <= 0 || transportState === "PLAYING") return;
    loadSongWithPreload(activeSetlist.songIds[songIndexInSetlist - 1], { reason: "PREV" });
  }

  function handleNext() {
    if (
      !activeSetlist ||
      songIndexInSetlist < 0 ||
      songIndexInSetlist >= activeSetlist.songIds.length - 1 ||
      transportState === "PLAYING"
    ) {
      return;
    }
    loadSongWithPreload(activeSetlist.songIds[songIndexInSetlist + 1], { reason: "NEXT" });
  }

  // Mutaciones de canción (serializadas + configVersion++)
  function updateSong(songId, updater, triggerAutoSave = true) {
    setSongs((prev) =>
      prev.map((s) => {
        if (s.id !== songId) return s;
        const next = updater(s);
        return { ...next, configVersion: s.configVersion + 1 };
      })
    );
    if (triggerAutoSave) triggerMixAutoSave();
  }

  function handleSetSourceGain(songId, stemId, val) {
    updateSong(songId, (s) => ({
      ...s,
      stems: s.stems.map((st) => (st.id === stemId ? { ...st, sourceGainDb: val } : st)),
    }));
  }

  function handleSetSendGain(songId, stemId, busId, val) {
    updateSong(songId, (s) => ({
      ...s,
      stems: s.stems.map((st) =>
        st.id === stemId
          ? { ...st, sends: { ...st.sends, [busId]: { ...st.sends[busId], gainDb: val } } }
          : st
      ),
    }));
  }

  function handleToggleSourceMute(songId, stemId) {
    updateSong(songId, (s) => ({
      ...s,
      stems: s.stems.map((st) => (st.id === stemId ? { ...st, isSourceMuted: !st.isSourceMuted } : st)),
    }));
  }

  function handleToggleMonitorSendMute(songId, stemId) {
    updateSong(songId, (s) => ({
      ...s,
      stems: s.stems.map((st) =>
        st.id === stemId
          ? {
              ...st,
              sends: {
                ...st.sends,
                MONITOR: { ...st.sends.MONITOR, isMuted: !st.sends.MONITOR.isMuted },
              },
            }
          : st
      ),
    }));
  }

  function handleToggleClickMute(songId) {
    updateSong(songId, (s) => ({ ...s, isClickMuted: !s.isClickMuted }));
  }

  function handleToggleSolo(busId, stemId) {
    setSoloByBus((prev) => {
      const list = prev[busId] || [];
      const next = list.includes(stemId) ? list.filter((x) => x !== stemId) : [...list, stemId];
      return { ...prev, [busId]: next };
    });
  }

  function handleClearBusSolo(busId) {
    setSoloByBus((prev) => ({ ...prev, [busId]: [] }));
  }

  function handleSelectPhysicalInput(songId, inputNum) {
    updateSong(songId, (s) => ({ ...s, selectedPhysicalInput: inputNum }));
  }

  function handleSetInputGain(songId, val) {
    updateSong(songId, (s) => ({ ...s, inputGainDb: val }));
  }

  function handleToggleInputMute(songId) {
    updateSong(songId, (s) => ({ ...s, inputMuted: !s.inputMuted }));
  }

  function handleEnableClickToFoh(songId, fohBusId) {
    updateSong(
      songId,
      (s) => ({
        ...s,
        allowClickToExternalOutput: true,
        clickExternalBusId: fohBusId,
        stems: s.stems.map((st) =>
          st.isClick
            ? {
                ...st,
                sends: {
                  ...st.sends,
                  FOH_1: { gainDb: fohBusId === "FOH_1" ? -6.0 : NEG_INF_DB },
                  FOH_2: { gainDb: fohBusId === "FOH_2" ? -6.0 : NEG_INF_DB },
                  FOH_3: { gainDb: fohBusId === "FOH_3" ? -6.0 : NEG_INF_DB },
                },
              }
            : st
        ),
      }),
      true
    );
    addLog("CLICK_FOH_ENABLED", `Click habilitado explícitamente hacia ${fohBusId} (commitClickFohEnable).`, "warn");
    showToast(`Click habilitado en ${fohBusId} tras confirmación`);
  }

  function handleDisableClickToFoh(songId) {
    updateSong(
      songId,
      (s) => ({
        ...s,
        allowClickToExternalOutput: false,
        clickExternalBusId: null,
        stems: s.stems.map((st) =>
          st.isClick
            ? {
                ...st,
                sends: {
                  ...st.sends,
                  FOH_1: { gainDb: NEG_INF_DB },
                  FOH_2: { gainDb: NEG_INF_DB },
                  FOH_3: { gainDb: NEG_INF_DB },
                },
              }
            : st
        ),
      }),
      true
    );
    addLog("CLICK_FOH_DISABLED", "Click a FOH desactivado y silenciado (commitClickFohDisable).");
    showToast("Click bloqueado a FOH nuevamente (OFF)");
  }

  function handleSaveRouting(songId, nextRoutes, nextSends) {
    updateSong(
      songId,
      (s) => ({
        ...s,
        busRoutes: { ...nextRoutes },
        stems: s.stems.map((st) => ({
          ...st,
          sends: {
            FOH_1: { gainDb: nextSends[st.id]?.FOH_1 ?? st.sends.FOH_1.gainDb },
            FOH_2: { gainDb: nextSends[st.id]?.FOH_2 ?? st.sends.FOH_2.gainDb },
            FOH_3: { gainDb: nextSends[st.id]?.FOH_3 ?? st.sends.FOH_3.gainDb },
            // Conserva isMuted confirmado de Monitor sin sobreescribirlo
            MONITOR: {
              ...st.sends.MONITOR,
              gainDb: nextSends[st.id]?.MONITOR ?? st.sends.MONITOR.gainDb,
            },
          },
        })),
      }),
      false
    );
    addLog("ROUTING_SAVED", `Ruteo 1:1 publicado y guardado para "${selectedSong?.title}".`);
    showToast("Configuración de ruteo guardada");
  }

  // Biblioteca CRUD
  function handleImportSong(newSong) {
    setSongs((prev) => [newSong, ...prev]);
    addLog("IMPORT_COMMITTED", `Canción "${newSong.title}" importada (${newSong.stems.length} stems mono).`);
    showToast(`"${newSong.title}" importada y confirmada (COMMITTED)`);
  }

  function handleDeleteSong(songId) {
    const target = songs.find((s) => s.id === songId);
    setSongs((prev) => prev.filter((s) => s.id !== songId));
    setSetlists((prev) =>
      prev.map((sl) => ({ ...sl, songIds: sl.songIds.filter((id) => id !== songId) }))
    );
    setTempSetlist((prev) =>
      prev ? { ...prev, songIds: prev.songIds.filter((id) => id !== songId) } : null
    );
    if (selectedSongId === songId) {
      setSelectedSongId(null);
      setTransportState("IDLE");
      setSeconds(0);
    }
    addLog("DELETE_COMMITTED", `Canción "${target?.title}" eliminada de biblioteca y referencias.`);
    showToast(`"${target?.title}" eliminada (originales externos intactos)`);
  }

  function handleToggleIntegrity(songId) {
    setSongs((prev) =>
      prev.map((s) =>
        s.id === songId
          ? {
              ...s,
              integrityOk: !s.integrityOk,
              integrityError: s.integrityOk
                ? "ERR-06: Archivo stem 'bass.wav' faltante o cabecera truncada en filesDir/stems/."
                : null,
            }
          : s
      )
    );
  }

  // Setlists CRUD
  function handleCreatePermanentSetlist(name) {
    const id = `sl-perm-${Date.now()}`;
    const created = { id, name, isTemporary: false, updatedAt: "Ahora", songIds: [] };
    setSetlists((prev) => [created, ...prev]);
    setSubScreen({ type: "setlistEditor", id });
    addLog("SETLIST_CREATED", `Setlist permanente "${name}" creado.`);
  }

  function handleCreateOrEditTemp() {
    if (!tempSetlist) {
      const fresh = { id: "sl-temp", name: "Setlist Temporal", isTemporary: true, updatedAt: "Solo esta sesión", songIds: [] };
      setTempSetlist(fresh);
      setSubScreen({ type: "setlistEditor", id: "sl-temp" });
    } else {
      setSubScreen({ type: "setlistEditor", id: tempSetlist.id });
    }
  }

  function handleDiscardTemp() {
    if (activeSetlistId === "sl-temp" && setlists.length > 0) {
      setActiveSetlistId(setlists[0].id);
    }
    setTempSetlist(null);
    showToast("Setlist temporal descartado");
  }

  function handleSaveSetlist(id, nextName, nextSongIds) {
    if (id === "sl-temp") {
      setTempSetlist((prev) => (prev ? { ...prev, songIds: nextSongIds } : null));
    } else {
      setSetlists((prev) =>
        prev.map((sl) =>
          sl.id === id ? { ...sl, name: nextName, songIds: nextSongIds, updatedAt: "Ahora" } : sl
        )
      );
    }
  }

  function handleRenamePermanent(id, nextName) {
    setSetlists((prev) =>
      prev.map((sl) => (sl.id === id ? { ...sl, name: nextName, updatedAt: "Ahora" } : sl))
    );
    showToast(`Setlist renombrado a "${nextName}"`);
  }

  function handleDeletePermanent(id) {
    const target = setlists.find((s) => s.id === id);
    setSetlists((prev) => prev.filter((s) => s.id !== id));
    if (activeSetlistId === id) {
      const remaining = setlists.filter((s) => s.id !== id);
      setActiveSetlistId(remaining[0]?.id || tempSetlist?.id || null);
    }
    showToast(`Setlist "${target?.name}" eliminado (canciones intactas en Biblioteca)`);
  }

  // Hardware & Fallos (UI-09 / UI-10 / UI-11 / UI-12 / UI-13)
  function handleSwitchProfile(profileId) {
    const prof = HARDWARE_PROFILES[profileId];
    setHardwareState((prev) => ({ ...prev, profileId }));
    // Ajustar rutas por defecto para visualizar 2 outs vs 4 outs sin colisiones
    setSongs((prev) =>
      prev.map((s) => ({
        ...s,
        busRoutes:
          profileId === "UMC404HD"
            ? { FOH_1: 1, FOH_2: 2, FOH_3: 3, MONITOR: 4 }
            : { FOH_1: 1, FOH_2: null, FOH_3: null, MONITOR: 2 },
      }))
    );
    if (profileId === "UMC22" && (activeBus === "FOH_2" || activeBus === "FOH_3")) {
      setActiveBus("FOH_1");
    }
    addLog(
      "USB_PROFILE_CHANGED",
      `Perfil de interfaz cambiado a ${prof.model} (${prof.outputs} salidas${prof.od01Conditioned ? " · OD-01 condicionado" : ""}).`
    );
  }

  function handleSimulateUsbDisconnect() {
    clearLoadTimer();
    setTouchLock(false); // Alerta crítica rompe velo táctil en UI-06
    setHardwareState((prev) => ({
      ...prev,
      connected: false,
      authorized: false,
      reconnectStatus: "disconnected",
    }));
    setTransportState("SAFE_STOPPED_USB_ERROR");
    setSeconds(0);
    setSoloByBus(EMPTY_SOLO);
    addLog(
      "USB_DISCONNECTED",
      "ERR-01: Desconexión USB detectada. Stream invalidado y silencio seguro en ≤ 50 ms.",
      "error"
    );
  }

  function handleSimulateFatalAudio() {
    clearLoadTimer();
    setTouchLock(false);
    setFatalErrorCode("API-ERR-AUDIO-FATAL · Oboe callback error (-899) · generationId++");
    setTransportState("SAFE_STOPPED_AUDIO_ERROR");
    setSeconds(0);
    setSoloByBus(EMPTY_SOLO);
    addLog(
      "FATAL_AUDIO_ERROR",
      "ERR-11: Error interno del motor con USB conectada. Salidas en silencio seguro.",
      "error"
    );
  }

  function handleSimulateSongError() {
    if (!selectedSong) return;
    setSongs((prev) =>
      prev.map((s) =>
        s.id === selectedSong.id
          ? {
              ...s,
              integrityOk: false,
              integrityError: "ERR-06: Archivo WAV 'synths.wav' corrupto o ilegible en eMMC.",
            }
          : s
      )
    );
    setTransportState("SONG_ERROR");
    setSubScreen(null);
    setScreen("mixer");
    addLog("SONG_ERROR", `ERR-06 simulado sobre "${selectedSong.title}".`, "error");
  }

  function handleConfirmUsbRestore() {
    setHardwareState((prev) => ({ ...prev, connected: true, authorized: true }));
    setSoloByBus(EMPTY_SOLO);
    if (selectedSongId) {
      loadSongWithPreload(selectedSongId, { reason: "USB_RESTORE" });
    } else {
      setTransportState("IDLE");
    }
    showToast("Sesión USB restaurada en READY (sin auto-reproducción)");
  }

  function handleReturnToIdleFromUsb() {
    setTransportState("IDLE");
    setStageMode(false);
    setTouchLock(false);
    setSubScreen(null);
    setScreen("audio");
    addLog("USB_RETURN_IDLE", "Retorno manual a IDLE para revisar interfaz en UI-09.");
  }

  function handleConfirmAudioRecovery() {
    setFatalErrorCode(null);
    setSoloByBus(EMPTY_SOLO);
    if (selectedSongId) {
      loadSongWithPreload(selectedSongId, { reason: "AUDIO_RECOVERY_ERR11" });
    } else {
      setTransportState("IDLE");
    }
    showToast("Motor reinicializado sin desconectar USB (READY · 00:00)");
  }

  function handleExportLogs() {
    const payload = {
      app: "BackTrack Live Multitrack Player (Prototype)",
      exportedAt: new Date().toISOString(),
      certificationUnit: {
        deviceModel: "Xiaomi Redmi 10",
        androidApi: 35,
        interfaceModel: hardware.profile.model,
        sampleRate: hardware.sampleRate,
        bufferFrames: hardware.bufferFrames,
      },
      transportState,
      xrunCountTotal: xrunCount,
      startupRecovery,
      events: logs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `backtrack-live-diag-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Logs locales exportados (100% offline)");
  }

  // Navegación a subpantallas
  function openRoutingForSong(songId) {
    setSubScreen({ type: "routing", id: songId });
  }

  function openMonitorClickForSong(songId) {
    setSubScreen({ type: "monitorClick", id: songId });
  }

  function openDiagnostics() {
    setStageMode(false);
    setSubScreen({ type: "diagnostics" });
  }

  const subScreenSong =
    subScreen?.id ? songs.find((s) => s.id === subScreen.id) || selectedSong : selectedSong;

  const editingSetlist =
    subScreen?.type === "setlistEditor"
      ? subScreen.id === "sl-temp"
        ? tempSetlist
        : setlists.find((sl) => sl.id === subScreen.id)
      : null;

  // Overlays de prioridad máxima (UI-11 / UI-12), incluso por encima de UI-06
  const criticalOverlay =
    transportState === "SAFE_STOPPED_USB_ERROR" ? (
      <UsbSafeStoppedOverlay
        hardware={hardware}
        onSimulateReconnectCompatible={() =>
          setHardwareState((p) => ({
            ...p,
            connected: true,
            authorized: true,
            reconnectStatus: "compatible",
          }))
        }
        onSimulateReconnectIncompatible={() =>
          setHardwareState((p) => ({
            ...p,
            connected: true,
            authorized: false,
            reconnectStatus: "incompatible",
          }))
        }
        onConfirmRestore={handleConfirmUsbRestore}
        onReturnToIdle={handleReturnToIdleFromUsb}
        onOpenDiagnostics={openDiagnostics}
      />
    ) : transportState === "SAFE_STOPPED_AUDIO_ERROR" ? (
      <FatalAudioOverlay
        errorCode={fatalErrorCode}
        onConfirmRecovery={handleConfirmAudioRecovery}
        onOpenDiagnostics={openDiagnostics}
      />
    ) : null;

  if (stageMode) {
    return (
      <div className={mobilePreview ? "mobile-preview-outer" : ""}>
        <div className={mobilePreview ? "mobile-preview-frame" : ""}>
          <StageModeScreen
            songs={songs}
            activeSetlist={activeSetlist}
            song={selectedSong}
            nextSong={nextSong}
            songIndexInSetlist={songIndexInSetlist}
            setlistCount={activeSetlist ? activeSetlist.songIds.length : 0}
            transportState={transportState}
            seconds={seconds}
            touchLock={touchLock}
            keepAwake={keepAwake}
            hardware={hardware}
            xrunCount={xrunCount}
            meters={meters}
            inputMonitorStatus={inputMonitorStatus}
            mixSaveState={mixSaveState}
            onPlayPause={handlePlayPause}
            onStop={handleStop}
            onPrev={handlePrev}
            onNext={handleNext}
            onSelectSong={(id) => loadSongWithPreload(id, { reason: "STAGE_SETLIST_SELECT" })}
            onCancelLoad={handleCancelLoad}
            onRetryLoad={() => selectedSong && loadSongWithPreload(selectedSong.id, { reason: "RETRY" })}
            onSetMonitorSendGain={(songId, stemId, val) =>
              handleSetSendGain(songId, stemId, "MONITOR", val)
            }
            onToggleMonitorSendMute={handleToggleMonitorSendMute}
            onSetInputGain={handleSetInputGain}
            onToggleInputMute={handleToggleInputMute}
            onToggleClickMute={handleToggleClickMute}
            onToggleTouchLock={() => setTouchLock((v) => !v)}
            onToggleKeepAwake={() => setKeepAwake((v) => !v)}
            onExitStageMode={() => {
              setStageMode(false);
              setTouchLock(false);
              addLog("STAGE_MODE_EXIT", "Salida explícita (1.5 s) de Modo Escenario.");
              showToast("Modo Escenario desactivado");
            }}
            onShortExitHint={() => showToast("Mantén pulsado «Salir» durante 1.5 s para desbloquear")}
          />
          {criticalOverlay}
          {toast && (
            <div className="toast" role="status">
              <Check size={17} /> {toast}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={mobilePreview ? "mobile-preview-outer" : ""}>
      <div className={`app-shell ${mobilePreview ? "mobile-preview-frame is-mobile-sim" : ""}`}>
        <aside className="side-rail">
          <Brand compact />
          <nav className="desktop-nav" aria-label="Navegación principal">
            {NAV_ITEMS.map((item) => (
              <NavButton
                key={item.id}
                item={item}
                active={!subScreen && screen === item.id}
                onClick={() => {
                  setSubScreen(null);
                  setScreen(item.id);
                }}
              />
            ))}
          </nav>
          <div className="rail-foot">
            <button
              type="button"
              className="icon-button"
              aria-label="Diagnóstico y Logs (UI-10)"
              title="Diagnóstico y Logs (UI-10)"
              onClick={openDiagnostics}
            >
              <Activity size={19} />
            </button>
            <span>UI-01..UI-13 · v1.0</span>
          </div>
        </aside>

        <main className="main-shell">
          <TopBar
            screen={screen}
            subScreen={subScreen}
            hardware={hardware}
            xrunCount={xrunCount}
            stageMode={stageMode}
            onOpenDiagnostics={openDiagnostics}
            onOpenAudio={() => {
              setSubScreen(null);
              setScreen("audio");
            }}
            mobilePreview={mobilePreview}
            onToggleMobilePreview={() => setMobilePreview((v) => !v)}
          />

          <div className="page-content">
            {subScreen?.type === "setlistEditor" && editingSetlist ? (
              <SetlistEditorScreen
                setlist={editingSetlist}
                songs={songs}
                onBack={() => setSubScreen(null)}
                onSaveSetlist={handleSaveSetlist}
              />
            ) : subScreen?.type === "routing" && subScreenSong ? (
              <RoutingScreen
                song={subScreenSong}
                hardware={hardware}
                onBack={() => setSubScreen(null)}
                onSaveRouting={handleSaveRouting}
              />
            ) : subScreen?.type === "monitorClick" && subScreenSong ? (
              <MonitorClickScreen
                song={subScreenSong}
                hardware={hardware}
                meters={
                  subScreenSong.id === selectedSong?.id
                    ? meters
                    : { tick: 0, MONITOR: { peakDbfs: -60, grDb: 0 } }
                }
                inputMonitorStatus={computeInputMonitorStatus(
                  subScreenSong,
                  subScreenSong.id === selectedSong?.id
                )}
                mixSaveState={mixSaveState}
                onBack={() => setSubScreen(null)}
                onSelectPhysicalInput={handleSelectPhysicalInput}
                onSetInputGain={handleSetInputGain}
                onToggleInputMute={handleToggleInputMute}
                onSetMonitorSendGain={(songId, stemId, val) =>
                  handleSetSendGain(songId, stemId, "MONITOR", val)
                }
                onToggleMonitorSendMute={handleToggleMonitorSendMute}
                onToggleClickMute={handleToggleClickMute}
                onGrantMicPermission={() => {
                  setHardwareState((p) => ({ ...p, micPermission: true }));
                  addLog("MIC_PERMISSION_GRANTED", "Permiso RECORD_AUDIO concedido.");
                  showToast("Permiso RECORD_AUDIO concedido — Monitor activo");
                }}
                onEnableClickToFoh={handleEnableClickToFoh}
                onDisableClickToFoh={handleDisableClickToFoh}
              />
            ) : subScreen?.type === "diagnostics" ? (
              <DiagnosticsScreen
                transportState={transportState}
                hardware={hardware}
                xrunCount={xrunCount}
                startupRecovery={startupRecovery}
                logs={logs}
                onBack={() => setSubScreen(null)}
                onExportLogs={handleExportLogs}
                onPurgeQuarantineItem={(qId) => {
                  setStartupRecovery((prev) => ({
                    ...prev,
                    quarantinedItems: prev.quarantinedItems.filter((q) => q.quarantineId !== qId),
                  }));
                  addLog("QUARANTINE_PURGED", `Elemento ${qId} purgado (OPEN → PURGING → PURGED).`);
                  showToast(`Elemento ${qId} eliminado y resuelto`);
                }}
                onExportQuarantineItem={(item) => {
                  const blob = new Blob([JSON.stringify(item, null, 2)], { type: "application/json" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `${item.quarantineId}-manifest.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  showToast(`Diagnóstico de ${item.quarantineId} exportado localmente`);
                }}
                onSimulateUsbDisconnect={handleSimulateUsbDisconnect}
                onSimulateFatalAudio={handleSimulateFatalAudio}
                onSimulateSongError={handleSimulateSongError}
                onSimulateXrun={() => {
                  setXrunCount((c) => c + 1);
                  addLog("XRUN_DETECTED", "ERR-08: Buffer underrun detectado por el motor RT.", "warn");
                  showToast("XRUN detectado (revisar tamaño de buffer / MIUI)");
                }}
                onSimulateFocusLoss={() => {
                  if (transportState === "PLAYING") setTransportState("PAUSED");
                  setAudioFocusBanner(true);
                  setSubScreen(null);
                  setScreen("mixer");
                  addLog("AUDIO_FOCUS_LOSS", "ERR-09: Pérdida de foco de audio del sistema. Silencio seguro.", "warn");
                }}
                onSimulateQuarantine={() => {
                  const qId = `q-${Date.now().toString().slice(-4)}`;
                  setStartupRecovery((prev) => ({
                    ...prev,
                    quarantinedItems: [
                      {
                        quarantineId: qId,
                        originOp: "IMPORT_SONG",
                        reasonCode: "AMBIGUOUS_COMMIT_FS",
                        createdAt: new Date().toLocaleString("es-CO"),
                        artifactsMissing: prev.quarantinedItems.length % 2 === 1,
                      },
                      ...prev.quarantinedItems,
                    ],
                  }));
                  addLog("STARTUP_QUARANTINE", `Entrada ${qId} aislada en StartupRecoveryView.`, "warn");
                  showToast(`Cuarentena ${qId} simulada (visible en UI-01 y UI-10)`);
                }}
              />
            ) : screen === "library" ? (
              <LibraryScreen
                songs={songs}
                setlists={setlists}
                tempSetlist={tempSetlist}
                startupRecovery={startupRecovery}
                playing={transportState === "PLAYING"}
                selectedSongId={selectedSongId}
                onImportSong={handleImportSong}
                onLoadSong={(id) => loadSongWithPreload(id, { navigateToMixer: true })}
                onOpenRouting={openRoutingForSong}
                onOpenMonitorClick={openMonitorClickForSong}
                onDeleteSong={handleDeleteSong}
                onToggleIntegrity={handleToggleIntegrity}
                onOpenDiagnostics={openDiagnostics}
              />
            ) : screen === "setlists" ? (
              <SetlistsScreen
                songs={songs}
                setlists={setlists}
                tempSetlist={tempSetlist}
                activeSetlistId={activeSetlistId}
                onActivateSetlist={(id) => {
                  setActiveSetlistId(id);
                  const target = id === "sl-temp" ? tempSetlist : setlists.find((s) => s.id === id);
                  if (target?.songIds[0] && transportState !== "PLAYING") {
                    loadSongWithPreload(target.songIds[0], { reason: "ACTIVATE_SETLIST" });
                  }
                  showToast(`Setlist "${target?.name}" activado`);
                }}
                onCreatePermanent={handleCreatePermanentSetlist}
                onCreateOrEditTemp={handleCreateOrEditTemp}
                onDiscardTemp={handleDiscardTemp}
                onEditSetlist={(id) => setSubScreen({ type: "setlistEditor", id })}
                onRenamePermanent={handleRenamePermanent}
                onDeletePermanent={handleDeletePermanent}
                onOpenMixer={() => setScreen("mixer")}
              />
            ) : screen === "mixer" ? (
              <MixerScreen
                songs={songs}
                activeSetlist={activeSetlist}
                song={selectedSong}
                songIndexInSetlist={songIndexInSetlist}
                transportState={transportState}
                seconds={seconds}
                activeBus={activeBus}
                soloByBus={soloByBus}
                hardware={hardware}
                meters={meters}
                inputMonitorStatus={inputMonitorStatus}
                mixSaveState={mixSaveState}
                audioFocusBanner={audioFocusBanner}
                onDismissFocusBanner={() => setAudioFocusBanner(false)}
                onSelectBus={setActiveBus}
                onPlayPause={handlePlayPause}
                onStop={handleStop}
                onPrev={handlePrev}
                onNext={handleNext}
                onCancelLoad={handleCancelLoad}
                onRetryLoad={() => selectedSong && loadSongWithPreload(selectedSong.id, { reason: "RETRY" })}
                onSelectSong={(id) => loadSongWithPreload(id, { reason: "SELECT_SONG" })}
                onEnterStageMode={() => {
                  setStageMode(true);
                  addLog("STAGE_MODE_ENTER", "Modo Escenario (UI-06) activado.");
                }}
                onOpenRouting={openRoutingForSong}
                onOpenMonitorClick={openMonitorClickForSong}
                onGoLibrary={() => setScreen("library")}
                onSetSourceGain={handleSetSourceGain}
                onSetSendGain={handleSetSendGain}
                onToggleSourceMute={handleToggleSourceMute}
                onToggleMonitorSendMute={handleToggleMonitorSendMute}
                onToggleClickMute={handleToggleClickMute}
                onToggleSolo={handleToggleSolo}
                onClearBusSolo={handleClearBusSolo}
                onSetInputGain={handleSetInputGain}
                onToggleInputMute={handleToggleInputMute}
              />
            ) : (
              <AudioDeviceScreen
                hardware={hardware}
                onSwitchProfile={handleSwitchProfile}
                onToggleAuthorized={() => {
                  setHardwareState((p) => ({ ...p, authorized: !p.authorized }));
                  showToast(
                    hardware.authorized
                      ? "Autorización USB revocada (simulación)"
                      : `Interfaz ${hardware.profile.shortName} autorizada`
                  );
                }}
                onSetSampleRate={(rate) => {
                  setHardwareState((p) => ({ ...p, sampleRate: rate }));
                  addLog("SAMPLE_RATE_SET", `Frecuencia configurada a ${formatRate(rate)}.`);
                }}
                onSetBufferFrames={(frames) => {
                  setHardwareState((p) => ({ ...p, bufferFrames: frames }));
                  addLog("BUFFER_SET", `Tamaño de buffer cambiado a ${frames} frames.`);
                }}
                onToggleMicPermission={() => {
                  setHardwareState((p) => ({ ...p, micPermission: !p.micPermission }));
                  addLog(
                    hardware.micPermission ? "CAPTURE_DEGRADED" : "MIC_PERMISSION_GRANTED",
                    hardware.micPermission
                      ? "ERR-04: Permiso RECORD_AUDIO revocado (entrada silenciada, FOH activo)."
                      : "Permiso RECORD_AUDIO concedido.",
                    hardware.micPermission ? "warn" : "info"
                  );
                }}
                onToggleNotifPermission={() =>
                  setHardwareState((p) => ({ ...p, notifPermission: !p.notifPermission }))
                }
                onToggleBatteryExcluded={() =>
                  setHardwareState((p) => ({ ...p, batteryExcluded: !p.batteryExcluded }))
                }
                onOpenDiagnostics={openDiagnostics}
                onTestOutputs={() =>
                  showToast(
                    `Prueba secuencial completada en ${hardware.profile.shortName}: ${hardware.profile.outputs} salidas verificadas (≤ -6 dBFS)`
                  )
                }
              />
            )}
          </div>
        </main>

        <nav className="mobile-nav" aria-label="Navegación principal">
          {NAV_ITEMS.map((item) => (
            <NavButton
              key={item.id}
              item={item}
              active={!subScreen && screen === item.id}
              onClick={() => {
                setSubScreen(null);
                setScreen(item.id);
              }}
            />
          ))}
        </nav>

        {criticalOverlay}
        {toast && (
          <div className="toast" role="status">
            <Check size={17} /> {toast}
          </div>
        )}
      </div>
    </div>
  );
}
