import React from "react";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Library,
  RefreshCw,
  ShieldAlert,
  Usb,
  VolumeX,
} from "lucide-react";

export function UsbSafeStoppedOverlay({
  hardware,
  onSimulateReconnectCompatible,
  onSimulateReconnectIncompatible,
  onConfirmRestore,
  onReturnToIdle,
  onOpenDiagnostics,
}) {
  const { reconnectStatus, profile } = hardware;
  // reconnectStatus: "disconnected" | "compatible" | "incompatible"

  return (
    <div className="safe-overlay" role="alertdialog" aria-modal="true" aria-labelledby="ui11-title">
      <div className="safe-card danger">
        <div className="safe-icon danger">
          <AlertOctagon size={38} />
        </div>
        <span className="badge red">UI-11 · SAFE_STOPPED_USB_ERROR · ≤ 50 ms</span>
        <h2 id="ui11-title">Audio detenido en estado seguro (USB)</h2>
        <p className="safe-confirm">
          <VolumeX size={16} /> Salidas en silencio absoluto. <strong>No se usará el altavoz interno.</strong>
        </p>

        <div className="safe-box">
          <strong>Funciones suspendidas:</strong>
          <ul>
            <li>Reproducción multitrack y captura de monitoreo detenidas.</li>
            <li>Mezcla en vivo y controles de transporte bloqueados hasta confirmación manual.</li>
          </ul>
        </div>

        <div className={`safe-status-box ${reconnectStatus}`}>
          <Usb size={18} />
          <div>
            {reconnectStatus === "disconnected" && (
              <>
                <strong>Esperando reconexión USB...</strong>
                <span>Conecta la interfaz de audio mediante hub USB-C con alimentación.</span>
              </>
            )}
            {reconnectStatus === "compatible" && (
              <>
                <strong>Interfaz {profile.model} detectada y autorizada.</strong>
                <span>Solo y posición (00:00) se reiniciarán. No habrá auto-reproducción.</span>
              </>
            )}
            {reconnectStatus === "incompatible" && (
              <>
                <strong>Interfaz incompatible (ERR-02 / API-ERR-USB-INCOMPATIBLE)</strong>
                <span>La interfaz reconectada no expone los canales o tasa requeridos por la sesión.</span>
              </>
            )}
          </div>
        </div>

        {reconnectStatus === "disconnected" && (
          <div className="sim-strip">
            <span>Simular reconexión (prototipo):</span>
            <button type="button" className="button subtle small" onClick={onSimulateReconnectCompatible}>
              Reconectar {profile.shortName} válida
            </button>
            <button type="button" className="button ghost small" onClick={onSimulateReconnectIncompatible}>
              Reconectar incompatible (ERR-02)
            </button>
          </div>
        )}

        <div className="safe-actions">
          {reconnectStatus === "compatible" && (
            <button type="button" className="button primary" onClick={onConfirmRestore}>
              <RefreshCw size={18} /> Confirmar y restaurar sesión
            </button>
          )}
          {reconnectStatus === "incompatible" && (
            <button type="button" className="button primary" onClick={onReturnToIdle}>
              Volver a IDLE y revisar USB
            </button>
          )}
          {reconnectStatus === "disconnected" && (
            <button type="button" className="button ghost" onClick={onReturnToIdle}>
              Volver a IDLE sin interfaz
            </button>
          )}
          <button type="button" className="button ghost" onClick={onOpenDiagnostics}>
            <Activity size={17} /> Ver diagnóstico (UI-10)
          </button>
        </div>
      </div>
    </div>
  );
}

export function FatalAudioOverlay({ errorCode, onConfirmRecovery, onOpenDiagnostics }) {
  return (
    <div className="safe-overlay" role="alertdialog" aria-modal="true" aria-labelledby="ui12-title">
      <div className="safe-card danger">
        <div className="safe-icon danger">
          <ShieldAlert size={38} />
        </div>
        <span className="badge red">UI-12 · SAFE_STOPPED_AUDIO_ERROR · ERR-11</span>
        <h2 id="ui12-title">Error interno del motor de audio</h2>
        <p className="safe-confirm">
          <VolumeX size={16} /> Salidas en silencio seguro.{" "}
          <strong>No necesitas desconectar el cable USB.</strong>
        </p>

        <div className="safe-box">
          <strong>Diagnóstico del fallo:</strong>
          <p className="mono-code">{errorCode || "API-ERR-AUDIO-FATAL · Stream RT invalidado (generationId++)"}</p>
          <p className="muted-small">
            Al reinicializar el motor, la canción se precargará en 00:00 (READY) sin auto-reproducción y
            se limpiará cualquier Solo activo.
          </p>
        </div>

        <div className="safe-actions">
          <button type="button" className="button primary" onClick={onConfirmRecovery}>
            <RefreshCw size={18} /> Reinicializar motor y recargar
          </button>
          <button type="button" className="button ghost" onClick={onOpenDiagnostics}>
            <Activity size={17} /> Exportar diagnóstico (UI-10)
          </button>
        </div>
      </div>
    </div>
  );
}

export function SongErrorPanel({
  songTitle,
  reason,
  inStageMode = false,
  canPrev,
  canNext,
  onRetry,
  onPrev,
  onNext,
  onGoLibrary,
}) {
  return (
    <div className="song-error-panel" role="alert">
      <div className="song-error-head">
        <AlertTriangle size={22} />
        <div>
          <span className="badge red">UI-13 · SONG_ERROR</span>
          <h3>No se pudo cargar &ldquo;{songTitle || "Canción"}&rdquo;</h3>
        </div>
      </div>
      <p className="song-error-reason">
        <strong>Causa:</strong>{" "}
        {reason || "ERR-06: Archivo WAV faltante o cabecera corrupta en almacenamiento privado."}
      </p>
      <p className="muted-small">
        El resto del setlist permanece disponible. Puedes reintentar o avanzar a otra canción.
      </p>
      <div className="song-error-actions">
        <button type="button" className="button primary small" onClick={onRetry}>
          <RefreshCw size={15} /> Reintentar carga
        </button>
        <button type="button" className="button ghost small" disabled={!canPrev} onClick={onPrev}>
          <ArrowLeft size={15} /> Anterior
        </button>
        <button type="button" className="button ghost small" disabled={!canNext} onClick={onNext}>
          Siguiente <ArrowRight size={15} />
        </button>
        {!inStageMode && onGoLibrary && (
          <button type="button" className="button subtle small" onClick={onGoLibrary}>
            <Library size={15} /> Ir a Biblioteca
          </button>
        )}
      </div>
    </div>
  );
}
