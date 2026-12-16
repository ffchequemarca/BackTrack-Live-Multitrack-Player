import React, { useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Edit3,
  MoreVertical,
  Play,
  Plus,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { formatRate, formatTime } from "../data/initialState";

export function SetlistsScreen({
  songs,
  setlists,
  tempSetlist,
  activeSetlistId,
  onActivateSetlist,
  onCreatePermanent,
  onCreateOrEditTemp,
  onDiscardTemp,
  onEditSetlist,
  onRenamePermanent,
  onDeletePermanent,
  onOpenMixer,
}) {
  const [menuId, setMenuId] = useState(null);
  const [newNameOpen, setNewNameOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameValue, setRenameValue] = useState("");

  function getDurationLabel(songIds) {
    const totalSec = songIds.reduce((acc, id) => {
      const s = songs.find((x) => x.id === id);
      return acc + (s ? s.durationSec : 0);
    }, 0);
    const mins = Math.round(totalSec / 60);
    if (mins >= 60) return `${Math.floor(mins / 60)} h ${mins % 60} min`;
    return `${mins} min`;
  }

  function handleCreate() {
    if (!newName.trim()) return;
    onCreatePermanent(newName.trim());
    setNewName("");
    setNewNameOpen(false);
  }

  function handleRename() {
    if (!renameTarget || !renameValue.trim()) return;
    onRenamePermanent(renameTarget.id, renameValue.trim());
    setRenameTarget(null);
    setRenameValue("");
  }

  return (
    <section className="page" onClick={() => menuId && setMenuId(null)}>
      <div className="page-heading">
        <div>
          <p className="eyebrow">UI-03 · ORDEN DE REPRODUCCIÓN</p>
          <h1>Setlists</h1>
          <p>Administra repertorios permanentes o arma una sesión temporal rápida sin alterar la biblioteca.</p>
        </div>
        <div className="heading-actions">
          <button type="button" className="button ghost" onClick={onCreateOrEditTemp}>
            <Zap size={17} /> {tempSetlist ? "Editar Temporal" : "+ Temporal"}
          </button>
          <button type="button" className="button primary" onClick={() => setNewNameOpen(true)}>
            <Plus size={19} /> + Permanente
          </button>
        </div>
      </div>

      {/* Sección 1: Setlist Temporal (Volátil) */}
      <div className="section-label">
        <span>SESIÓN TEMPORAL (VOLÁTIL EN RAM)</span>
        <span>Sin conversión a permanente en v1.0</span>
      </div>

      {tempSetlist ? (
        <article className={`temporary-card ${activeSetlistId === tempSetlist.id ? "active-temp" : ""}`}>
          <div className="temporary-icon">
            <Zap size={24} />
          </div>
          <div className="temporary-copy">
            <div className="badge-row">
              <span className="badge amber">TEMPORAL · SOLO ESTA SESIÓN (SE DESCARTA AL CERRAR)</span>
              {activeSetlistId === tempSetlist.id && <span className="badge green">ACTIVO</span>}
            </div>
            <h3>{tempSetlist.name}</h3>
            <p>
              {tempSetlist.songIds.length} canciones · {getDurationLabel(tempSetlist.songIds)} ·
              Referencias dinámicas a Biblioteca
            </p>
          </div>
          <div className="temporary-actions">
            <button type="button" className="button ghost" onClick={() => onEditSetlist(tempSetlist.id)}>
              Editar
            </button>
            {activeSetlistId === tempSetlist.id ? (
              <button type="button" className="button primary" onClick={onOpenMixer}>
                <Play size={16} /> Abrir show
              </button>
            ) : (
              <button
                type="button"
                className="button subtle"
                onClick={() => onActivateSetlist(tempSetlist.id)}
              >
                Activar
              </button>
            )}
            <button type="button" className="button ghost danger-outline" onClick={onDiscardTemp}>
              Descartar
            </button>
          </div>
        </article>
      ) : (
        <article className="temporary-card empty-temp">
          <div className="temporary-icon">
            <Zap size={24} />
          </div>
          <div className="temporary-copy">
            <span className="badge amber">TEMPORAL · VOLÁTIL</span>
            <h3>Sin setlist temporal activo</h3>
            <p>Crea una lista rápida para un evento puntual; se descartará automáticamente al cerrar la app.</p>
          </div>
          <div className="temporary-actions">
            <button type="button" className="button subtle" onClick={onCreateOrEditTemp}>
              <Plus size={16} /> Crear setlist temporal
            </button>
          </div>
        </article>
      )}

      {/* Sección 2: Setlists Permanentes */}
      <div className="section-label">
        <span>SETLISTS PERMANENTES</span>
        <span>{setlists.length} setlists</span>
      </div>

      <div className="setlist-list">
        {setlists.map((list, index) => {
          const isActive = activeSetlistId === list.id;
          return (
            <article className={`setlist-row ${isActive ? "active" : ""}`} key={list.id}>
              <div className="setlist-index">{String(index + 1).padStart(2, "0")}</div>
              <div className="setlist-main">
                <div className="setlist-name">
                  <h3>{list.name}</h3>
                  <span className="badge cyan">PERMANENTE</span>
                  {isActive && <span className="badge green">ACTIVO</span>}
                </div>
                <p>
                  {list.songIds.length} canciones · {getDurationLabel(list.songIds)} · Actualizado{" "}
                  {list.updatedAt}
                </p>
              </div>
              <div className="mini-track" aria-hidden="true">
                {Array.from({ length: 5 }).map((_, i) => (
                  <i key={i} className={i < list.songIds.length ? "filled" : ""} />
                ))}
              </div>
              {isActive ? (
                <button type="button" className="button primary" onClick={onOpenMixer}>
                  <Play size={16} /> Abrir show
                </button>
              ) : (
                <button
                  type="button"
                  className="button ghost"
                  onClick={() => onActivateSetlist(list.id)}
                >
                  Activar
                </button>
              )}
              <div className="menu-anchor" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Opciones de ${list.name}`}
                  onClick={() => setMenuId(menuId === list.id ? null : list.id)}
                >
                  <MoreVertical size={20} />
                </button>
                {menuId === list.id && (
                  <div className="dropdown-menu">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuId(null);
                        onEditSetlist(list.id);
                      }}
                    >
                      <Edit3 size={15} /> Editar orden / canciones (UI-04)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuId(null);
                        setRenameTarget(list);
                        setRenameValue(list.name);
                      }}
                    >
                      <Edit3 size={15} /> Renombrar
                    </button>
                    <button
                      type="button"
                      className="danger-item"
                      onClick={() => {
                        setMenuId(null);
                        onDeletePermanent(list.id);
                      }}
                    >
                      <Trash2 size={15} /> Eliminar (canciones siguen en Biblioteca)
                    </button>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {newNameOpen && (
        <div className="modal-backdrop" onMouseDown={() => setNewNameOpen(false)}>
          <div className="modal compact-modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">API-03 · SETLIST PERMANENTE</p>
                <h2>Nuevo setlist permanente</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setNewNameOpen(false)}>
                <X />
              </button>
            </div>
            <label className="field-label">
              Nombre del setlist
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreate()}
                placeholder="Ej. Festival de Verano"
              />
            </label>
            <div className="modal-actions">
              <span>Persistido en Room/SQLite</span>
              <div>
                <button type="button" className="button ghost" onClick={() => setNewNameOpen(false)}>
                  Cancelar
                </button>
                <button type="button" className="button primary" disabled={!newName.trim()} onClick={handleCreate}>
                  Crear y editar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {renameTarget && (
        <div className="modal-backdrop" onMouseDown={() => setRenameTarget(null)}>
          <div className="modal compact-modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">RENOMBRAR SETLIST</p>
                <h2>{renameTarget.name}</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setRenameTarget(null)}>
                <X />
              </button>
            </div>
            <label className="field-label">
              Nuevo nombre
              <input
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleRename()}
              />
            </label>
            <div className="modal-actions">
              <span>Las canciones no se modifican</span>
              <div>
                <button type="button" className="button ghost" onClick={() => setRenameTarget(null)}>
                  Cancelar
                </button>
                <button type="button" className="button primary" disabled={!renameValue.trim()} onClick={handleRename}>
                  Guardar nombre
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export function SetlistEditorScreen({ setlist, songs, onBack, onSaveSetlist }) {
  const [name, setName] = useState(setlist.name);
  const [songIds, setSongIds] = useState(setlist.songIds);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [picked, setPicked] = useState([]);
  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved

  function persist(nextName, nextIds) {
    setSaveState("saving");
    setTimeout(() => {
      onSaveSetlist(setlist.id, nextName, nextIds);
      setSaveState("saved");
    }, 240);
  }

  function moveSong(index, dir) {
    const target = index + dir;
    if (target < 0 || target >= songIds.length) return;
    const copy = [...songIds];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setSongIds(copy);
    persist(name, copy);
  }

  function removeAt(index) {
    const copy = songIds.filter((_, i) => i !== index);
    setSongIds(copy);
    persist(name, copy);
  }

  function confirmAddSongs() {
    if (picked.length === 0) {
      setPickerOpen(false);
      return;
    }
    const nextIds = [...songIds, ...picked];
    setSongIds(nextIds);
    setPicked([]);
    setPickerOpen(false);
    persist(name, nextIds);
  }

  function togglePick(id) {
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <section className="page">
      <div className="subscreen-head">
        <button type="button" className="button ghost" onClick={onBack}>
          <ArrowLeft size={17} /> Volver a Setlists
        </button>
        <div className="subscreen-title">
          <div className="badge-row">
            <span className="eyebrow">UI-04 · EDITOR DE SETLIST</span>
            {setlist.isTemporary ? (
              <span className="badge amber">TEMPORAL — VOLÁTIL (RAM)</span>
            ) : (
              <span className="badge cyan">PERMANENTE</span>
            )}
            {!setlist.isTemporary && saveState === "saving" && (
              <span className="save-pill">Guardando...</span>
            )}
            {!setlist.isTemporary && saveState === "saved" && (
              <span className="save-pill ok">
                <Check size={13} /> Guardado
              </span>
            )}
          </div>
          {setlist.isTemporary ? (
            <h1>Setlist Temporal</h1>
          ) : (
            <input
              className="inline-title-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => name.trim() && persist(name.trim(), songIds)}
              aria-label="Nombre del setlist permanente"
            />
          )}
        </div>
        <button type="button" className="button primary" onClick={() => setPickerOpen(true)}>
          <Plus size={18} /> Agregar desde Biblioteca
        </button>
      </div>

      {setlist.isTemporary && (
        <div className="info-note spaced-note">
          <Zap size={18} />
          <p>
            Este setlist opera solo en RAM para la sesión actual y referencia dinámicamente las canciones de
            la Biblioteca. En v1.0 no se convierte a permanente.
          </p>
        </div>
      )}

      <div className="section-label">
        <span>ORDEN DE CANCIONES (ACCESIBLE ↑ / ↓)</span>
        <span>{songIds.length} canciones</span>
      </div>

      {songIds.length === 0 ? (
        <div className="empty-state">
          <h3>Este setlist no tiene canciones todavía</h3>
          <button type="button" className="button primary" onClick={() => setPickerOpen(true)}>
            <Plus size={17} /> Agregar canciones desde Biblioteca
          </button>
        </div>
      ) : (
        <div className="editor-list">
          {songIds.map((id, index) => {
            const song = songs.find((s) => s.id === id);
            if (!song) return null;
            return (
              <div className="editor-row" key={`${id}-${index}`}>
                <span className="editor-order">{String(index + 1).padStart(2, "0")}</span>
                <div className="editor-info">
                  <strong>{song.title}</strong>
                  <span>
                    {song.stems.length} stems · {formatRate(song.sampleRate)} ·{" "}
                    {formatTime(song.durationSec)}
                  </span>
                </div>
                <div className="reorder-buttons">
                  <button
                    type="button"
                    className="icon-button"
                    disabled={index === 0}
                    aria-label={`Subir ${song.title}`}
                    onClick={() => moveSong(index, -1)}
                  >
                    <ArrowUp size={17} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    disabled={index === songIds.length - 1}
                    aria-label={`Bajar ${song.title}`}
                    onClick={() => moveSong(index, 1)}
                  >
                    <ArrowDown size={17} />
                  </button>
                  <button
                    type="button"
                    className="icon-button danger-icon"
                    aria-label={`Quitar ${song.title} del setlist`}
                    title="Quitar del setlist (no borra de Biblioteca)"
                    onClick={() => removeAt(index)}
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {pickerOpen && (
        <div className="modal-backdrop" onMouseDown={() => setPickerOpen(false)}>
          <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">BIBLIOTECA LOCAL</p>
                <h2>Agregar canciones al setlist</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setPickerOpen(false)}>
                <X />
              </button>
            </div>
            <div className="picker-list">
              {songs.map((song) => {
                const selected = picked.includes(song.id);
                return (
                  <button
                    type="button"
                    key={song.id}
                    className={`picker-row ${selected ? "selected" : ""}`}
                    onClick={() => togglePick(song.id)}
                  >
                    <span className="picker-check">{selected && <Check size={15} />}</span>
                    <div>
                      <strong>{song.title}</strong>
                      <span>
                        {song.stems.length} stems · {formatRate(song.sampleRate)} ·{" "}
                        {formatTime(song.durationSec)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="modal-actions">
              <span>{picked.length} seleccionada(s)</span>
              <div>
                <button type="button" className="button ghost" onClick={() => setPickerOpen(false)}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="button primary"
                  disabled={picked.length === 0}
                  onClick={confirmAddSongs}
                >
                  Agregar seleccionadas
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
