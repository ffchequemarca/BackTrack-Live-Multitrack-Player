import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Headphones,
  Loader2,
  Lock,
  Mic2,
  Route,
  Save,
  Unlock,
} from "lucide-react";
import { BUS_META, formatDb, NEG_INF_DB } from "../data/initialState";

export function RoutingScreen({ song, hardware, onBack, onSaveRouting }) {
  const [draftRoutes, setDraftRoutes] = useState({ ...song.busRoutes });
  const [draftSends, setDraftSends] = useState(() =>
    song.stems.reduce((acc, st) => {
      acc[st.id] = {
        FOH_1: st.sends.FOH_1.gainDb,
        FOH_2: st.sends.FOH_2.gainDb,
        FOH_3: st.sends.FOH_3.gainDb,
        MONITOR: st.sends.MONITOR.gainDb,
      };
      return acc;
    }, {})
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraftRoutes({ ...song.busRoutes });
  }, [song.id, song.busRoutes]);

  const buses = hardware.profile.buses;
  const outputNumbers = Array.from({ length: hardware.profile.outputs }, (_, i) => i + 1);

  function ownerOfOutput(outNum) {
    return buses.find((b) => draftRoutes[b] === outNum) || null;
  }

  function assignOutput(busId, value) {
    setSavedNotice(false);
    const parsed = value === "" ? null : Number(value);
    if (parsed !== null) {
      const currentOwner = ownerOfOutput(parsed);
      if (currentOwner && currentOwner !== busId) {
        return; // Exclusividad 1:1 (RF-21)
      }
    }
    setDraftRoutes((prev) => ({ ...prev, [busId]: parsed }));
  }

  function releaseOutput(busId) {
    setSavedNotice(false);
    setDraftRoutes((prev) => ({ ...prev, [busId]: null }));
  }

  function updateDraftSend(stemId, busId, val) {
    setSavedNotice(false);
    setDraftSends((prev) => ({
      ...prev,
      [stemId]: { ...prev[stemId], [busId]: Number(val) },
    }));
  }

  function handleSave() {
    setSaving(true);
    setSavedNotice(false);
    setTimeout(() => {
      onSaveRouting(song.id, draftRoutes, draftSends);
      setSaving(false);
      setSavedNotice(true);
    }, 320);
  }

  return (
    <section className="page">
      <div className="subscreen-head">
        <button type="button" className="button ghost" onClick={onBack}>
          <ArrowLeft size={17} /> Volver
        </button>
        <div className="subscreen-title">
          <div className="badge-row">
            <span className="eyebrow">UI-07 · RUTEO 3 ENTIDADES Y EXCLUSIVIDAD 1:1</span>
            <span className={`badge ${hardware.profile.od01Conditioned ? "amber" : "green"}`}>
              {hardware.profile.shortName}: {hardware.profile.outputs} salidas
              {hardware.profile.od01Conditioned ? " · Condicionada OD-01" : ""}
            </span>
          </div>
          <h1>Ruteo de salidas — {song.title}</h1>
        </div>
        <button
          type="button"
          className="button primary"
          disabled={saving || draftRoutes.MONITOR === null}
          onClick={handleSave}
        >
          {saving ? (
            <>
              <Loader2 size={17} className="spin" /> Guardando...
            </>
          ) : (
            <>
              <Save size={17} /> Guardar configuración
            </>
          )}
        </button>
      </div>

      {hardware.profile.od01Conditioned && (
        <div className="recovery-banner" role="status">
          <AlertTriangle size={19} />
          <div>
            <strong>Topología de 4 salidas condicionada a verificación física OD-01</strong>
            <p>
              UMC404HD (FOH 1..3 + Monitor) permanece como arquitectura condicionada hasta cerrar el spike
              físico <code>BKL-001</code> en Xiaomi Redmi 10.
            </p>
          </div>
        </div>
      )}

      {savedNotice && (
        <div className="inline-alert green spaced-alert">
          <Check size={16} /> Configuración guardada y publicada (<code>validate → publish → save</code>).
          Se preservaron intactos los estados confirmados de Mute y Click FOH.
        </div>
      )}

      {/* Matriz Buses -> Salidas Físicas 1:1 */}
      <div className="section-label">
        <span>MATRIZ BUSES → SALIDAS FÍSICAS (EXCLUSIVIDAD 1:1 · RF-21)</span>
        <span>Cada salida física tiene un único bus propietario</span>
      </div>

      <div className="routing-bus-grid">
        {buses.map((busId) => {
          const meta = BUS_META[busId];
          const assigned = draftRoutes[busId];
          return (
            <article className={`panel bus-route-card ${meta.isMonitor ? "monitor-card" : ""}`} key={busId}>
              <div className="bus-route-head">
                <div>
                  <strong>
                    {meta.isMonitor ? <Headphones size={16} /> : <Route size={16} />} {meta.label}
                    {meta.od01 ? " *" : ""}
                  </strong>
                  <span>{meta.isMonitor ? "Bus de Monitoreo (músico)" : "Bus de Salida FOH (consola)"}</span>
                </div>
                {assigned ? (
                  <span className="badge green">OUT {assigned}</span>
                ) : (
                  <span className="badge amber">SIN ASIGNAR</span>
                )}
              </div>

              <label className="route-select-label">
                Salida física asignada
                <select
                  value={assigned ?? ""}
                  onChange={(e) => assignOutput(busId, e.target.value)}
                >
                  {!meta.isMonitor && <option value="">Sin asignar (UNASSIGNED)</option>}
                  {outputNumbers.map((outNum) => {
                    const owner = ownerOfOutput(outNum);
                    const occupiedByOther = owner && owner !== busId;
                    return (
                      <option key={outNum} value={outNum} disabled={occupiedByOther}>
                        Out {outNum}
                        {occupiedByOther ? ` — Ocupada por ${BUS_META[owner].label}` : ""}
                      </option>
                    );
                  })}
                </select>
              </label>

              <div className="bus-route-foot">
                <small>
                  {assigned
                    ? "Protección activa: Auto-Trim + Peak Limiter -6 dBFS"
                    : "Bus inactivo (no escribe muestras)"}
                </small>
                {assigned && !meta.isMonitor && (
                  <button
                    type="button"
                    className="button ghost small"
                    onClick={() => releaseOutput(busId)}
                  >
                    <Unlock size={13} /> Liberar salida
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Tabla de resumen de envíos + columnas informativas de solo lectura */}
      <div className="section-label">
        <span>RESUMEN DE ENVÍOS POR CANAL (STEmS 1..6 + ENTRADA FÍSICA)</span>
        <span>Mute Source y Mute Monitor Send son de solo lectura aquí (editar en UI-05 / UI-08)</span>
      </div>

      <div className="table-wrap panel">
        <table className="routing-table">
          <thead>
            <tr>
              <th>Fuente</th>
              {buses.map((b) => (
                <th key={b}>
                  {BUS_META[b].label} {draftRoutes[b] ? `(Out ${draftRoutes[b]})` : "(Unassigned)"}
                </th>
              ))}
              <th title="Columna informativa de solo lectura — último isSourceMuted confirmado">
                Mute Source <small>(solo lectura)</small>
              </th>
              <th title="Columna informativa de solo lectura — último mixSends[MONITOR].isMuted confirmado">
                Mute Mon Send <small>(solo lectura)</small>
              </th>
            </tr>
          </thead>
          <tbody>
            {song.stems.map((stem) => (
              <tr key={stem.id}>
                <td>
                  <div className="table-source">
                    <i style={{ background: stem.color }} />
                    <div>
                      <strong>{stem.name}</strong>
                      <small>{stem.isClick ? "Click Track · Mute Click indep." : "Canal Fuente de Stem"}</small>
                    </div>
                  </div>
                </td>
                {buses.map((b) => {
                  const isFoh = b !== "MONITOR";
                  const clickBlocked =
                    stem.isClick &&
                    isFoh &&
                    (!song.allowClickToExternalOutput || song.clickExternalBusId !== b);
                  const val = draftSends[stem.id]?.[b] ?? NEG_INF_DB;

                  return (
                    <td key={b}>
                      {clickBlocked ? (
                        <span className="locked-cell">
                          <Lock size={13} /> Bloqueado a FOH
                        </span>
                      ) : (
                        <div className="table-gain-edit">
                          <input
                            type="range"
                            min={NEG_INF_DB}
                            max="6"
                            step="0.5"
                            value={val}
                            onChange={(e) => updateDraftSend(stem.id, b, e.target.value)}
                          />
                          <span>{formatDb(val)}</span>
                        </div>
                      )}
                    </td>
                  );
                })}
                <td>
                  <span className={`ro-chip ${stem.isSourceMuted ? "muted" : ""}`}>
                    {stem.isSourceMuted ? "MUTED" : "ON"}
                  </span>
                </td>
                <td>
                  {stem.isClick ? (
                    <span className={`ro-chip ${song.isClickMuted ? "muted" : "amber"}`}>
                      {song.isClickMuted ? "CLICK MUTED" : "CLICK ON"}
                    </span>
                  ) : (
                    <span className={`ro-chip ${stem.sends.MONITOR.isMuted ? "muted" : ""}`}>
                      {stem.sends.MONITOR.isMuted ? "MON MUTED" : "ON"}
                    </span>
                  )}
                </td>
              </tr>
            ))}

            {/* Fila de Entrada Física Mono */}
            <tr className="input-table-row">
              <td>
                <div className="table-source">
                  <Mic2 size={16} />
                  <div>
                    <strong>Entrada Física Mono</strong>
                    <small>
                      {song.selectedPhysicalInput
                        ? `Input ${song.selectedPhysicalInput} · Exclusiva a Monitor`
                        : "Sin entrada seleccionada"}
                    </small>
                  </div>
                </div>
              </td>
              {buses.map((b) => (
                <td key={b}>
                  {b === "MONITOR" ? (
                    <span className="badge cyan">Exclusiva a Monitor ({formatDb(song.inputGainDb)})</span>
                  ) : (
                    <span className="locked-cell">
                      <Lock size={13} /> Prohibido FOH
                    </span>
                  )}
                </td>
              ))}
              <td>
                <span className="ro-chip dim">N/A</span>
              </td>
              <td>
                <span className={`ro-chip ${song.inputMuted ? "muted" : ""}`}>
                  {song.inputMuted ? "INPUT MUTED" : "INPUT ON"}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
