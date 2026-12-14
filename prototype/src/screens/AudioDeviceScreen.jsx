import React, { useState } from "react";
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  Check,
  Settings2,
  ShieldCheck,
  Usb,
  Volume2,
  X,
} from "lucide-react";
import {
  HARDWARE_PROFILES,
  estimateLatencyMs,
  formatRate,
  isCertifiedConfiguration,
} from "../data/initialState";

export function AudioDeviceScreen({
  hardware,
  onSwitchProfile,
  onToggleAuthorized,
  onSetSampleRate,
  onSetBufferFrames,
  onToggleMicPermission,
  onToggleNotifPermission,
  onToggleBatteryExcluded,
  onOpenDiagnostics,
  onTestOutputs,
}) {
  const [miuiGuideOpen, setMiuiGuideOpen] = useState(false);

  const certified = isCertifiedConfiguration(hardware.profileId, hardware.bufferFrames);
  const latencyMs = estimateLatencyMs(hardware.sampleRate, hardware.bufferFrames);
  const allCriticalOk =
    hardware.connected && hardware.authorized && hardware.batteryExcluded;

  // Checklist Pre-Show de 5 ítems según UI-09 (RF-37, API-12)
  const checks = [
    {
      id: "otg",
      label: "1. USB Host / OTG y alimentación estable",
      detail: hardware.connected
        ? "Hub USB-C con Power Delivery detectado y cargando"
        : "No se detecta interfaz USB OTG conectada",
      status: hardware.connected ? "OK" : "REQUERIDO",
      actionLabel: null,
    },
    {
      id: "usbAuth",
      label: "2. Autorización USB (UsbManager)",
      detail: hardware.authorized
        ? `${hardware.profile.brand} ${hardware.profile.model} autorizada (${hardware.profile.inputs} IN / ${hardware.profile.outputs} OUT)`
        : "Pendiente permiso API-10.requestAuthorization(device)",
      status: hardware.authorized ? "OK" : "REQUERIDO",
      actionLabel: hardware.authorized ? "Revocar (sim)" : "Autorizar interfaz USB",
      onAction: onToggleAuthorized,
    },
    {
      id: "mic",
      label: "3. Permiso RECORD_AUDIO (Entrada Física)",
      detail: hardware.micPermission
        ? "Captura full-duplex habilitada para Bus Monitor"
        : "Sin permiso (ERR-04): entrada silenciada, FOH continúa operativo",
      status: hardware.micPermission ? "OK" : "ATENCIÓN",
      actionLabel: hardware.micPermission ? "Simular sin permiso" : "Conceder permiso",
      onAction: onToggleMicPermission,
    },
    {
      id: "notif",
      label: "4. Permiso POST_NOTIFICATIONS (no bloqueante)",
      detail: hardware.notifPermission
        ? "Notificación persistente de Foreground Service visible"
        : "Opcional / no bloqueante: el servicio de audio sigue operando",
      status: hardware.notifPermission ? "OK" : "ATENCIÓN",
      actionLabel: hardware.notifPermission ? "Desactivar (sim)" : "Activar notificaciones",
      onAction: onToggleNotifPermission,
    },
    {
      id: "miui",
      label: "5. Batería MIUI / HyperOS («Sin restricciones»)",
      detail: hardware.batteryExcluded
        ? "BackTrack Live excluida del ahorro agresivo de batería"
        : "Riesgo de cierre con pantalla apagada (R-06). Configurar exclusión",
      status: hardware.batteryExcluded ? "OK" : "ATENCIÓN",
      actionLabel: "Abrir ajustes de batería",
      onAction: () => setMiuiGuideOpen(true),
    },
  ];

  const okCount = checks.filter((c) => c.status === "OK").length;

  return (
    <section className="page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">UI-09 · PREPARACIÓN PRE-SHOW · RF-35 / RF-37</p>
          <h1>Dispositivo USB y Audio</h1>
          <p>Verifica la interfaz, la unidad de certificación y el checklist antes de subir a tarima.</p>
        </div>
        <div className="heading-actions">
          <div className={`ready-badge ${allCriticalOk ? "" : "warn"}`}>
            {allCriticalOk ? <Check size={19} /> : <AlertTriangle size={19} />}
            {allCriticalOk ? "LISTO PARA TOCAR" : "REVISAR PRE-SHOW"}
          </div>
          <button type="button" className="button ghost" onClick={onOpenDiagnostics}>
            <Activity size={17} /> Diagnóstico y Logs (UI-10)
          </button>
        </div>
      </div>

      {/* Selector de perfil USB para probar UMC22 vs UMC404HD (OD-01) */}
      <div className="profile-switcher">
        <span>Perfil de interfaz USB (simulación de hardware):</span>
        <div className="filter-pills">
          {Object.values(HARDWARE_PROFILES).map((prof) => (
            <button
              key={prof.id}
              type="button"
              className={`filter-pill ${hardware.profileId === prof.id ? "active" : ""}`}
              onClick={() => onSwitchProfile(prof.id)}
            >
              {prof.shortName} ({prof.outputs} Out{prof.od01Conditioned ? " · OD-01 Cond." : ""})
            </button>
          ))}
        </div>
      </div>

      <div className="audio-grid">
        {/* Tarjeta Interfaz USB */}
        <article className="panel device-panel">
          <div className="panel-title">
            <div>
              <Usb size={19} />
              <span>INTERFAZ USB DETECTADA</span>
            </div>
            <span
              className={`badge ${
                !hardware.connected ? "red" : hardware.authorized ? "green" : "amber"
              }`}
            >
              {!hardware.connected
                ? "DESCONECTADA"
                : hardware.authorized
                ? "CONECTADA Y AUTORIZADA"
                : "PENDIENTE DE PERMISO"}
            </span>
          </div>

          <div className="device-visual">
            <div className="device-box">
              <div className="device-knobs">
                <i />
                <i />
                <i />
                <i />
              </div>
              <strong>{hardware.profile.shortName}</strong>
              <span>U-PHORIA</span>
            </div>
            <div>
              <p>{hardware.profile.brand}</p>
              <h2>{hardware.profile.model}</h2>
              <span>USB Audio Class · Full-duplex · Sin fallback al altavoz interno</span>
              {hardware.profile.od01Conditioned && (
                <div className="od-inline-badge">
                  <span className="badge amber">
                    4 salidas: arquitectura condicionada (OD-01 abierto)
                  </span>
                </div>
              )}
            </div>
          </div>

          {!hardware.authorized && hardware.connected && (
            <div className="inline-alert amber">
              <AlertTriangle size={16} /> Falta permiso <code>UsbManager</code>.
              <button type="button" className="button primary small" onClick={onToggleAuthorized}>
                Autorizar interfaz USB
              </button>
            </div>
          )}

          <div className="device-stats">
            <div>
              <span>Entradas</span>
              <strong>{hardware.profile.inputs}</strong>
            </div>
            <div>
              <span>Salidas</span>
              <strong>{hardware.profile.outputs}</strong>
            </div>
            <div>
              <span>Resolución</span>
              <strong>{hardware.profile.resolution}</strong>
            </div>
            <div>
              <span>Tasa activa</span>
              <strong>{formatRate(hardware.sampleRate)}</strong>
            </div>
          </div>
        </article>

        {/* Tarjeta Configuración de Motor */}
        <article className="panel config-panel">
          <div className="panel-title">
            <div>
              <Settings2 size={19} />
              <span>CONFIGURACIÓN DE MOTOR (RF-35)</span>
            </div>
            <span className="saved-dot">Xiaomi Redmi 10 · API 35</span>
          </div>

          <label>
            Frecuencia de muestreo
            <select
              value={hardware.sampleRate}
              onChange={(e) => onSetSampleRate(Number(e.target.value))}
            >
              <option value={48000}>48 kHz</option>
              <option value={44100}>44.1 kHz</option>
            </select>
          </label>

          <div className="buffer-control">
            <label>Tamaño de buffer (frames)</label>
            <div>
              {[64, 128, 256].map((frames) => {
                const isRef = hardware.profile.certifiedBuffers.includes(frames);
                return (
                  <button
                    key={frames}
                    type="button"
                    className={hardware.bufferFrames === frames ? "active" : ""}
                    onClick={() => onSetBufferFrames(frames)}
                  >
                    {frames}
                    <small>{isRef ? "frames · Ref." : "frames"}</small>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={`latency-card ${certified ? "" : "warning"}`}>
            <Activity size={23} />
            <div>
              <span>Latencia round-trip estimada (objetivo AC-11 ≤ 12.0 ms)</span>
              <strong>~{latencyMs} ms</strong>
            </div>
            <div className={`badge ${certified ? "green" : "amber"}`}>
              {certified ? "UNIDAD CERTIFICADA" : "NO CERTIFICADA"}
            </div>
          </div>

          {!certified && (
            <div className="inline-alert amber spaced-alert">
              <AlertTriangle size={16} />
              <span>
                {hardware.profile.od01Conditioned
                  ? "UMC404HD (4 salidas) aún no está certificada — pendiente de cierre de OD-01."
                  : "Configuración no certificada — riesgo de XRUNs o latencia fuera de rango."}
              </span>
            </div>
          )}
        </article>
      </div>

      {/* Checklist Pre-Show de 5 ítems */}
      <article className="panel checklist-panel">
        <div className="panel-title">
          <div>
            <ShieldCheck size={19} />
            <span>CHECKLIST PRE-SHOW (5 ÍTEMS · RF-37 / API-12)</span>
          </div>
          <span>{okCount} / 5 en OK</span>
        </div>
        <div className="checklist">
          {checks.map((item) => (
            <div className="check-row" key={item.id}>
              <span
                className={`check-icon ${
                  item.status === "OK" ? "ok" : item.status === "ATENCIÓN" ? "amber" : "danger"
                }`}
              >
                {item.status === "OK" ? <Check size={16} /> : <AlertTriangle size={16} />}
              </span>
              <div>
                <strong>{item.label}</strong>
                <p>{item.detail}</p>
              </div>
              {item.actionLabel && (
                <button
                  type="button"
                  className="button ghost small"
                  onClick={item.onAction}
                >
                  {item.actionLabel}
                </button>
              )}
              <span
                className={`badge ${
                  item.status === "OK" ? "green" : item.status === "ATENCIÓN" ? "amber" : "red"
                }`}
              >
                {item.status}
              </span>
            </div>
          ))}
        </div>
      </article>

      <div className="audio-actions">
        <button type="button" className="button ghost" onClick={onOpenDiagnostics}>
          <Activity size={17} /> Abrir diagnóstico (UI-10)
        </button>
        <button
          type="button"
          className="button primary"
          disabled={!hardware.connected || !hardware.authorized}
          onClick={onTestOutputs}
        >
          <Volume2 size={17} /> Probar salidas ({hardware.profile.outputs} Out)
        </button>
      </div>

      {/* Guía MIUI / HyperOS */}
      {miuiGuideOpen && (
        <div className="modal-backdrop" onMouseDown={() => setMiuiGuideOpen(false)}>
          <div className="modal compact-modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">ASISTENTE MIUI / HYPEROS · RF-37 / R-06</p>
                <h2>Exclusión de ahorro de batería</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setMiuiGuideOpen(false)}>
                <X />
              </button>
            </div>
            <div className="safe-box">
              <strong>Pasos en Xiaomi Redmi 10:</strong>
              <ol className="guide-steps">
                <li>Abre <strong>Ajustes → Aplicaciones → BackTrack Live</strong>.</li>
                <li>Entra en <strong>Ahorro de batería</strong> y selecciona <strong>Sin restricciones</strong>.</li>
                <li>Activa <strong>Inicio automático</strong> si el sistema lo solicita para sesiones con pantalla apagada.</li>
              </ol>
            </div>
            <div className="modal-actions">
              <span>Estado actual: {hardware.batteryExcluded ? "Excluida (OK)" : "Restringida"}</span>
              <div>
                <button type="button" className="button ghost" onClick={() => setMiuiGuideOpen(false)}>
                  Cerrar
                </button>
                <button
                  type="button"
                  className="button primary"
                  onClick={() => {
                    onToggleBatteryExcluded();
                    setMiuiGuideOpen(false);
                  }}
                >
                  <BatteryCharging size={16} />{" "}
                  {hardware.batteryExcluded ? "Simular restringida" : "Marcar como «Sin restricciones»"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
