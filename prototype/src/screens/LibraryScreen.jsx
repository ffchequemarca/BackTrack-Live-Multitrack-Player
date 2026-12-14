import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock3,
  Disc3,
  FileAudio,
  Headphones,
  Import,
  Library,
  Lock,
  MoreVertical,
  Plus,
  Route,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  NEG_INF_DB,
  formatRate,
  formatTime,
} from "../data/initialState";

export function LibraryScreen({
  songs,
  setlists,
  tempSetlist,
  startupRecovery,
  playing,
  selectedSongId,
  onImportSong,
  onLoadSong,
  onOpenRouting,
  onOpenMonitorClick,
  onDeleteSong,
  onToggleIntegrity,
  onOpenDiagnostics,
}) {
  const [query, setQuery] = useState("");
  const [rateFilter, setRateFilter] = useState("ALL");
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const totalStems = useMemo(() => songs.reduce((sum, s) => sum + s.stems.length, 0), [songs]);

  const filtered = useMemo(() => {
    return songs.filter((song) => {
      const matchesQuery =
        song.title.toLowerCase().includes(query.toLowerCase()) ||
        song.genre.toLowerCase().includes(query.toLowerCase());
      if (!matchesQuery) return false;
      if (rateFilter === "48") return song.sampleRate === 48000;
      if (rateFilter === "44.1") return song.sampleRate === 44100;
      if (rateFilter === "ERROR") return !song.integrityOk;
      return true;
    });
  }, [songs, query, rateFilter]);

  function findReferencingSetlists(songId) {
    const refs = setlists
      .filter((sl) => sl.songIds.includes(songId))
      .map((sl) => `${sl.name} (Permanente)`);
    if (tempSetlist && tempSetlist.songIds.includes(songId)) {
      refs.push("Setlist Temporal (Sesión)");
    }
    return refs;
  }

  function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setTimeout(() => {
      onDeleteSong(deleteTarget.id);
      setDeleting(false);
      setDeleteTarget(null);
    }, 350);
  }

  const hasRecoveryWarning =
    startupRecovery.quarantinedItems.length > 0 || startupRecovery.inconsistencies.length > 0;

  return (
    <section className="page library-page" onClick={() => menuOpenId && setMenuOpenId(null)}>
      <div className="page-heading">
        <div>
          <p className="eyebrow">UI-01 · REPERTORIO LOCAL</p>
          <h1>Biblioteca musical</h1>
          <p>
            {songs.length} canciones · {totalStems} stems mono · Almacenamiento privado 100% offline
          </p>
        </div>
        <button type="button" className="button primary" onClick={() => setImportOpen(true)}>
          <Plus size={19} /> Importar canción
        </button>
      </div>

      {hasRecoveryWarning && (
        <div className="recovery-banner" role="alert">
          <AlertTriangle size={20} />
          <div>
            <strong>Se aislaron archivos inconsistentes en cuarentena</strong>
            <p>
              ObserveStartupRecovery reportó {startupRecovery.quarantinedItems.length} entrada(s)
              aisladas sin borrado automático.
            </p>
          </div>
          <button type="button" className="button subtle small" onClick={onOpenDiagnostics}>
            Ver diagnóstico (UI-10)
          </button>
        </div>
      )}

      <div className="library-toolbar">
        <label className="search-box">
          <Search size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar canción o categoría..."
          />
          {query && (
            <button type="button" className="clear-input" onClick={() => setQuery("")} aria-label="Limpiar búsqueda">
              <X size={15} />
            </button>
          )}
        </label>
        <div className="filter-pills" role="group" aria-label="Filtrar canciones">
          {[
            { id: "ALL", label: "Todas" },
            { id: "48", label: "48 kHz" },
            { id: "44.1", label: "44.1 kHz" },
            { id: "ERROR", label: "Con error" },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              className={`filter-pill ${rateFilter === pill.id ? "active" : ""}`}
              onClick={() => setRateFilter(pill.id)}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      <div className="section-label">
        <span>CANCIONES</span>
        <span>
          {filtered.length} de {songs.length} elementos
        </span>
      </div>

      {songs.length === 0 ? (
        <div className="empty-state">
          <Library size={44} />
          <h3>Aún no has importado canciones WAV.</h3>
          <p>Importa de 1 a 6 archivos WAV PCM (16/24-bit, 44.1 o 48 kHz) en almacenamiento privado.</p>
          <button type="button" className="button primary" onClick={() => setImportOpen(true)}>
            <Plus size={18} /> Importar primera canción
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <Search size={36} />
          <h3>Sin resultados para el filtro actual</h3>
          <button
            type="button"
            className="button ghost"
            onClick={() => {
              setQuery("");
              setRateFilter("ALL");
            }}
          >
            Mostrar todas las canciones
          </button>
        </div>
      ) : (
        <div className="song-grid">
          {filtered.map((song, index) => {
            const hasClick = song.stems.some((st) => st.isClick);
            const isLoaded = selectedSongId === song.id;
            return (
              <article
                className={`song-card ${isLoaded ? "loaded" : ""} ${!song.integrityOk ? "error-border" : ""}`}
                key={song.id}
              >
                <div className="song-art" style={{ "--song-accent": song.color }}>
                  <div className="wave-bars">
                    {[4, 7, 11, 8, 14, 10, 6, 12, 8, 5, 9, 4].map((h, i) => (
                      <i key={i} style={{ height: `${h * 2}px` }} />
                    ))}
                  </div>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                </div>

                <div className="song-info">
                  <div className="song-title-row">
                    <h3>{song.title}</h3>
                    <div className="menu-anchor" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Opciones de ${song.title}`}
                        onClick={() => setMenuOpenId(menuOpenId === song.id ? null : song.id)}
                      >
                        <MoreVertical size={19} />
                      </button>
                      {menuOpenId === song.id && (
                        <div className="dropdown-menu">
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpenId(null);
                              onOpenRouting(song.id);
                            }}
                          >
                            <Route size={15} /> Ruteo de salidas (UI-07)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpenId(null);
                              onOpenMonitorClick(song.id);
                            }}
                          >
                            <Headphones size={15} /> Monitor y Click (UI-08)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpenId(null);
                              onToggleIntegrity(song.id);
                            }}
                          >
                            <ShieldAlert size={15} />{" "}
                            {song.integrityOk ? "Simular fallo WAV (ERR-06)" : "Restaurar integridad OK"}
                          </button>
                          <button
                            type="button"
                            className="danger-item"
                            onClick={() => {
                              setMenuOpenId(null);
                              setDeleteTarget(song);
                            }}
                          >
                            <Trash2 size={15} /> Eliminar canción
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  <p>
                    {song.genre}
                    {isLoaded && <span className="inline-tag"> · EN REPRODUCTOR</span>}
                  </p>
                </div>

                <div className="song-meta">
                  <span>
                    <Disc3 size={14} /> {song.stems.length} stems{hasClick ? " (incl. Click)" : ""}
                  </span>
                  <span>{formatRate(song.sampleRate)}</span>
                  <span>
                    <Clock3 size={14} /> {formatTime(song.durationSec)}
                  </span>
                </div>

                <div className="song-footer">
                  {song.integrityOk ? (
                    <span className="integrity">
                      <ShieldCheck size={15} /> Integridad OK
                    </span>
                  ) : (
                    <span className="integrity error">
                      <AlertTriangle size={15} /> ERROR DE ARCHIVOS
                    </span>
                  )}
                  <button
                    type="button"
                    className="button subtle"
                    disabled={playing}
                    title={playing ? "Bloqueado durante PLAYING (RF-18)" : "Cargar canción en UI-05 (SELECT_SONG)"}
                    onClick={() => onLoadSong(song.id)}
                  >
                    {playing ? (
                      <>
                        <Lock size={14} /> En curso
                      </>
                    ) : (
                      <>
                        Cargar <ArrowRight size={15} />
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {importOpen && (
        <ImportSongModal
          onClose={() => setImportOpen(false)}
          onImport={(newSong) => {
            onImportSong(newSong);
            setImportOpen(false);
          }}
        />
      )}

      {deleteTarget && (
        <div className="modal-backdrop" onMouseDown={() => !deleting && setDeleteTarget(null)}>
          <div className="modal compact-modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">CONFIRMAR ELIMINACIÓN · RF-12</p>
                <h2>Eliminar &ldquo;{deleteTarget.title}&rdquo;</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                <X />
              </button>
            </div>
            {(() => {
              const refs = findReferencingSetlists(deleteTarget.id);
              return refs.length > 0 ? (
                <div className="warn-box">
                  <AlertTriangle size={18} />
                  <div>
                    <strong>Esta canción pertenece a {refs.length} setlist(s):</strong>
                    <ul>
                      {refs.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                    <span>Se eliminarán también sus referencias en estos setlists.</span>
                  </div>
                </div>
              ) : (
                <p className="muted-small">
                  Esta canción no pertenece a ningún setlist. Se eliminará de la biblioteca privada local.
                </p>
              );
            })()}
            <div className="info-note">
              <ShieldCheck size={18} />
              <p>
                Tus archivos WAV originales en el almacenamiento externo no serán tocados ni borrados.
                La confirmación espera <code>Result.Success</code> de <code>API-02.deleteSong()</code>.
              </p>
            </div>
            <div className="modal-actions">
              <span>{deleting ? "Eliminando y confirmando..." : "Acción irreversible en biblioteca"}</span>
              <div>
                <button
                  type="button"
                  className="button ghost"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="button danger-btn"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                >
                  {deleting ? "Eliminando..." : "Eliminar canción y referencias"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

const SAMPLE_WAV_PRESETS = [
  { fileName: "backing_vox.wav", name: "Backing Vox", short: "BV", bits: 24, sampleRate: 48000, channels: 1, color: "#950952", isClick: false },
  { fileName: "synths_stereo.wav", name: "Synths", short: "SY", bits: 24, sampleRate: 48000, channels: 2, color: "#6b234d", isClick: false },
  { fileName: "bass.wav", name: "Bass", short: "BS", bits: 24, sampleRate: 48000, channels: 1, color: "#005c69", isClick: false },
  { fileName: "perc_stereo.wav", name: "Percusión", short: "PC", bits: 24, sampleRate: 48000, channels: 2, color: "#155c38", isClick: false },
  { fileName: "fx_pads.wav", name: "FX & Pads", short: "FX", bits: 16, sampleRate: 48000, channels: 2, color: "#3b5563", isClick: false },
  { fileName: "click_track.wav", name: "Click Track", short: "CK", bits: 16, sampleRate: 48000, channels: 1, color: "#9e6b1b", isClick: true },
];

async function inspectRealWavFile(file) {
  const buf = await file.slice(0, 64).arrayBuffer();
  if (buf.byteLength < 44) {
    return { valid: false, error: "ERR-05: Archivo truncado (< 44 bytes)" };
  }
  const view = new DataView(buf);
  const riff = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  const wave = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
  if (riff !== "RIFF" || wave !== "WAVE") {
    return { valid: false, error: "ERR-05: No es un contenedor RIFF/WAVE válido" };
  }
  const audioFormat = view.getUint16(20, true);
  const channels = view.getUint16(22, true);
  const sampleRate = view.getUint32(24, true);
  const bits = view.getUint16(34, true);

  if (audioFormat !== 1 && audioFormat !== 0xfffe) {
    return {
      valid: false,
      error: audioFormat === 3
        ? "ERR-05: IEEE Float 32-bit no soportado (solo PCM 16/24-bit)"
        : `ERR-05: Formato WAV no PCM (AudioFormat=${audioFormat})`,
      bits,
      sampleRate,
      channels,
    };
  }
  if (channels !== 1 && channels !== 2) {
    return { valid: false, error: `ERR-05: ${channels} canales no admitidos (solo Mono o Estéreo)`, bits, sampleRate, channels };
  }
  if (bits !== 16 && bits !== 24) {
    return { valid: false, error: `ERR-05: Profundidad ${bits}-bit no admitida (solo 16/24-bit)`, bits, sampleRate, channels };
  }
  if (sampleRate !== 44100 && sampleRate !== 48000) {
    return { valid: false, error: `ERR-05: Tasa ${sampleRate} Hz no admitida (solo 44.1 o 48 kHz)`, bits, sampleRate, channels };
  }
  return { valid: true, bits, sampleRate, channels, error: null };
}

function ImportSongModal({ onClose, onImport }) {
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState([
    { ...SAMPLE_WAV_PRESETS[0], id: "imp-1", valid: true, error: null },
    { ...SAMPLE_WAV_PRESETS[1], id: "imp-2", valid: true, error: null },
    { ...SAMPLE_WAV_PRESETS[5], id: "imp-3", valid: true, error: null },
  ]);
  const [limitNotice, setLimitNotice] = useState("");
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef(null);

  const validRates = [...new Set(files.filter((f) => f.valid).map((f) => f.sampleRate))];
  const rateMismatch = validRates.length > 1;
  const baseRate = validRates[0] || 48000;
  const hasInvalidFiles = files.some((f) => !f.valid);
  const canSave = title.trim().length > 0 && files.length >= 1 && files.length <= 6 && !hasInvalidFiles && !rateMismatch && !importing;

  async function handleRealFiles(e) {
    const selected = Array.from(e.target.files || []);
    e.target.value = "";
    if (!selected.length) return;
    setLimitNotice("");

    const remaining = 6 - files.length;
    if (selected.length > remaining) {
      setLimitNotice(`RF-01: Máximo 6 archivos WAV por canción (incl. Click). Se omitieron ${selected.length - remaining}.`);
    }
    const toProcess = selected.slice(0, Math.max(0, remaining));
    const colors = ["#950952", "#6b234d", "#005c69", "#155c38", "#3b5563", "#9e6b1b"];
    const parsed = await Promise.all(
      toProcess.map(async (file, idx) => {
        const info = await inspectRealWavFile(file);
        const cleanName = file.name.replace(/\.wav$/i, "");
        return {
          id: `real-${Date.now()}-${idx}`,
          fileName: file.name,
          name: cleanName.slice(0, 18),
          short: cleanName.slice(0, 2).toUpperCase() || "ST",
          bits: info.bits || 24,
          sampleRate: info.sampleRate || 48000,
          channels: info.channels || 1,
          color: colors[(files.length + idx) % colors.length],
          isClick: false,
          valid: info.valid,
          error: info.error,
        };
      })
    );
    setFiles((prev) => [...prev, ...parsed]);
  }

  function addPresetStem() {
    if (files.length >= 6) {
      setLimitNotice("RF-01: Alcanzaste el límite máximo de 6 archivos WAV por canción.");
      return;
    }
    setLimitNotice("");
    const existingNames = new Set(files.map((f) => f.fileName));
    const next = SAMPLE_WAV_PRESETS.find((p) => !existingNames.has(p.fileName)) || {
      fileName: `stem_${files.length + 1}.wav`,
      name: `Stem ${files.length + 1}`,
      short: `S${files.length + 1}`,
      bits: 24,
      sampleRate: baseRate,
      channels: 2,
      color: "#005c69",
      isClick: false,
    };
    setFiles((prev) => [
      ...prev,
      { ...next, id: `preset-${Date.now()}`, isClick: false, valid: true, error: null },
    ]);
  }

  function addInvalidSample(kind) {
    if (files.length >= 6) {
      setLimitNotice("RF-01: Límite máximo de 6 archivos WAV alcanzado.");
      return;
    }
    setLimitNotice("");
    const entry =
      kind === "float"
        ? {
            id: `bad-${Date.now()}`,
            fileName: "synth_32bit_float.wav",
            name: "Synth Float",
            short: "ER",
            bits: 32,
            sampleRate: 48000,
            channels: 2,
            color: "#b83232",
            isClick: false,
            valid: false,
            error: "ERR-05: IEEE Float 32-bit rechazado (solo PCM 16/24-bit)",
          }
        : {
            id: `bad-${Date.now()}`,
            fileName: "bass_44100.wav",
            name: "Bass 44.1k",
            short: "BS",
            bits: 24,
            sampleRate: 44100,
            channels: 1,
            color: "#9e6b1b",
            isClick: false,
            valid: true,
            error: null,
          };
    setFiles((prev) => [...prev, entry]);
  }

  function markAsClick(id) {
    setFiles((prev) => prev.map((f) => ({ ...f, isClick: f.id === id ? !f.isClick : false })));
  }

  function removeFile(id) {
    setLimitNotice("");
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }

  function startImport() {
    if (!canSave) return;
    setImporting(true);
    setProgress(22);
    setTimeout(() => setProgress(64), 240);
    setTimeout(() => setProgress(100), 520);
    setTimeout(() => {
      const id = `song-${Date.now()}`;
      const newSong = {
        id,
        title: title.trim(),
        genre: "Importada local",
        color: "#005c69",
        sampleRate: baseRate,
        durationSec: 234,
        integrityOk: true,
        integrityError: null,
        configVersion: 1,
        busRoutes: { FOH_1: 1, FOH_2: null, FOH_3: null, MONITOR: 2 },
        selectedPhysicalInput: 1,
        inputGainDb: -3.0,
        inputMuted: false,
        isClickMuted: false,
        allowClickToExternalOutput: false,
        clickExternalBusId: null,
        stems: files.map((f, idx) => ({
          id: `${id}-st-${idx + 1}`,
          name: f.name,
          short: f.short,
          color: f.isClick ? "#9e6b1b" : f.color,
          isClick: f.isClick,
          bits: f.bits,
          originalChannels: f.channels === 2 ? "Estéreo → Mono" : "Mono",
          sourceGainDb: 0.0,
          isSourceMuted: false,
          sends: {
            FOH_1: { gainDb: f.isClick ? NEG_INF_DB : -1.0 },
            FOH_2: { gainDb: NEG_INF_DB },
            FOH_3: { gainDb: NEG_INF_DB },
            MONITOR: { gainDb: -3.0, isMuted: false },
          },
          basePeak: 70 + (idx % 3) * 6,
        })),
      };
      onImport(newSong);
    }, 760);
  }

  return (
    <div className="modal-backdrop" onMouseDown={() => !importing && onClose()}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <p className="eyebrow">UI-02 · NUEVA CANCIÓN · API-02.importSong()</p>
            <h2>Importar stems WAV</h2>
          </div>
          <div className="quota-pill">
            <span>{files.length} / 6 archivos WAV (incl. Click)</span>
            <button type="button" className="icon-button" disabled={importing} onClick={onClose}>
              <X />
            </button>
          </div>
        </div>

        <label className="field-label">
          Nombre de la canción *
          <input
            autoFocus
            disabled={importing}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej. Apertura del show"
          />
        </label>

        <input
          ref={fileInputRef}
          type="file"
          accept=".wav,audio/wav"
          multiple
          hidden
          onChange={handleRealFiles}
        />

        <div className="drop-zone">
          <Import size={26} />
          <strong>Seleccionar archivos WAV (SAF solo lectura)</strong>
          <span>1–6 archivos · WAV PCM / Extensible PCM · 16/24-bit · 44.1 o 48 kHz</span>
          <div className="drop-actions">
            <button
              type="button"
              className="button subtle small"
              disabled={files.length >= 6 || importing}
              onClick={() => fileInputRef.current?.click()}
            >
              Elegir WAV del equipo
            </button>
            <button
              type="button"
              className="button ghost small"
              disabled={files.length >= 6 || importing}
              onClick={addPresetStem}
            >
              + Stem ejemplo
            </button>
            <button
              type="button"
              className="button ghost small"
              disabled={files.length >= 6 || importing}
              onClick={() => addInvalidSample("float")}
            >
              + Probar ERR-05 (Float)
            </button>
            <button
              type="button"
              className="button ghost small"
              disabled={files.length >= 6 || importing}
              onClick={() => addInvalidSample("rate")}
            >
              + Probar tasa distinta
            </button>
          </div>
        </div>

        {limitNotice && (
          <div className="inline-alert amber">
            <AlertTriangle size={16} /> {limitNotice}
          </div>
        )}

        {rateMismatch && (
          <div className="inline-alert red">
            <AlertTriangle size={16} /> ERR-05: Todos los stems de una misma canción deben compartir la
            misma frecuencia de muestreo (detectadas: {validRates.map(formatRate).join(" y ")}).
          </div>
        )}

        <div className="sample-files">
          {files.map((file) => {
            const hasRateConflict = file.valid && rateMismatch && file.sampleRate !== baseRate;
            return (
              <div
                key={file.id}
                className={`import-file-row ${!file.valid || hasRateConflict ? "invalid" : ""}`}
              >
                <FileAudio size={20} />
                <div className="import-file-info">
                  <strong>{file.fileName}</strong>
                  <span>
                    PCM · {file.bits}-bit · {formatRate(file.sampleRate)} ·{" "}
                    {file.channels === 2 ? "Estéreo" : "Mono"}
                  </span>
                  {file.valid && file.channels === 2 && (
                    <span className="downmix-chip">Se convertirá a Mono: 0.5(L+R)</span>
                  )}
                  {!file.valid && <span className="error-text">{file.error}</span>}
                  {hasRateConflict && (
                    <span className="error-text">
                      Tasa {formatRate(file.sampleRate)} distinta a {formatRate(baseRate)}
                    </span>
                  )}
                </div>

                {file.valid && (
                  <button
                    type="button"
                    disabled={importing}
                    className={`click-radio ${file.isClick ? "active" : ""}`}
                    onClick={() => markAsClick(file.id)}
                    title="Marcar este archivo como Click Track (máx. 1)"
                  >
                    {file.isClick ? "CLICK ✓" : "Marcar Click"}
                  </button>
                )}

                {file.valid && !hasRateConflict ? (
                  <Check size={17} className="valid" />
                ) : (
                  <AlertTriangle size={17} className="invalid-icon" />
                )}

                <button
                  type="button"
                  className="icon-button small-icon"
                  disabled={importing}
                  aria-label={`Quitar ${file.fileName}`}
                  onClick={() => removeFile(file.id)}
                >
                  <X size={16} />
                </button>
              </div>
            );
          })}
        </div>

        <div className="info-note">
          <ShieldCheck size={20} />
          <p>
            Los archivos originales en tu almacenamiento externo no serán modificados. La canción se
            guardará en almacenamiento privado local y solo se confirmará tras <code>Result.Success</code>{" "}
            (<code>COMMITTED</code>).
          </p>
        </div>

        {importing && (
          <div className="import-progress">
            <span>Importando, normalizando a mono y validando integridad... {progress}%</span>
            <div className="progress">
              <i style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        <div className="modal-actions">
          <span>
            {files.length} / 6 archivos · {rateMismatch ? "Tasa inconsistente" : formatRate(baseRate)}
          </span>
          <div>
            <button type="button" className="button ghost" disabled={importing} onClick={onClose}>
              Cancelar
            </button>
            <button type="button" className="button primary" disabled={!canSave} onClick={startImport}>
              {importing ? "Guardando..." : "Importar y guardar canción"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
