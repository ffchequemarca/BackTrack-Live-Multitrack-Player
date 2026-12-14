import React, { useState } from "react";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Download,
  FileWarning,
  ShieldAlert,
  Trash2,
  Usb,
  X,
} from "lucide-react";
import { formatRate, isCertifiedConfiguration } from "../data/initialState";

export function DiagnosticsScreen({
  transportState,
  hardware,
  xrunCount,
  startupRecovery,
  logs,
  onBack,
  onExportLogs,
  onPurgeQuarantineItem,
  onExportQuarantineItem,
  onSimulateUsbDisconnect,
  onSimulateFatalAudio,
  onSimulateSongError,
  onSimulateXrun,
  onSimulateFocusLoss,
  onSimulateQuarantine,
}) {
  const [purgeTarget, setPurgeTarget] = useState(null);
  const certified = isCertifiedConfiguration(hardware.profileId, hardware.bufferFrames);

  return (
    <section className="page">
      <div className="subscreen-head">
        <button type="button" className="button ghost" onClick={onBack}>
          <ArrowLeft size={17} /> Volver
        </button>
        <div className="subscreen-title">
          <div className="badge-row">
            <span className="eyebrow">UI-10 · DIAGNÓSTICO Y TELEMETRÍA LOCAL (100% OFFLINE)</span>
          </div>
          <h1>Diagnóstico y Logs</h1>
        </div>
        <button type="button" className="button primary" onClick={onExportLogs}>
          <Download size={17} /> Exportar logs locales
        </button>
      </div>

      {/* Resumen de sesión y Unidad de Certificación */}
      <div className="diag-summary-grid">
        <article className="panel">
          <span className="diag-label">ESTADO TRANSPORTE</span>
          <strong className="diag-val">{transportState}</strong>
          <small>Máquina normativa API-01</small>
        </article>
        <article className="panel">
          <span className="diag-label">XRUN TOTALES (SESIÓN)</span>
          <strong className={`diag-val ${xrunCount > 0 ? "txt-amber" : "txt-green"}`}>
            {xrunCount}
          </strong>
          <small>Criterio AC-08: 0 xruns (incluidos recuperados)</small>
        </article>
        <article className="panel">
          <span className="diag-label">ESTADO DE CAPTURA</span>
          <strong className={`diag-val ${hardware.micPermission ? "txt-green" : "txt-amber"}`}>
            {hardware.micPermission ? "Activa (Full-Duplex)" : "Degradada (ERR-04)"}
          </strong>
          <small>{hardware.micPermission ? "SPSC 4×burst · drift 0" : "Sin permiso RECORD_AUDIO"}</small>
        </article>
        <article className="panel">
          <span className="diag-label">UNIDAD DE CERTIFICACIÓN</span>
          <strong className="diag-val small-val">
            Redmi 10 · API 35 · {hardware.profile.shortName} · {formatRate(hardware.sampleRate)} ·{" "}
            {hardware.bufferFrames} fr
          </strong>
          <span className={`badge ${certified ? "green" : "amber"}`}>
            isCertifiedUnit = {String(certified)}
          </span>
        </article>
      </div>

      {/* Simulador de fallos y recuperación para validar UI-11, UI-12, UI-13 y ERR-* */}
      <article className="panel section-panel">
        <div className="panel-title">
          <div>
            <ShieldAlert size={19} />
            <span>SIMULADOR DE EVENTOS Y FALLOS (PARA VALIDAR UI-11 / UI-12 / UI-13 / ERR-*)</span>
          </div>
          <span className="badge cyan">SOLO PROTOTIPO</span>
        </div>
        <div className="sim-grid">
          <button type="button" className="button ghost" onClick={onSimulateUsbDisconnect}>
            <Usb size={16} /> Desconexión USB (UI-11 · ERR-01)
          </button>
          <button type="button" className="button ghost" onClick={onSimulateFatalAudio}>
            <AlertOctagon size={16} /> Error fatal audio (UI-12 · ERR-11)
          </button>
          <button type="button" className="button ghost" onClick={onSimulateSongError}>
            <FileWarning size={16} /> Error de canción (UI-13 · ERR-06)
          </button>
          <button type="button" className="button ghost" onClick={onSimulateXrun}>
            <Activity size={16} /> Simular XRUN (+1 · ERR-08)
          </button>
          <button type="button" className="button ghost" onClick={onSimulateFocusLoss}>
            <AlertTriangle size={16} /> Pérdida Audio Focus (ERR-09)
          </button>
          <button type="button" className="button ghost" onClick={onSimulateQuarantine}>
            <FileWarning size={16} /> Simular cuarentena (StartupRecovery)
          </button>
        </div>
      </article>

      {/* Persistencia y Cuarentena durable (StartupRecoveryView) */}
      <article className="panel section-panel">
        <div className="panel-title">
          <div>
            <FileWarning size={19} />
            <span>ESTADO DE PERSISTENCIA Y CUARENTENA (StartupRecoveryView)</span>
          </div>
          <span>{startupRecovery.quarantinedItems.length} entrada(s) abierta(s)</span>
        </div>

        {startupRecovery.quarantinedItems.length === 0 ? (
          <p className="muted-small spaced-p">
            Sin entradas abiertas en <code>quarantine_entries</code>. <code>ObserveStartupRecovery</code>{" "}
            reportó integridad consistente (<code>WAL + synchronous=FULL</code>).
          </p>
        ) : (
          <div className="quarantine-list">
            {startupRecovery.quarantinedItems.map((item) => (
              <div className="quarantine-row" key={item.quarantineId}>
                <div>
                  <div className="badge-row">
                    <strong>{item.quarantineId}</strong>
                    <span className="badge amber">{item.originOp}</span>
                    <span className="badge red">{item.reasonCode}</span>
                    {item.artifactsMissing && (
                      <span className="badge red">Artefactos ausentes en disco</span>
                    )}
                  </div>
                  <p className="muted-small">
                    Fecha: {item.createdAt} · Estado: <code>OPEN</code> (sin purga automática)
                  </p>
                </div>
                <div className="quarantine-actions">
                  <button
                    type="button"
                    className="button ghost small"
                    disabled={item.artifactsMissing}
                    onClick={() => onExportQuarantineItem(item)}
                  >
                    <Download size={14} /> Exportar diagnóstico
                  </button>
                  <button
                    type="button"
                    className="button ghost small danger-outline"
                    onClick={() => setPurgeTarget(item)}
                  >
                    <Trash2 size={14} /> Eliminar elemento de cuarentena
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </article>

      {/* Registro cronológico inverso de eventos (API-11) */}
      <article className="panel section-panel">
        <div className="panel-title">
          <div>
            <Activity size={19} />
            <span>REGISTRO DE EVENTOS RECIENTES (API-11 · SPSC RT-SAFE)</span>
          </div>
          <span>{logs.length} eventos</span>
        </div>

        <div className="log-list">
          {logs.map((entry) => (
            <div className={`log-row level-${entry.level}`} key={entry.id}>
              <span className="log-seq">#{String(entry.seq).padStart(3, "0")}</span>
              <span className="log-time">{entry.monoMs}</span>
              <span className={`badge ${entry.level === "error" ? "red" : entry.level === "warn" ? "amber" : "cyan"}`}>
                {entry.code}
              </span>
              <span className="log-msg">{entry.message}</span>
            </div>
          ))}
        </div>
      </article>

      {/* Modal de confirmación de purga recuperable en 3 pasos */}
      {purgeTarget && (
        <div className="modal-backdrop" onMouseDown={() => setPurgeTarget(null)}>
          <div className="modal compact-modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">PURGA RECUPERABLE · OPEN → PURGING → PURGED</p>
                <h2>Eliminar elemento de cuarentena</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setPurgeTarget(null)}>
                <X />
              </button>
            </div>
            <p className="muted-small">
              Se eliminará permanentemente <strong>{purgeTarget.quarantineId}</strong> (
              <code>{purgeTarget.reasonCode}</code>) del directorio privado de cuarentena y el journal
              padre pasará a <code>QUARANTINE_RESOLVED</code> al cerrarse la última hermana.
            </p>
            <div className="modal-actions">
              <span>Sin borrado automático silencioso</span>
              <div>
                <button type="button" className="button ghost" onClick={() => setPurgeTarget(null)}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="button danger-btn"
                  onClick={() => {
                    onPurgeQuarantineItem(purgeTarget.quarantineId);
                    setPurgeTarget(null);
                  }}
                >
                  Confirmar eliminación
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
