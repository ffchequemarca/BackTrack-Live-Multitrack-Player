import React, { useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CircleStop,
  Headphones,
  ListMusic,
  Loader2,
  Lock,
  Mic2,
  MicOff,
  Pause,
  Play,
  SlidersHorizontal,
  Sun,
  Unlock,
  Usb,
  VolumeX,
} from "lucide-react";
import {
  BUS_META,
  dbToLinear,
  formatRate,
  formatTime,
} from "../data/initialState";
import {
  FaderControl,
  HoldButton,
  PeakGrMeter,
  SlideToUnlock,
} from "../components/Common";
import { SongErrorPanel } from "../components/RecoveryOverlays";

export function StageModeScreen({
  songs,
  activeSetlist,
  song,
  nextSong,
  songIndexInSetlist,
  setlistCount,
  transportState,
  seconds,
  touchLock,
  keepAwake,
  hardware,
  xrunCount,
  meters,
  inputMonitorStatus,
  mixSaveState,
  onPlayPause,
  onStop,
  onPrev,
  onNext,
  onSelectSong,
  onCancelLoad,
  onRetryLoad,
  onSetMonitorSendGain,
  onToggleMonitorSendMute,
  onSetInputGain,
  onToggleInputMute,
  onToggleClickMute,
  onToggleTouchLock,
  onToggleKeepAwake,
  onExitStageMode,
  onShortExitHint,
}) {
  const [activeTab, setActiveTab] = useState("transport"); // transport | setlist | mix

  const playing = transportState === "PLAYING";
  const loading = transportState === "LOADING";
  const isIdle = transportState === "IDLE" || !song;
  const isSongError = transportState === "SONG_ERROR";

  const canPrev = !playing && songIndexInSetlist > 0;
  const canNext = !playing && songIndexInSetlist >= 0 && songIndexInSetlist < setlistCount - 1;

  const setlistSongs = (activeSetlist?.songIds || [])
    .map((id) => songs.find((s) => s.id === id))
    .filter(Boolean);

  const monMeter = meters.MONITOR || { peakDbfs: -60, grDb: 0 };

  function computeMonitorStemLevel(stem) {
    if (!playing || !song) return 0;
    if (stem.isSourceMuted) return 0;
    if (stem.isClick && song.isClickMuted) return 0;
    if (!stem.isClick && stem.sends.MONITOR.isMuted) return 0;
    const totalLinear = dbToLinear(stem.sourceGainDb) * dbToLinear(stem.sends.MONITOR?.gainDb);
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

  function handleTapSetlistSong(targetId) {
    if (playing) return;
    onSelectSong(targetId);
    setActiveTab("transport");
  }

  return (
    <main className="stage-mode stage-viewport">
      {/* Cabecera ultra-compacta de 1 sola línea */}
      <header className="stage-header-slim">
        <div className="stage-slim-left">
          <span className={`stage-dot ${playing ? "live" : ""}`} />
          <div className="stage-slim-meta">
            <strong>
              {transportState} · {loading || isSongError ? "--:--" : formatTime(seconds)}
            </strong>
            <small>{song ? song.title : "Sin canción"}</small>
          </div>
        </div>

        <div className="stage-slim-right">
          <span className="stage-chip ok hide-xs">
            <Usb size={13} /> {hardware.profile.shortName}
          </span>
          <span className={`stage-chip ${xrunCount > 0 ? "amber" : ""} hide-xs`}>
            <Activity size={13} /> {xrunCount}
          </span>
          {!hardware.micPermission && (
            <span className="stage-chip amber">
              <MicOff size={13} />
            </span>
          )}
          <button
            type="button"
            className={`stage-icon-btn ${keepAwake ? "active" : ""}`}
            onClick={onToggleKeepAwake}
            title="Mantener pantalla fija (FLAG_KEEP_SCREEN_ON)"
            aria-label="Pantalla fija"
          >
            <Sun size={16} />
            <span className="hide-sm">Pantalla</span>
          </button>
          <button
            type="button"
            className="stage-icon-btn"
            onClick={onToggleTouchLock}
            title="Bloqueo táctil rápido"
            aria-label="Bloqueo táctil"
          >
            <Lock size={16} />
            <span className="hide-sm">Bloquear</span>
          </button>
          <HoldButton
            durationMs={1500}
            className="exit-stage slim-exit"
            onComplete={onExitStageMode}
            onShortPress={onShortExitHint}
          >
            <Unlock size={15} /> Salir 1.5s
          </HoldButton>
        </div>
      </header>

      {/* Cuerpo de la pestaña activa (ocupa el resto del viewport sin empujar las pestañas) */}
      <section className="stage-tab-body">
        {/* PESTAÑA 1: TRANSPORTE */}
        {activeTab === "transport" && (
          <div className="stage-transport-tab">
            <div className="stage-info-col">
              <div className="stage-song compact-song">
                <p>
                  {songIndexInSetlist >= 0
                    ? `ESCENARIO · ${String(songIndexInSetlist + 1).padStart(2, "0")} / ${String(setlistCount).padStart(2, "0")} · ${activeSetlist?.name || ""}`
                    : "MODO ESCENARIO"}
                </p>
                <h1>{song ? song.title : "Sin canción seleccionada"}</h1>

                {isIdle ? (
                  <p className="stage-idle-hint">
                    Abre la pestaña <strong>Setlist</strong> para cargar una canción o sal de Modo
                    Escenario para elegir desde <strong>UI-05</strong>.
                  </p>
                ) : (
                  <>
                    <div className="stage-state">
                      <span className={playing ? "playing" : ""}>{transportState}</span>
                      <strong>{loading || isSongError ? "--:--" : formatTime(seconds)}</strong>
                      <small>/ {formatTime(song.durationSec)}</small>
                    </div>

                    {loading ? (
                      <div className="loading-bar-wrap stage-load">
                        <div className="stage-progress indeterminate">
                          <i />
                        </div>
                        <button type="button" className="button ghost small" onClick={onCancelLoad}>
                          Cancelar carga
                        </button>
                      </div>
                    ) : (
                      <div className="stage-progress">
                        <i
                          style={{
                            width: `${
                              song.durationSec > 0
                                ? Math.min(100, (seconds / song.durationSec) * 100)
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    )}

                    <p className="next-song">
                      {nextSong ? (
                        <>
                          SIGUIENTE{" "}
                          <strong>
                            {String(songIndexInSetlist + 2).padStart(2, "0")} — {nextSong.title}
                          </strong>{" "}
                          <span>Disparo manual</span>
                        </>
                      ) : (
                        <>
                          ÚLTIMA CANCIÓN <span>Volverá a READY (00:00)</span>
                        </>
                      )}
                    </p>
                  </>
                )}
              </div>

              {isSongError && song && (
                <SongErrorPanel
                  songTitle={song.title}
                  reason={song.integrityError}
                  inStageMode={true}
                  canPrev={canPrev}
                  canNext={canNext}
                  onRetry={onRetryLoad}
                  onPrev={onPrev}
                  onNext={onNext}
                />
              )}

              {/* Medidores compactos de salida en Transporte */}
              {song && (
                <div className="stage-meters compact-stage-meters">
                  {hardware.profile.buses.map((busId) => {
                    const outNum = song.busRoutes[busId];
                    const m = meters[busId] || { peakDbfs: -60, grDb: 0 };
                    return (
                      <div className="stage-meter-card" key={busId}>
                        <PeakGrMeter
                          label={`${BUS_META[busId].short}${outNum ? ` · O${outNum}` : ""}`}
                          peakDbfs={m.peakDbfs}
                          grDb={m.grDb}
                          unassigned={!outNum}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Columna / bloque de controles primarios de transporte + MUTE CLICK */}
            <div className="stage-actions-col">
              <div className="stage-transport-grid">
                <button
                  type="button"
                  className={`stage-play ${playing ? "pause" : ""}`}
                  disabled={isIdle || loading || isSongError}
                  onClick={onPlayPause}
                >
                  {playing ? (
                    <Pause size={34} fill="currentColor" />
                  ) : (
                    <Play size={34} fill="currentColor" />
                  )}
                  <span>{playing ? "PAUSA" : "PLAY"}</span>
                </button>

                <button
                  type="button"
                  className="stage-stop"
                  disabled={isIdle || loading || isSongError || transportState === "READY"}
                  onClick={onStop}
                >
                  <CircleStop size={30} />
                  <span>STOP</span>
                </button>

                <button
                  type="button"
                  className="stage-skip-btn"
                  disabled={!canPrev}
                  onClick={onPrev}
                  title={playing ? "Bloqueado durante PLAYING (RF-18)" : "Canción anterior"}
                >
                  {playing ? <Lock size={16} /> : <ArrowLeft size={18} />} ANTERIOR
                </button>

                <button
                  type="button"
                  className="stage-skip-btn"
                  disabled={!canNext}
                  onClick={onNext}
                  title={playing ? "Bloqueado durante PLAYING (RF-18)" : "Siguiente canción"}
                >
                  SIGUIENTE {playing ? <Lock size={16} /> : <ArrowRight size={18} />}
                </button>
              </div>

              {song && (
                <button
                  type="button"
                  className={`click-control stage-click-bar ${song.isClickMuted ? "muted" : ""}`}
                  onClick={() => onToggleClickMute(song.id)}
                >
                  <span>
                    <VolumeX size={26} />
                  </span>
                  <div>
                    <small>CLICK TRACK · SOLO-SAFE</small>
                    <strong>{song.isClickMuted ? "CLICK MUTEADO" : "MUTE CLICK"}</strong>
                  </div>
                </button>
              )}
            </div>
          </div>
        )}

        {/* PESTAÑA 2: SETLIST EN VIVO */}
        {activeTab === "setlist" && (
          <div className="stage-setlist-tab">
            <div className="stage-tab-head">
              <div>
                <span className="eyebrow">
                  {activeSetlist?.isTemporary ? "SETLIST TEMPORAL (VOLÁTIL)" : "SETLIST ACTIVO"}
                </span>
                <h2>{activeSetlist ? activeSetlist.name : "Sin setlist activo"}</h2>
              </div>
              {playing ? (
                <span className="badge amber">
                  <Lock size={12} /> Bloqueado en PLAYING (RF-18)
                </span>
              ) : (
                <span className="badge cyan">Toca una canción para cargar · Sin edición</span>
              )}
            </div>

            {setlistSongs.length === 0 ? (
              <div className="empty-state">
                <ListMusic size={34} />
                <h3>No hay canciones en este setlist</h3>
                <p>Sal de Modo Escenario para agregar canciones en Setlists.</p>
              </div>
            ) : (
              <div className="stage-setlist-list">
                {setlistSongs.map((item, idx) => {
                  const isCurrent = song?.id === item.id;
                  const isNext = songIndexInSetlist >= 0 && idx === songIndexInSetlist + 1;
                  return (
                    <button
                      type="button"
                      key={`${item.id}-${idx}`}
                      className={`stage-setlist-row ${isCurrent ? "current" : ""} ${
                        playing && !isCurrent ? "locked-row" : ""
                      }`}
                      disabled={playing && !isCurrent}
                      onClick={() =>
                        isCurrent ? setActiveTab("transport") : handleTapSetlistSong(item.id)
                      }
                    >
                      <span className="stage-setlist-num">{String(idx + 1).padStart(2, "0")}</span>
                      <div className="stage-setlist-info">
                        <strong>{item.title}</strong>
                        <span>
                          {item.stems.length} stems · {formatRate(item.sampleRate)} ·{" "}
                          {formatTime(item.durationSec)}
                        </span>
                      </div>
                      <div className="stage-setlist-right">
                        {isCurrent && (
                          <span className={`badge ${playing ? "green" : "cyan"}`}>
                            {playing ? "PLAYING" : "ACTUAL"}
                          </span>
                        )}
                        {!isCurrent && isNext && <span className="badge amber">SIGUIENTE</span>}
                        {!isCurrent && playing && <Lock size={15} className="muted-icon" />}
                        {!isCurrent && !playing && <span className="load-cta">Cargar</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* PESTAÑA 3: MEZCLA MONITOR (SIN MUTE SOURCE, CON MUTE CLICK Y ENTRADA FÍSICA) */}
        {activeTab === "mix" && (
          <div className="stage-mix-tab">
            {!song ? (
              <div className="empty-state">
                <Headphones size={36} />
                <h3>Sin canción cargada</h3>
                <p>Selecciona una canción desde la pestaña Setlist para mezclar tu Monitor.</p>
              </div>
            ) : (
              <>
                <div className="stage-mix-top">
                  <div className="stage-mix-top-info">
                    <div>
                      <span className="eyebrow">SOLO MONITOR · FOH PROTEGIDO</span>
                      <h2>Mezcla de Monitoreo</h2>
                    </div>
                    <span className={`persist-pill ${mixSaveState}`}>
                      {mixSaveState === "saving" ? (
                        <>
                          <Loader2 size={13} className="spin" /> Guardando...
                        </>
                      ) : mixSaveState === "error" ? (
                        <>
                          <AlertTriangle size={13} /> Sin guardar
                        </>
                      ) : (
                        <>
                          <Check size={13} /> Auto-guardado
                        </>
                      )}
                    </span>
                  </div>

                  <div className="stage-mix-bar">
                    <button
                      type="button"
                      className={`click-control compact-click ${song.isClickMuted ? "muted" : ""}`}
                      onClick={() => onToggleClickMute(song.id)}
                    >
                      <span>
                        <VolumeX size={22} />
                      </span>
                      <div>
                        <small>CLICK · SOLO-SAFE</small>
                        <strong>{song.isClickMuted ? "CLICK MUTEADO" : "MUTE CLICK"}</strong>
                      </div>
                    </button>

                    <div className="stage-mix-meter">
                      <PeakGrMeter
                        label={`MON ${song.busRoutes.MONITOR ? `OUT ${song.busRoutes.MONITOR}` : ""}`}
                        peakDbfs={monMeter.peakDbfs}
                        grDb={monMeter.grDb}
                        unassigned={!song.busRoutes.MONITOR}
                      />
                    </div>
                  </div>
                </div>

                {/* Filas horizontales cómodas (mismo lenguaje que UI-05, solo Monitor) */}
                <div className="channel-rows-grid">
                  {song.stems.map((stem) => {
                    const isClick = stem.isClick;
                    const monMuted = !isClick && stem.sends.MONITOR.isMuted;
                    const levelPct = computeMonitorStemLevel(stem);

                    return (
                      <article
                        key={stem.id}
                        className={`channel-row-card ${monMuted || (isClick && song.isClickMuted) ? "muted" : ""} ${
                          isClick ? "click-strip" : ""
                        }`}
                      >
                        <div className="channel-row-head">
                          <div className="channel-top" style={{ "--channel": stem.color }}>
                            <span>{stem.short}</span>
                            <div>
                              <strong>{stem.name}</strong>
                              <small>{isClick ? "CLICK · SOLO-SAFE" : "ENVÍO A MONITOR"}</small>
                            </div>
                          </div>

                          <div className="channel-row-actions">
                            {isClick ? (
                              <span className="solo-safe-chip">SOLO-SAFE</span>
                            ) : (
                              <button
                                type="button"
                                className={`mute-button wide ${monMuted ? "active" : ""}`}
                                title="Mute Monitor Send (solo Monitor)"
                                onClick={() => onToggleMonitorSendMute(song.id, stem.id)}
                              >
                                <VolumeX size={14} /> MM
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="channel-row-fader">
                          <FaderControl
                            orientation="horizontal"
                            label="→ MON"
                            ariaLabel={`Envío Monitor ${stem.name}`}
                            value={stem.sends.MONITOR.gainDb}
                            color={stem.color}
                            onChange={(val) => onSetMonitorSendGain(song.id, stem.id, val)}
                          />
                        </div>

                        <div className="meter-inline">
                          <i style={{ width: `${levelPct}%` }} />
                          <b className="ceiling-mark" />
                        </div>
                      </article>
                    );
                  })}

                  {/* Entrada Física Mono dentro de Mezcla Monitor en UI-06 */}
                  <article
                    className={`channel-row-card input-strip ${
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
                              : "SIN ENTRADA"}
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
                          title="Mute Input (solo Monitor)"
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
                        ariaLabel="Ganancia entrada física en Monitor"
                        value={song.inputGainDb}
                        color="#005c69"
                        locked={!song.selectedPhysicalInput || !hardware.micPermission}
                        lockedLabel={!hardware.micPermission ? "MIC OFF" : "SIN IN"}
                        onChange={(val) => onSetInputGain(song.id, val)}
                      />
                    </div>

                    <div className="meter-inline">
                      <i style={{ width: `${computeInputMeterLevel()}%` }} />
                      <b className="ceiling-mark" />
                    </div>
                  </article>
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* Barra fija inferior de 3 pestañas de Modo Escenario */}
      <nav className="stage-bottom-tabs" role="tablist" aria-label="Pestañas de Modo Escenario">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "transport"}
          className={activeTab === "transport" ? "active" : ""}
          onClick={() => setActiveTab("transport")}
        >
          <Play size={19} />
          <span>Transporte</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "setlist"}
          className={activeTab === "setlist" ? "active" : ""}
          onClick={() => setActiveTab("setlist")}
        >
          <ListMusic size={19} />
          <span>
            Setlist{setlistCount > 0 ? ` (${setlistCount})` : ""}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "mix"}
          className={activeTab === "mix" ? "active" : ""}
          onClick={() => setActiveTab("mix")}
        >
          <SlidersHorizontal size={19} />
          <span>Mezcla Monitor</span>
          {song?.isClickMuted && <i className="tab-click-muted-dot" title="Click muteado" />}
        </button>
      </nav>

      {/* Overlay de Bloqueo Táctil Rápido (deslizador completo) */}
      {touchLock && (
        <div className="touch-overlay" role="dialog" aria-modal="true" aria-label="Pantalla bloqueada">
          <div className="touch-summary">
            <span className="badge amber">BLOQUEO TÁCTIL ACTIVO</span>
            <h2>{song ? song.title : "Modo Escenario"}</h2>
            <div className="touch-clock">
              <span>{transportState}</span>
              <strong>{formatTime(seconds)}</strong>
              {song && <small>/ {formatTime(song.durationSec)}</small>}
            </div>
          </div>

          <Lock size={38} />
          <p>
            Controles protegidos contra toques accidentales. Las alertas críticas romperán este velo
            automáticamente.
          </p>
          <SlideToUnlock onUnlock={onToggleTouchLock} />
        </div>
      )}
    </main>
  );
}
