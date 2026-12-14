import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Gauge,
  Lock,
  MicOff,
  Smartphone,
  Unlock,
  Usb,
  Waves,
} from "lucide-react";
import {
  MAX_GAIN_DB,
  NEG_INF_DB,
  formatDb,
  formatRate,
  isCertifiedConfiguration,
} from "../data/initialState";

export function Brand({ compact = false }) {
  return (
    <div className={`brand ${compact ? "brand-compact" : ""}`}>
      <div className="brand-mark">
        <Waves size={22} />
      </div>
      <div>
        <strong>BackTrack</strong>
        <span>LIVE</span>
      </div>
    </div>
  );
}

export function NavButton({ item, active, onClick }) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      className={`nav-button ${active ? "active" : ""}`}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
    >
      <Icon size={21} strokeWidth={active ? 2.5 : 2} />
      <span>{item.label}</span>
    </button>
  );
}

export function TopBar({
  screen,
  subScreen,
  hardware,
  xrunCount,
  stageMode,
  onOpenDiagnostics,
  onOpenAudio,
  mobilePreview,
  onToggleMobilePreview,
}) {
  const titles = {
    library: "Biblioteca Musical (UI-01)",
    setlists: "Setlists (UI-03)",
    mixer: "Reproductor y Mezclador (UI-05)",
    audio: "Dispositivo USB y Audio (UI-09)",
  };
  const subTitles = {
    setlistEditor: "Editor de Setlist (UI-04)",
    routing: "Ruteo de Salidas 1:1 (UI-07)",
    monitorClick: "Monitor y Control de Click (UI-08)",
    diagnostics: "Diagnóstico y Telemetría Local (UI-10)",
  };

  const title = subScreen ? subTitles[subScreen.type] : titles[screen];
  const certified = isCertifiedConfiguration(hardware.profileId, hardware.bufferFrames);
  const usbOk = hardware.connected && hardware.authorized;

  return (
    <header className="top-bar" role="banner">
      <div className="mobile-brand">
        <Brand />
      </div>
      <div className="page-title">
        <span>BackTrack Live · 100% Offline</span>
        <strong>{title}</strong>
      </div>

      <div className="system-status">
        <button
          type="button"
          className={`status-chip ${
            !hardware.connected
              ? "danger"
              : !hardware.authorized || hardware.profile.od01Conditioned
              ? "amber"
              : "success"
          }`}
          onClick={onOpenAudio}
          title="Ver estado de interfaz USB (UI-09)"
        >
          <Usb size={14} />
          {!hardware.connected
            ? "USB DESCONECTADA"
            : !hardware.authorized
            ? `${hardware.profile.shortName} · SIN PERMISO`
            : hardware.profile.od01Conditioned
            ? `${hardware.profile.shortName} · OD-01 Cond.`
            : `${hardware.profile.shortName} (${hardware.profile.outputs} Out)`}
        </button>

        <button
          type="button"
          className={`status-chip ${certified ? "" : "amber"}`}
          onClick={onOpenAudio}
          title={certified ? "Unidad de Certificación de referencia" : "Configuración no certificada"}
        >
          <Gauge size={14} />
          {formatRate(hardware.sampleRate)} · {hardware.bufferFrames} fr
          {!certified && " · No cert."}
        </button>

        <button
          type="button"
          className={`status-chip ${xrunCount > 0 ? "amber" : "dim"}`}
          onClick={onOpenDiagnostics}
          title="Abrir diagnóstico y telemetría local (UI-10)"
        >
          <Activity size={14} /> XRUN: {xrunCount}
        </button>

        {!hardware.micPermission && (
          <button
            type="button"
            className="status-chip amber"
            onClick={onOpenAudio}
            title="ERR-04: Captura degradada sin RECORD_AUDIO (FOH activo)"
          >
            <MicOff size={14} /> MIC OFF
          </button>
        )}

        {stageMode && (
          <span className="status-chip amber">
            <AlertTriangle size={14} /> ESCENARIO
          </span>
        )}

        <button
          type="button"
          className={`status-chip preview-toggle ${mobilePreview ? "active-cyan" : ""}`}
          onClick={onToggleMobilePreview}
          title="Alternar vista previa en proporción móvil 6.5 pulgadas (Redmi 10)"
        >
          <Smartphone size={14} /> {mobilePreview ? "Escritorio" : "Móvil 6.5\""}
        </button>
      </div>
    </header>
  );
}

export function FaderControl({
  label,
  value,
  color = "#005c69",
  locked = false,
  lockedLabel = "BLOQ. FOH",
  orientation = "vertical",
  onChange,
  onCommit,
  ariaLabel,
}) {
  const safeVal = value === null || value === undefined ? NEG_INF_DB : value;
  // 0.0 dB position percentage on [-60, +6] -> (0 - (-60)) / 66 = 90.9%
  const zeroPct = ((0 - NEG_INF_DB) / (MAX_GAIN_DB - NEG_INF_DB)) * 100;

  function handleDoubleClick() {
    if (locked) return;
    onChange(0);
    if (onCommit) onCommit(0);
  }

  if (orientation === "horizontal") {
    return (
      <div className={`horizontal-fader ${locked ? "locked" : ""}`}>
        {label && <span className="fader-tag">{label}</span>}
        <div className="h-range-wrap" onDoubleClick={handleDoubleClick} title="Doble toque para 0.0 dB">
          {locked ? (
            <div className="locked-pill">
              <Lock size={14} /> {lockedLabel}
            </div>
          ) : (
            <>
              <span className="zero-tick-h" style={{ left: `${zeroPct}%` }} aria-hidden="true" />
              <input
                type="range"
                min={NEG_INF_DB}
                max={MAX_GAIN_DB}
                step="0.5"
                value={safeVal}
                aria-label={ariaLabel || label}
                onChange={(e) => onChange(Number(e.target.value))}
                onMouseUp={(e) => onCommit && onCommit(Number(e.target.value))}
                onTouchEnd={(e) => onCommit && onCommit(Number(e.target.value))}
                style={{ "--fader": color }}
              />
            </>
          )}
        </div>
        <strong className="db-readout">{locked ? "LOCK" : formatDb(safeVal)}</strong>
      </div>
    );
  }

  return (
    <div
      className={`vertical-fader ${locked ? "locked" : ""}`}
      onDoubleClick={handleDoubleClick}
      title={locked ? lockedLabel : "Doble clic para restablecer a 0.0 dB"}
    >
      <span>{label}</span>
      <div className="range-wrap">
        {locked ? (
          <div className="locked-box">
            <Lock size={17} />
            <small>{lockedLabel}</small>
          </div>
        ) : (
          <>
            <span className="zero-tick-v" style={{ bottom: `${zeroPct}%` }} aria-hidden="true" />
            <input
              type="range"
              min={NEG_INF_DB}
              max={MAX_GAIN_DB}
              step="0.5"
              value={safeVal}
              aria-label={ariaLabel || label}
              onChange={(e) => onChange(Number(e.target.value))}
              onMouseUp={(e) => onCommit && onCommit(Number(e.target.value))}
              onTouchEnd={(e) => onCommit && onCommit(Number(e.target.value))}
              style={{ "--fader": color }}
            />
          </>
        )}
      </div>
      <strong className="db-readout">{locked ? "LOCK" : formatDb(safeVal)}</strong>
    </div>
  );
}

export function PeakGrMeter({ label, peakDbfs, grDb, compact = false, unassigned = false }) {
  // Map [-60..0] dBFS to [0..100]%. Limiter ceiling at -6 dBFS => 90% from left.
  const clampedPeak = Math.max(-60, Math.min(-6.0, peakDbfs));
  const widthPct = unassigned || peakDbfs <= -59.5 ? 0 : ((clampedPeak + 60) / 60) * 100;
  const grPct = Math.min(100, (grDb / 12) * 100);

  return (
    <div className={`output-meter ${compact ? "compact" : ""} ${unassigned ? "unassigned" : ""}`}>
      <span className="meter-label">{label}</span>
      <div className="meter-track-group">
        <div className="meter-bar" title="Nivel pico digital pre-USB (techo duro -6.0 dBFS)">
          <i style={{ width: `${widthPct}%` }} />
          <b className="ceiling-mark" title="-6.0 dBFS Peak Limiter" />
        </div>
        {!compact && (
          <div className="gr-bar" title="Gain Reduction (GR) del limitador">
            <i style={{ width: `${grPct}%` }} />
          </div>
        )}
      </div>
      <strong className="db-readout">
        {unassigned ? "SIN OUT" : peakDbfs <= -59.5 ? "-∞ dBFS" : `${clampedPeak.toFixed(1)} dBFS`}
      </strong>
      <span className="gr">GR {grDb.toFixed(1)} dB</span>
    </div>
  );
}

export function HoldButton({
  durationMs = 1500,
  onComplete,
  onShortPress,
  className = "",
  children,
}) {
  const [progress, setProgress] = useState(0);
  const timerRef = useRef(null);
  const startRef = useRef(null);
  const completedRef = useRef(false);

  function cancelHold(triggeredByRelease) {
    if (timerRef.current) {
      cancelAnimationFrame(timerRef.current);
      timerRef.current = null;
    }
    if (triggeredByRelease && !completedRef.current && startRef.current && onShortPress) {
      onShortPress();
    }
    startRef.current = null;
    completedRef.current = false;
    setProgress(0);
  }

  function startHold(e) {
    e.preventDefault();
    if (timerRef.current) return;
    completedRef.current = false;
    startRef.current = performance.now();

    function step(now) {
      const elapsed = now - startRef.current;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setProgress(pct);
      if (elapsed >= durationMs) {
        completedRef.current = true;
        cancelAnimationFrame(timerRef.current);
        timerRef.current = null;
        setProgress(0);
        onComplete();
        return;
      }
      timerRef.current = requestAnimationFrame(step);
    }

    timerRef.current = requestAnimationFrame(step);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) cancelAnimationFrame(timerRef.current);
    };
  }, []);

  return (
    <button
      type="button"
      className={`hold-button ${className} ${progress > 0 ? "holding" : ""}`}
      onMouseDown={startHold}
      onMouseUp={() => cancelHold(true)}
      onMouseLeave={() => cancelHold(false)}
      onTouchStart={startHold}
      onTouchEnd={() => cancelHold(true)}
      onTouchCancel={() => cancelHold(false)}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !e.repeat) startHold(e);
      }}
      onKeyUp={() => cancelHold(true)}
    >
      <span className="hold-fill" style={{ width: `${progress}%` }} aria-hidden="true" />
      <span className="hold-content">{children}</span>
    </button>
  );
}

export function SlideToUnlock({ onUnlock }) {
  const [value, setValue] = useState(0);

  function handleChange(next) {
    setValue(next);
    if (next >= 96) {
      setValue(0);
      onUnlock();
    }
  }

  function handleRelease() {
    if (value < 96) setValue(0);
  }

  return (
    <div className="slide-unlock">
      <div className="slide-track">
        <span className="slide-fill" style={{ width: `${value}%` }} />
        <span className="slide-label">
          <Unlock size={18} /> Deslizar para desbloquear pantalla
        </span>
        <input
          type="range"
          min="0"
          max="100"
          value={value}
          aria-label="Deslizar para desbloquear pantalla"
          onChange={(e) => handleChange(Number(e.target.value))}
          onMouseUp={handleRelease}
          onTouchEnd={handleRelease}
        />
      </div>
    </div>
  );
}
