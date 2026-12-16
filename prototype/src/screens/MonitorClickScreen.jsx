import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Headphones,
  Loader2,
  Lock,
  Mic2,
  MicOff,
  ShieldAlert,
  VolumeX,
  X,
} from "lucide-react";
import { BUS_META } from "../data/initialState";
import { FaderControl, PeakGrMeter } from "../components/Common";

export function MonitorClickScreen({
  song,
  hardware,
  meters,
  inputMonitorStatus,
  mixSaveState,
  onBack,
  onSelectPhysicalInput,
  onSetInputGain,
  onToggleInputMute,
  onSetMonitorSendGain,
  onToggleMonitorSendMute,
  onToggleClickMute,
  onGrantMicPermission,
  onEnableClickToFoh,
  onDisableClickToFoh,
}) {
  const fohBuses = hardware.profile.buses.filter((b) => b !== "MONITOR");
  const defaultTarget =
    song.clickExternalBusId ||
    fohBuses.find((b) => song.busRoutes[b] !== null) ||
    fohBuses[0];

  const [selectedFohBus, setSelectedFohBus] = useState(defaultTarget);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [clickTxBusy, setClickTxBusy] = useState(false);

  const inputOptions = Array.from({ length: hardware.profile.inputs }, (_, i) => i + 1);
  const monMeter = meters.MONITOR || { peakDbfs: -60, grDb: 0 };
  const targetOutNum = song.busRoutes[selectedFohBus];

  function handleToggleClickFoh() {
    if (clickTxBusy) return;
    if (song.allowClickToExternalOutput) {
      // Desactivación segura (commitClickFohDisable -> API-05.save)
      setClickTxBusy(true);
      setTimeout(() => {
        onDisableClickToFoh(song.id);
        setClickTxBusy(false);
      }, 280);
    } else {
      if (!targetOutNum) return;
      setConfirmOpen(true);
    }
  }

  function handleConfirmEnableClickFoh() {
    setConfirmOpen(false);
    setClickTxBusy(true);
    setTimeout(() => {
      onEnableClickToFoh(song.id, selectedFohBus);
      setClickTxBusy(false);
    }, 340);
  }

  return (
    <section className="page">
      <div className="subscreen-head">
        <button type="button" className="button ghost" onClick={onBack}>
          <ArrowLeft size={17} /> Volver
        </button>
        <div className="subscreen-title">
          <div className="badge-row">
            <span className="eyebrow">UI-08 · MONITOR Y CONTROL DE CLICK</span>
            <span className={`persist-pill ${mixSaveState}`}>
              {mixSaveState === "saving" ? (
                <>
                  <Loader2 size={13} className="spin" /> Guardando mezcla...
                </>
              ) : (
                <>
                  <Check size={13} /> Guardado automático
                </>
              )}
            </span>
          </div>
          <h1>Monitor y Click — {song.title}</h1>
        </div>
      </div>

      {/* Sección 1: Entrada física mono (RF-29, RF-30) */}
      <article className="panel section-panel">
        <div className="panel-title">
          <div>
            <Mic2 size={19} />
            <span>SECCIÓN 1 · CANAL DE ENTRADA LÓGICA (1 ENTRADA FÍSICA MONO)</span>
          </div>
          <div className="badge-row">
            {inputMonitorStatus && (
              <span className={`input-signal-pill ${inputMonitorStatus.tone}`}>
                <i /> {inputMonitorStatus.label}
              </span>
            )}
            <span className="badge cyan">EXCLUSIVA A MONITOR</span>
          </div>
        </div>

        {!hardware.micPermission && (
          <div className="recovery-banner compact-banner" role="alert">
            <MicOff size={18} />
            <div>
              <strong>Captura deshabilitada por permiso de micrófono — FOH continúa activo (ERR-04)</strong>
              <p>Concede <code>RECORD_AUDIO</code> para activar el retorno analógico de consola en Monitor.</p>
            </div>
            <button type="button" className="button primary small" onClick={onGrantMicPermission}>
              Conceder permiso
            </button>
          </div>
        )}

        <div className="input-config-grid">
          <label className="field-inline">
            <span>Entrada física seleccionada ({hardware.profile.shortName})</span>
            <select
              value={song.selectedPhysicalInput ?? ""}
              onChange={(e) =>
                onSelectPhysicalInput(song.id, e.target.value === "" ? null : Number(e.target.value))
              }
            >
              <option value="">Ninguna (entrada desactivada)</option>
              {inputOptions.map((num) => (
                <option key={num} value={num}>
                  Input {num} (Mono)
                </option>
              ))}
            </select>
          </label>

          <div className="input-fader-row">
            <FaderControl
              orientation="horizontal"
              label="GANANCIA INPUT"
              value={song.inputGainDb}
              color="#005c69"
              locked={!song.selectedPhysicalInput || !hardware.micPermission}
              lockedLabel={!hardware.micPermission ? "SIN PERMISO" : "NINGUNA"}
              onChange={(val) => onSetInputGain(song.id, val)}
            />
            <button
              type="button"
              className={`mute-button wide large-mute ${song.inputMuted ? "active" : ""}`}
              disabled={!song.selectedPhysicalInput || !hardware.micPermission}
              onClick={() => onToggleInputMute(song.id)}
            >
              <VolumeX size={17} /> {song.inputMuted ? "INPUT MUTEADO" : "MUTE INPUT"}
            </button>
          </div>
        </div>

        <p className="muted-small note-row">
          <Lock size={13} /> La entrada física se suma exclusivamente al Bus Monitor (nunca a FOH).
        </p>
      </article>

      {/* Sección 2: Mezcla de Monitoreo */}
      <article className="panel section-panel">
        <div className="panel-title">
          <div>
            <Headphones size={19} />
            <span>SECCIÓN 2 · MEZCLA DE MONITOREO (SIN FADER MASTER)</span>
          </div>
          <div className="monitor-meter-head">
            <PeakGrMeter
              label={`MON ${song.busRoutes.MONITOR ? `OUT ${song.busRoutes.MONITOR}` : ""}`}
              peakDbfs={monMeter.peakDbfs}
              grDb={monMeter.grDb}
              unassigned={!song.busRoutes.MONITOR}
            />
            <small className="muted-small">
              {inputMonitorStatus?.active
                ? `Medidor activo (incluye retorno IN ${song.selectedPhysicalInput})`
                : "Salidas en silencio fuera de PLAYING (RF-14)"}
            </small>
          </div>
        </div>

        <div className="monitor-rows">
          {song.stems.map((stem) => {
            const isClick = stem.isClick;
            const monMuted = !isClick && stem.sends.MONITOR.isMuted;
            return (
              <div className={`monitor-row ${monMuted ? "muted" : ""}`} key={stem.id}>
                <div className="monitor-row-name">
                  <i style={{ background: stem.color }} />
                  <div>
                    <strong>{stem.name}</strong>
                    <small>
                      Mute Source (lectura):{" "}
                      <b className={stem.isSourceMuted ? "txt-red" : ""}>
                        {stem.isSourceMuted ? "MS ACTIVO" : "ON"}
                      </b>
                    </small>
                  </div>
                </div>

                <FaderControl
                  orientation="horizontal"
                  ariaLabel={`Envío Monitor ${stem.name}`}
                  value={stem.sends.MONITOR.gainDb}
                  color={stem.color}
                  onChange={(val) => onSetMonitorSendGain(song.id, stem.id, val)}
                />

                {isClick ? (
                  <span className="badge amber">SOLO-SAFE</span>
                ) : (
                  <button
                    type="button"
                    className={`mute-button wide ${monMuted ? "active" : ""}`}
                    title="SetMonitorSendMute — afecta solo Monitor"
                    onClick={() => onToggleMonitorSendMute(song.id, stem.id)}
                  >
                    <VolumeX size={14} /> {monMuted ? "MON MUTED" : "MUTE MON"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </article>

      {/* Sección 3: Control de Click y Excepción Protegida FOH (RF-26, RF-27) */}
      <article className="panel section-panel">
        <div className="panel-title">
          <div>
            <ShieldAlert size={19} />
            <span>SECCIÓN 3 · CONTROL DE CLICK TRACK Y SEGURIDAD FOH</span>
          </div>
          <span className="badge amber">SOLO-SAFE EN MONITOR: ACTIVO</span>
        </div>

        <div className="click-section-grid">
          <button
            type="button"
            className={`click-control ${song.isClickMuted ? "muted" : ""}`}
            onClick={() => onToggleClickMute(song.id)}
          >
            <span>
              <VolumeX size={30} />
            </span>
            <div>
              <small>MUTE INDEPENDIENTE · isClickMuted</small>
              <strong>{song.isClickMuted ? "CLICK MUTEADO" : "MUTE CLICK"}</strong>
              <p>No altera Mute Source ni Mute Monitor Send; persiste por canción.</p>
            </div>
          </button>

          <div className={`foh-guard-box ${song.allowClickToExternalOutput ? "active-danger" : ""}`}>
            <div className="foh-guard-head">
              <div>
                <span className={`badge ${song.allowClickToExternalOutput ? "red" : "green"}`}>
                  {song.allowClickToExternalOutput
                    ? `AUTORIZADO → ${BUS_META[song.clickExternalBusId]?.label} · OUT ${song.busRoutes[song.clickExternalBusId]}`
                    : "BLOQUEADO A FOH (POR DEFECTO)"}
                </span>
                <h3>Permitir envío de Click a salida externa (FOH)</h3>
                <p>
                  Opción protegida por canción (<code>allowClickToExternalOutput</code>). Requiere
                  seleccionar un único bus FOH con salida física asignada.
                </p>
              </div>
            </div>

            <div className="foh-guard-controls">
              <label className="field-inline">
                <span>Bus FOH de destino único</span>
                <select
                  value={selectedFohBus}
                  disabled={song.allowClickToExternalOutput || clickTxBusy}
                  onChange={(e) => setSelectedFohBus(e.target.value)}
                >
                  {fohBuses.map((b) => {
                    const outNum = song.busRoutes[b];
                    return (
                      <option key={b} value={b} disabled={!outNum}>
                        {BUS_META[b].label} {outNum ? `· Out ${outNum}` : "· Sin asignar (asignar en UI-07)"}
                      </option>
                    );
                  })}
                </select>
              </label>

              <button
                type="button"
                className={`button ${song.allowClickToExternalOutput ? "danger-btn" : "ghost"}`}
                disabled={clickTxBusy || (!song.allowClickToExternalOutput && !targetOutNum)}
                onClick={handleToggleClickFoh}
              >
                {clickTxBusy ? (
                  <>
                    <Loader2 size={16} className="spin" /> Validando y publicando...
                  </>
                ) : song.allowClickToExternalOutput ? (
                  "Desactivar Click a FOH (OFF)"
                ) : (
                  "Habilitar Click en FOH..."
                )}
              </button>
            </div>

            {!targetOutNum && !song.allowClickToExternalOutput && (
              <p className="error-text">
                El bus FOH seleccionado está Sin asignar (UNASSIGNED). Asigna primero su salida física en
                UI-07.
              </p>
            )}
          </div>
        </div>
      </article>

      {/* Diálogo modal obligatorio de protección Click -> FOH */}
      {confirmOpen && (
        <div className="modal-backdrop" onMouseDown={() => setConfirmOpen(false)}>
          <div className="modal compact-modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">CONFIRMACIÓN OBLIGATORIA · RF-26</p>
                <h2>¿Habilitar Click hacia salida FOH?</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setConfirmOpen(false)}>
                <X />
              </button>
            </div>

            <div className="warn-box danger-warn">
              <AlertTriangle size={20} />
              <div>
                <strong>
                  Destino: {BUS_META[selectedFohBus].label}, salida física Out {targetOutNum}
                </strong>
                <p>
                  Advertencia: habilitar esta opción permitirá enviar el <strong>Click Track</strong> hacia{" "}
                  <strong>
                    {BUS_META[selectedFohBus].label} (salida física Out {targetOutNum})
                  </strong>
                  . Los demás buses FOH permanecerán bloqueados. ¿Confirmas habilitar el envío de Click a
                  esa salida para &ldquo;{song.title}&rdquo;?
                </p>
              </div>
            </div>

            <div className="modal-actions">
              <span>Transacción atómica: validate → commitClickFohEnable → save</span>
              <div>
                <button type="button" className="button primary" onClick={() => setConfirmOpen(false)}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="button danger-btn"
                  onClick={handleConfirmEnableClickFoh}
                >
                  Habilitar Click en {BUS_META[selectedFohBus].label} · Out {targetOutNum}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
