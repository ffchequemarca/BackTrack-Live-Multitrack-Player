import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CircleStop,
  Headphones,
  Loader2,
  Lock,
  Mic2,
  MicOff,
  Music2,
  Pause,
  Play,
  Route,
  SlidersHorizontal,
  VolumeX,
  Waves,
  X,
  Zap,
} from "lucide-react";
import {
  BUS_META,
  dbToLinear,
  formatRate,
  formatTime,
} from "../data/initialState";
import { FaderControl, PeakGrMeter } from "../components/Common";
import { SongErrorPanel } from "../components/RecoveryOverlays";

export function MixerScreen({
  songs,
  activeSetlist,
  song,
  songIndexInSetlist,
  transportState,
  seconds,
  activeBus,
  soloByBus,
  hardware,
  meters,
  inputMonitorStatus,
  mixSaveState,
  audioFocusBanner,
  onDismissFocusBanner,
  onSelectBus,
  onPlayPause,
  onStop,
  onPrev,
  onNext,
  onCancelLoad,
  onRetryLoad,
  onSelectSong,
  onEnterStageMode,
  onOpenRouting,
  onOpenMonitorClick,
  onGoLibrary,
  onSetSourceGain,
  onSetSendGain,
  onToggleSourceMute,
  onToggleMonitorSendMute,
  onToggleClickMute,
  onToggleSolo,
  onClearBusSolo,
  onSetInputGain,
  onToggleInputMute,
}) {
  const [songPickerOpen, setSongPickerOpen] = useState(false);
  // Selector explícito de etapa: "SENDS" (envío al bus activo) vs "SOURCE" (nivel fuente base SRC)
  const [gainStage, setGainStage] = useState("SENDS");

  const playing = transportState === "PLAYING";
  const loading = transportState === "LOADING";
  const isIdle = transportState === "IDLE" || !song;
  const isSongError = transportState === "SONG_ERROR";

  const setlistCount = activeSetlist ? activeSetlist.songIds.length : 0;
  const canPrev = !playing && songIndexInSetlist > 0;
  const canNext = !playing && songIndexInSetlist >= 0 && songIndexInSetlist < setlistCount - 1;

  const visibleBuses = hardware.profile.buses;
  const currentBus = visibleBuses.includes(activeBus) ? activeBus : visibleBuses[0];
  const busSoloSet = soloByBus[currentBus] || [];
  const hasSoloInActiveBus = busSoloSet.length > 0;
  const rateMismatch = song && !hardware.profile.supportedRates.includes(song.sampleRate);

  const activeBusRoute = song ? song.busRoutes[currentBus] : null;
  const activeMeter = meters[currentBus] || { peakDbfs: -60, grDb: 0 };

  function computeChannelLevel(stem) {
    if (!playing || !song) return 0;
    if (stem.isSourceMuted) return 0;
    if (stem.isClick && song.isClickMuted) return 0;
    if (currentBus === "MONITOR" && !stem.isClick && stem.sends.MONITOR.isMuted) return 0;
    if (stem.isClick && currentBus !== "MONITOR") {
      if (!song.allowClickToExternalOutput || song.clickExternalBusId !== currentBus) return 0;
    }
    if (hasSoloInActiveBus) {
      const isSoloed = busSoloSet.includes(stem.id);
      const clickSoloSafe = stem.isClick && currentBus === "MONITOR";
      if (!isSoloed && !clickSoloSafe) return 0;
    }
    const totalLinear = dbToLinear(stem.sourceGainDb) * dbToLinear(stem.sends[currentBus]?.gainDb);
    if (totalLinear <= 0.0001) return 0;
    const jitter = (meters.tick % 5) * 2;
    return Math.min(92, Math.max(12, Math.round(stem.basePeak * Math.min(1.4, totalLinear) * 0.72 + jitter)));
  }

  function computeInputMeterLevel() {
    if (!inputMonitorStatus?.active || !song) return 0;
    const lin = dbToLinear(song.inputGainDb);
    if (lin <= 0.0001) return 0;
    const wave = 0.65 + 0.35 * Math.abs(Math.sin((meters.tick + 3) * 0.14));
    return Math.min(86, Math.max(12, Math.round(52 * Math.min(1.4, lin) * wave)));
  }

  return (
    <section className="page mixer-page">
      {audioFocusBanner && (
        <div className="recovery-banner" role="alert">
          <AlertTriangle size={18} />
          <div>
            <strong>ERR-09 · Reproducción detenida por pérdida de foco de audio del sistema</strong>
            <p>Las salidas quedaron en silencio seguro sin usar el altavoz interno. Retoma manualmente con PLAY.</p>
          </div>
          <button type="button" className="button ghost small" onClick={onDismissFocusBanner}>
            Entendido
          </button>
        </div>
      )}

      {/* Barra superior de sesión */}
      <div className="session-strip">
        <div className="session-info">
          <span>
            {activeSetlist?.isTemporary ? "SETLIST TEMPORAL (VOLÁTIL)" : "SETLIST ACTIVO"}
          </span>
          <strong>{activeSetlist ? activeSetlist.name : "Sin setlist activo"}</strong>
          <small>
            {songIndexInSetlist >= 0
              ? `Canción ${String(songIndexInSetlist + 1).padStart(2, "0")} / ${String(setlistCount).padStart(2, "0")}`
              : `${setlistCount} canciones en setlist`}
          </small>
        </div>

        <button
          type="button"
          className="button ghost small"
          disabled={playing}
          title={playing ? "Bloqueado durante PLAYING (RF-18)" : "Seleccionar canción (SELECT_SONG)"}
          onClick={() => setSongPickerOpen(true)}
        >
          {playing ? <Lock size={14} /> : <Music2 size={15} />} Cargar
        </button>

        {song && (
          <>
            <button
              type="button"
              className="button ghost small"
              onClick={() => onOpenRouting(song.id)}
            >
              <Route size={15} /> Ruteo
            </button>
            <button
              type="button"
              className="button ghost small"
              onClick={() => onOpenMonitorClick(song.id)}
            >
              <Headphones size={15} /> Monitor / Click
            </button>
          </>
        )}

        <button type="button" className="button stage-button small" onClick={onEnterStageMode}>
          <Zap size={15} /> Modo escenario
        </button>
      </div>

      {/* Panel de transporte */}
      <div className="transport-card">
        <div className="now-playing">
          <div className="playing-art">
            {loading ? <Loader2 size={24} className="spin" /> : <Waves size={24} />}
          </div>
          <div>
            <div className={`state-line state-${transportState.toLowerCase()}`}>
              <span className={`state-dot ${playing ? "live" : ""}`} /> {transportState}
              {song && <span className="rate-tag">· {formatRate(song.sampleRate)}</span>}
            </div>
            <h2>{song ? song.title : "Sin canción seleccionada"}</h2>
            <p>
              {song
                ? `${activeSetlist?.name || "Biblioteca"} · ${song.stems.length} stems mono`
                : "Pulsa Cargar para seleccionar un tema antes del show"}
            </p>
          </div>
        </div>

        <div className="transport-time">
          <strong>{loading || isSongError ? "--:--" : formatTime(seconds)}</strong>
          <span>/ {song ? formatTime(song.durationSec) : "00:00"}</span>
          {loading ? (
            <div className="loading-bar-wrap">
              <div className="progress indeterminate">
                <i />
              </div>
              <button type="button" className="button ghost small" onClick={onCancelLoad}>
                Cancelar
              </button>
            </div>
          ) : (
            <div className="progress">
              <i
                style={{
                  width: `${
                    song && song.durationSec > 0
                      ? Math.min(100, (seconds / song.durationSec) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          )}
        </div>

        <div className="transport-controls">
          <button
            type="button"
            className="transport secondary"
            disabled={!canPrev}
            title={playing ? "Bloqueado durante PLAYING (RF-18)" : "Canción anterior (PREV)"}
            aria-label="Canción anterior"
            onClick={onPrev}
          >
            {playing ? <Lock size={16} /> : <ArrowLeft size={21} />}
          </button>
          <button
            type="button"
            className={`transport play ${playing ? "is-playing" : ""}`}
            disabled={isIdle || loading || isSongError || rateMismatch || !hardware.connected || !hardware.authorized}
            onClick={onPlayPause}
            aria-label={playing ? "Pausar" : "Reproducir"}
          >
            {playing ? <Pause size={22} /> : <Play size={22} fill="currentColor" />}
          </button>
          <button
            type="button"
            className="transport stop"
            disabled={isIdle || loading || isSongError || transportState === "READY"}
            onClick={onStop}
            aria-label="Detener"
            title="Detener y volver a 00:00 tras engineStopped (≤ 20 ms)"
          >
            <CircleStop size={24} />
          </button>
          <button
            type="button"
            className="transport secondary"
            disabled={!canNext}
            title={playing ? "Bloqueado durante PLAYING (RF-18)" : "Siguiente canción (NEXT)"}
            aria-label="Siguiente canción"
            onClick={onNext}
          >
            {playing ? <Lock size={16} /> : <ArrowRight size={21} />}
          </button>
        </div>
      </div>

      {/* UI-13 inline si SONG_ERROR */}
      {isSongError && song && (
        <SongErrorPanel
          songTitle={song.title}
          reason={song.integrityError}
          inStageMode={false}
          canPrev={canPrev}
          canNext={canNext}
          onRetry={onRetryLoad}
          onPrev={onPrev}
          onNext={onNext}
          onGoLibrary={onGoLibrary}
        />
      )}

      {/* Cabecera sticky del Mezclador: Bus + Selector Envíos/SRC + Medidor de salida */}
      {song && (
        <>
          <div className="mixer-sticky-bar">
            <div className="mixer-head">
              <div className="bus-tabs" role="tablist" aria-label="Buses de mezcla">
                {visibleBuses.map((busId) => {
                  const meta = BUS_META[busId];
                  const outNum = song.busRoutes[busId];
                  const busSoloCount = (soloByBus[busId] || []).length;
                  return (
                    <button
                      key={busId}
                      type="button"
                      role="tab"
                      aria-selected={currentBus === busId}
                      className={currentBus === busId ? "active" : ""}
                      onClick={() => onSelectBus(busId)}
                      title={meta.od01 ? "Bus condicionado a verificación física OD-01 (UMC404HD)" : undefined}
                    >
                      {meta.isMonitor && <Headphones size={15} />}
                      {meta.label}
                      {meta.od01 && <span className="od-star">*</span>}
                      <small>{outNum ? `OUT ${outNum}` : "Sin out"}</small>
                      {busSoloCount > 0 && <span className="tab-solo-dot">S</span>}
                    </button>
                  );
                })}
              </div>

              {/* Selector explícito: Envíos al Bus vs Nivel Fuente (SRC) */}
              <div className="stage-switch" role="group" aria-label="Etapa de ganancia visible">
                <button
                  type="button"
                  className={gainStage === "SENDS" ? "active" : ""}
                  onClick={() => setGainStage("SENDS")}
                >
                  <SlidersHorizontal size={14} /> Envíos → {BUS_META[currentBus].short}
                </button>
                <button
                  type="button"
                  className={gainStage === "SOURCE" ? "active amber-active" : ""}
                  onClick={() => setGainStage("SOURCE")}
                  title="Ajusta el nivel base de cada stem antes de enviarlo a todos los buses (FOH + Monitor)"
                >
                  Nivel Fuente (SRC)
                </button>
              </div>
            </div>

            <div className="mixer-meter-strip">
              <div className="meter-status-line">
                <PeakGrMeter
                  label={`${BUS_META[currentBus].short} ${activeBusRoute ? `OUT ${activeBusRoute}` : ""}`}
                  peakDbfs={activeMeter.peakDbfs}
                  grDb={activeMeter.grDb}
                  unassigned={!activeBusRoute}
                />
                {currentBus === "MONITOR" && inputMonitorStatus && (
                  <span
                    className={`input-signal-pill ${inputMonitorStatus.tone}`}
                    title="Estado real de la señal de Entrada Física en el medidor Monitor (RF-14)"
                  >
                    <i />
                    {inputMonitorStatus.active
                      ? `Retorno IN ${song.selectedPhysicalInput} activo`
                      : `Entrada física: ${inputMonitorStatus.label}`}
                  </span>
                )}
              </div>

              <div className="mini-meters-row">
                {visibleBuses
                  .filter((id) => id !== currentBus)
                  .map((id) => {
                    const m = meters[id] || { peakDbfs: -60, grDb: 0 };
                    return (
                      <PeakGrMeter
                        key={id}
                        compact
                        label={BUS_META[id].short}
                        peakDbfs={m.peakDbfs}
                        grDb={m.grDb}
                        unassigned={!song.busRoutes[id]}
                      />
                    );
                  })}
              </div>
            </div>
          </div>

          {/* Aviso contextual de etapa SRC / Solo volátil / persistencia */}
          <div className="mixer-meta-bar">
            {hasSoloInActiveBus ? (
              <div className="solo-notice">
                <span>
                  <strong>SOLO [{BUS_META[currentBus].label}] activo</strong> · Volátil: no se guarda ni
                  altera otros buses.
                </span>
                <button
                  type="button"
                  className="button ghost small"
                  onClick={() => onClearBusSolo(currentBus)}
                >
                  Limpiar Solo
                </button>
              </div>
            ) : gainStage === "SOURCE" ? (
              <div className="inline-alert amber compact-inline">
                <AlertTriangle size={14} /> Editando <strong>Nivel Fuente (SRC)</strong>: afecta tanto a{" "}
                <strong>FOH</strong> como a <strong>Monitor</strong>.
              </div>
            ) : (
              <span className="muted-small">
                Editando envíos hacia <strong>{BUS_META[currentBus].label}</strong> · Sin fader Master ·
                Doble toque = 0.0 dB
              </span>
            )}

            <span className={`persist-pill ${mixSaveState}`}>
              {mixSaveState === "saving" ? (
                <>
                  <Loader2 size={13} className="spin" /> Guardando mezcla...
                </>
              ) : mixSaveState === "error" ? (
                <>
                  <AlertTriangle size={13} /> Mezcla no persistida
                </>
              ) : (
                <>
                  <Check size={13} /> Guardado automático (v{song.configVersion})
                </>
              )}
            </span>
          </div>

          {currentBus === "MONITOR" && !hardware.micPermission && (
            <div className="inline-alert amber spaced-alert">
              <MicOff size={16} /> ERR-04: Entrada física silenciada por falta de permiso{" "}
              <code>RECORD_AUDIO</code>. Los buses FOH continúan activos.
            </div>
          )}

          {/* Lista horizontal unificada de canales (1 col móvil / 2 cols escritorio) */}
          <div className="channel-rows-grid">
            {song.stems.map((stem) => {
              const isClick = stem.isClick;
              const isFoh = currentBus !== "MONITOR";
              const clickAuthorizedForThisFoh =
                isClick &&
                isFoh &&
                song.allowClickToExternalOutput &&
                song.clickExternalBusId === currentBus;
              const fohLocked = gainStage === "SENDS" && isClick && isFoh && !clickAuthorizedForThisFoh;
              const monMuted = !isClick && stem.sends.MONITOR.isMuted;
              const isSoloed = busSoloSet.includes(stem.id);
              const levelPct = computeChannelLevel(stem);

              const activeValue =
                gainStage === "SOURCE" ? stem.sourceGainDb : stem.sends[currentBus]?.gainDb;
              const secondaryLabel =
                gainStage === "SOURCE"
                  ? `Envío ${BUS_META[currentBus].short}: ${
                      isClick && isFoh && !clickAuthorizedForThisFoh
                        ? "Bloq."
                        : `${stem.sends[currentBus]?.gainDb <= -60 ? "-∞" : `${stem.sends[currentBus]?.gainDb > 0 ? "+" : ""}${stem.sends[currentBus]?.gainDb.toFixed(1)} dB`}`
                    }`
                  : `SRC: ${stem.sourceGainDb <= -60 ? "-∞" : `${stem.sourceGainDb > 0 ? "+" : ""}${stem.sourceGainDb.toFixed(1)} dB`}`;

              return (
                <article
                  key={stem.id}
                  className={`channel-row-card ${stem.isSourceMuted ? "muted" : ""} ${
                    isClick ? "click-strip" : ""
                  }`}
                >
                  <div className="channel-row-head">
                    <div className="channel-top" style={{ "--channel": stem.color }}>
                      <span>{stem.short}</span>
                      <div>
                        <strong>{stem.name}</strong>
                        <small>
                          {isClick
                            ? currentBus === "MONITOR"
                              ? "CLICK · SOLO-SAFE"
                              : clickAuthorizedForThisFoh
                              ? `CLICK · OUT ${song.busRoutes[currentBus]}`
                              : "CLICK · BLOQ. FOH"
                            : "STEM MONO"}{" "}
                          · {secondaryLabel}
                        </small>
                      </div>
                    </div>

                    <div className="channel-row-actions">
                      {isClick ? (
                        <>
                          <button
                            type="button"
                            className={`mute-button wide ${song.isClickMuted ? "active" : ""}`}
                            title="Mute Click (independiente de MS/MM, persistido como isClickMuted)"
                            onClick={() => onToggleClickMute(song.id)}
                          >
                            <VolumeX size={14} /> CLICK
                          </button>
                          <button
                            type="button"
                            className={`mute-button ${stem.isSourceMuted ? "active" : ""}`}
                            title="Mute Source (silencia el stem en todos los buses)"
                            onClick={() => onToggleSourceMute(song.id, stem.id)}
                          >
                            MS
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className={`mute-button ${stem.isSourceMuted ? "active" : ""}`}
                            title="Mute Source (afecta FOH + Monitor)"
                            onClick={() => onToggleSourceMute(song.id, stem.id)}
                          >
                            MS
                          </button>
                          {currentBus === "MONITOR" && (
                            <button
                              type="button"
                              className={`mute-button ${monMuted ? "active" : ""}`}
                              title="Mute Monitor Send (afecta SOLO Monitor — SetMonitorSendMute)"
                              onClick={() => onToggleMonitorSendMute(song.id, stem.id)}
                            >
                              MM
                            </button>
                          )}
                          <button
                            type="button"
                            className={`solo-button ${isSoloed ? "active" : ""}`}
                            title={`Solo volátil en ${BUS_META[currentBus].label}`}
                            onClick={() => onToggleSolo(currentBus, stem.id)}
                          >
                            S
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Único fader horizontal visible según selector Envíos | SRC */}
                  <div className="channel-row-fader">
                    <FaderControl
                      orientation="horizontal"
                      label={gainStage === "SOURCE" ? "SRC" : `→ ${BUS_META[currentBus].short}`}
                      ariaLabel={
                        gainStage === "SOURCE"
                          ? `Nivel fuente ${stem.name}`
                          : `Envío ${stem.name} a ${BUS_META[currentBus].label}`
                      }
                      value={activeValue}
                      color={gainStage === "SOURCE" ? "#9e6b1b" : stem.color}
                      locked={fohLocked}
                      lockedLabel="BLOQUEADO A FOH (UI-08)"
                      onChange={(val) =>
                        gainStage === "SOURCE"
                          ? onSetSourceGain(song.id, stem.id, val)
                          : onSetSendGain(song.id, stem.id, currentBus, val)
                      }
                    />
                  </div>

                  {/* Barra de señal horizontal monocromática (plata -> Dark Raspberry cerca del techo) */}
                  <div className="meter-inline" title="Nivel del canal (pre-suma)">
                    <i style={{ width: `${levelPct}%` }} />
                    <b className="ceiling-mark" />
                  </div>
                </article>
              );
            })}

            {/* Canal de Entrada Lógica (EXCLUSIVO de Monitor) */}
            {currentBus === "MONITOR" && (
              <article
                className={`channel-row-card input-strip ${!inputMonitorStatus?.active ? "standby" : ""} ${
                  song.inputMuted || !hardware.micPermission ? "muted" : ""
                }`}
              >
                <div className="channel-row-head">
                  <div className="channel-top">
                    <span>
                      <Mic2 size={17} />
                    </span>
                    <div>
                      <strong>Entrada Física</strong>
                      <small>
                        {song.selectedPhysicalInput
                          ? `INPUT ${song.selectedPhysicalInput} · Exclusiva Monitor`
                          : "NINGUNA ASIGNADA"}
                      </small>
                    </div>
                  </div>

                  <div className="channel-row-actions">
                    {inputMonitorStatus && (
                      <span className={`input-signal-pill micro ${inputMonitorStatus.tone}`}>
                        <i /> {inputMonitorStatus.short}
                      </span>
                    )}
                    <button
                      type="button"
                      className={`mute-button wide ${song.inputMuted ? "active" : ""}`}
                      disabled={!song.selectedPhysicalInput || !hardware.micPermission}
                      title="Mute Input (silencia la entrada física en Monitor)"
                      onClick={() => onToggleInputMute(song.id)}
                    >
                      <VolumeX size={14} /> INPUT
                    </button>
                  </div>
                </div>

                <div className="channel-row-fader">
                  <FaderControl
                    orientation="horizontal"
                    label="INPUT"
                    ariaLabel="Ganancia de entrada física en Monitor"
                    value={song.inputGainDb}
                    color="#005c69"
                    locked={!song.selectedPhysicalInput || !hardware.micPermission}
                    lockedLabel={!hardware.micPermission ? "SIN PERMISO MIC" : "SIN ENTRADA"}
                    onChange={(val) => onSetInputGain(song.id, val)}
                  />
                </div>

                <div
                  className="meter-inline"
                  title={
                    inputMonitorStatus?.active
                      ? "Nivel de entrada física activo en Monitor"
                      : `Sin señal hacia Monitor (${inputMonitorStatus?.label || "DETENIDO"})`
                  }
                >
                  <i style={{ width: `${computeInputMeterLevel()}%` }} />
                  <b className="ceiling-mark" />
                </div>

                <div className="input-row-foot">
                  <span>
                    <Lock size={12} /> Nunca se envía a FOH (etapa única de Monitor)
                  </span>
                  {inputMonitorStatus && (
                    <span className="muted-small">{inputMonitorStatus.label}</span>
                  )}
                </div>
              </article>
            )}
          </div>
        </>
      )}

      {/* Modal Cargar canción (SELECT_SONG) */}
      {songPickerOpen && (
        <div className="modal-backdrop" onMouseDown={() => setSongPickerOpen(false)}>
          <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">SELECT_SONG · PRECARGA SECUENCIAL</p>
                <h2>Cargar canción en el reproductor</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setSongPickerOpen(false)}>
                <X />
              </button>
            </div>
            <div className="picker-list">
              {songs.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`picker-row ${song?.id === item.id ? "selected" : ""}`}
                  onClick={() => {
                    onSelectSong(item.id);
                    setSongPickerOpen(false);
                  }}
                >
                  <span className="picker-check">{song?.id === item.id && <Check size={15} />}</span>
                  <div>
                    <strong>{item.title}</strong>
                    <span>
                      {item.stems.length} stems · {formatRate(item.sampleRate)} ·{" "}
                      {formatTime(item.durationSec)}
                      {!item.integrityOk ? " · ERROR DE ARCHIVOS" : ""}
                    </span>
                  </div>
                </button>
              ))}
            </div>
            <div className="modal-actions">
              <span>La precarga libera la canción saliente antes de abrir la nueva</span>
              <button type="button" className="button ghost" onClick={() => setSongPickerOpen(false)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
