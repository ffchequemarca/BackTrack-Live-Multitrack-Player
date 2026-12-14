import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BatteryCharging,
  Check,
  ChevronDown,
  CircleStop,
  Clock3,
  Disc3,
  FileAudio,
  Gauge,
  Headphones,
  Import,
  Library,
  ListMusic,
  Lock,
  Menu,
  Mic2,
  MoreVertical,
  Music2,
  Pause,
  Play,
  Plus,
  Radio,
  Route,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Unlock,
  Usb,
  Volume2,
  VolumeX,
  Waves,
  X,
  Zap,
} from "lucide-react";
import "./styles.css";

const songs = [
  { id: 1, title: "Fuego en la Ciudad", stems: 6, rate: "48 kHz", duration: "04:18", genre: "Show principal", color: "#ff7043" },
  { id: 2, title: "Medianoche", stems: 5, rate: "48 kHz", duration: "03:42", genre: "Show principal", color: "#a78bfa" },
  { id: 3, title: "Sin Mirar Atrás", stems: 6, rate: "48 kHz", duration: "04:06", genre: "Show principal", color: "#22c55e" },
  { id: 4, title: "Último Tren", stems: 4, rate: "44.1 kHz", duration: "03:35", genre: "Acústico", color: "#38bdf8" },
];

const initialChannels = [
  { name: "Backing Vox", short: "BV", src: -2, send: -1, color: "#fb7185", peak: 76 },
  { name: "Synths", short: "SY", src: -4, send: -3, color: "#a78bfa", peak: 62 },
  { name: "Bass", short: "BS", src: -1, send: -2, color: "#38bdf8", peak: 83 },
  { name: "Percusión", short: "PC", src: -3, send: -4, color: "#f59e0b", peak: 68 },
  { name: "FX", short: "FX", src: -7, send: -6, color: "#34d399", peak: 48 },
  { name: "Click Track", short: "CK", src: 0, send: -5, color: "#f97316", peak: 90, click: true },
];

const navItems = [
  { id: "library", label: "Biblioteca", icon: Library },
  { id: "setlists", label: "Setlists", icon: ListMusic },
  { id: "mixer", label: "Mezclador", icon: SlidersHorizontal },
  { id: "audio", label: "Audio / USB", icon: Usb },
];

function App() {
  const [screen, setScreen] = useState("library");
  const [selectedSong, setSelectedSong] = useState(songs[0]);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [stageMode, setStageMode] = useState(false);
  const [touchLock, setTouchLock] = useState(false);
  const [keepAwake, setKeepAwake] = useState(true);
  const [clickMuted, setClickMuted] = useState(false);
  const [channels, setChannels] = useState(initialChannels);
  const [activeBus, setActiveBus] = useState("MONITOR");
  const [importOpen, setImportOpen] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setSeconds((value) => (value >= 258 ? 0 : value + 1)), 1000);
    return () => clearInterval(timer);
  }, [playing]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2400);
    return () => clearTimeout(timer);
  }, [toast]);

  const transportState = playing ? "PLAYING" : paused ? "PAUSED" : "READY";
  const formatTime = (value) => `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

  function togglePlay() {
    if (playing) {
      setPlaying(false);
      setPaused(true);
    } else {
      setPlaying(true);
      setPaused(false);
    }
  }

  function stop() {
    setPlaying(false);
    setPaused(false);
    setSeconds(0);
  }

  function updateChannel(index, key, value) {
    setChannels((current) => current.map((channel, i) => (i === index ? { ...channel, [key]: value } : channel)));
  }

  function loadSong(song) {
    setSelectedSong(song);
    stop();
    setToast(`${song.title} cargada y lista`);
    setScreen("mixer");
  }

  if (stageMode) {
    return (
      <StageMode
        song={selectedSong}
        channels={channels}
        playing={playing}
        paused={paused}
        seconds={seconds}
        state={transportState}
        clickMuted={clickMuted}
        touchLock={touchLock}
        keepAwake={keepAwake}
        onPlay={togglePlay}
        onStop={stop}
        onClickMute={() => setClickMuted((value) => !value)}
        onTouchLock={() => setTouchLock((value) => !value)}
        onKeepAwake={() => setKeepAwake((value) => !value)}
        onExit={() => {
          setStageMode(false);
          setTouchLock(false);
        }}
        onChannel={(index, value) => updateChannel(index, "send", value)}
        formatTime={formatTime}
      />
    );
  }

  return (
    <div className="app-shell">
      <aside className="side-rail">
        <Brand compact />
        <nav className="desktop-nav" aria-label="Navegación principal">
          {navItems.map((item) => (
            <NavButton key={item.id} item={item} active={screen === item.id} onClick={() => setScreen(item.id)} />
          ))}
        </nav>
        <div className="rail-foot">
          <button className="icon-button" aria-label="Ajustes"><Settings2 size={20} /></button>
          <span>v0.1 prototipo</span>
        </div>
      </aside>

      <main className="main-shell">
        <TopBar screen={screen} />
        <div className="page-content">
          {screen === "library" && <LibraryScreen onImport={() => setImportOpen(true)} onLoad={loadSong} />}
          {screen === "setlists" && <SetlistsScreen onOpenMixer={() => setScreen("mixer")} />}
          {screen === "mixer" && (
            <MixerScreen
              song={selectedSong}
              channels={channels}
              playing={playing}
              paused={paused}
              seconds={seconds}
              state={transportState}
              activeBus={activeBus}
              clickMuted={clickMuted}
              onBus={setActiveBus}
              onPlay={togglePlay}
              onStop={stop}
              onStage={() => setStageMode(true)}
              onChannel={updateChannel}
              onClickMute={() => setClickMuted((value) => !value)}
              formatTime={formatTime}
            />
          )}
          {screen === "audio" && <AudioScreen onToast={setToast} />}
        </div>
      </main>

      <nav className="mobile-nav" aria-label="Navegación principal">
        {navItems.map((item) => <NavButton key={item.id} item={item} active={screen === item.id} onClick={() => setScreen(item.id)} />)}
      </nav>

      {importOpen && <ImportModal onClose={() => setImportOpen(false)} onDone={() => { setImportOpen(false); setToast("Canción importada en almacenamiento local"); }} />}
      {toast && <div className="toast"><Check size={18} /> {toast}</div>}
    </div>
  );
}

function Brand({ compact = false }) {
  return (
    <div className={`brand ${compact ? "brand-compact" : ""}`}>
      <div className="brand-mark"><Waves size={22} /></div>
      <div><strong>BackTrack</strong><span>LIVE</span></div>
    </div>
  );
}

function NavButton({ item, active, onClick }) {
  const Icon = item.icon;
  return <button className={`nav-button ${active ? "active" : ""}`} onClick={onClick}><Icon size={21} strokeWidth={active ? 2.5 : 2} /><span>{item.label}</span></button>;
}

function TopBar({ screen }) {
  const titles = { library: "Biblioteca", setlists: "Setlists", mixer: "Mezclador", audio: "Audio y dispositivo" };
  return (
    <header className="top-bar">
      <div className="mobile-brand"><Brand /></div>
      <div className="page-title"><span>BackTrack Live</span><strong>{titles[screen]}</strong></div>
      <div className="system-status">
        <span className="status-chip success"><Usb size={15} /> UMC22</span>
        <span className="status-chip"><Gauge size={15} /> 48 kHz · 64 fr</span>
        <span className="status-chip dim"><Activity size={15} /> XRUN 0</span>
      </div>
    </header>
  );
}

function LibraryScreen({ onImport, onLoad }) {
  const [query, setQuery] = useState("");
  const filtered = songs.filter((song) => song.title.toLowerCase().includes(query.toLowerCase()));
  return (
    <section className="page library-page">
      <div className="page-heading">
        <div><p className="eyebrow">REPERTORIO LOCAL</p><h1>Tu música, lista para el escenario.</h1><p>{songs.length} canciones · 21 stems · Sincronización offline</p></div>
        <button className="button primary" onClick={onImport}><Plus size={19} /> Importar canción</button>
      </div>
      <div className="library-toolbar">
        <label className="search-box"><Search size={19} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar en la biblioteca" /></label>
        <button className="filter-button"><SlidersHorizontal size={18} /> Todos <ChevronDown size={16} /></button>
      </div>
      <div className="section-label"><span>CANCIONES</span><span>{filtered.length} elementos</span></div>
      <div className="song-grid">
        {filtered.map((song, index) => (
          <article className="song-card" key={song.id}>
            <div className="song-art" style={{ "--song-accent": song.color }}>
              <div className="wave-bars">{[4, 7, 11, 8, 14, 10, 6, 12, 8, 5, 9, 4].map((h, i) => <i key={i} style={{ height: `${h * 2}px` }} />)}</div>
              <span>{String(index + 1).padStart(2, "0")}</span>
            </div>
            <div className="song-info"><div className="song-title-row"><h3>{song.title}</h3><button className="icon-button"><MoreVertical size={19} /></button></div><p>{song.genre}</p></div>
            <div className="song-meta"><span><Disc3 size={15} /> {song.stems} stems</span><span>{song.rate}</span><span><Clock3 size={15} /> {song.duration}</span></div>
            <div className="song-footer"><span className="integrity"><ShieldCheck size={16} /> Integridad OK</span><button className="button subtle" onClick={() => onLoad(song)}>Cargar <ArrowRight size={16} /></button></div>
          </article>
        ))}
      </div>
    </section>
  );
}

function SetlistsScreen({ onOpenMixer }) {
  const [active, setActive] = useState("Show Viernes");
  const lists = [
    { name: "Show Viernes", count: 12, duration: "48 min", updated: "Hoy", permanent: true },
    { name: "Boda · Set completo", count: 18, duration: "1 h 14 min", updated: "Ayer", permanent: true },
    { name: "Ensayo acústico", count: 7, duration: "31 min", updated: "12 dic", permanent: true },
  ];
  return (
    <section className="page">
      <div className="page-heading">
        <div><p className="eyebrow">ORDEN DE REPRODUCCIÓN</p><h1>Setlists</h1><p>Prepara cada show y activa un repertorio antes de tocar.</p></div>
        <button className="button primary"><Plus size={19} /> Nuevo setlist</button>
      </div>
      <article className="temporary-card">
        <div className="temporary-icon"><Zap size={24} /></div>
        <div><div className="badge amber">TEMPORAL · ESTA SESIÓN</div><h3>Setlist rápido</h3><p>3 canciones · Se descartará al cerrar la aplicación</p></div>
        <div className="temporary-actions"><button className="button ghost">Editar</button><button className="button subtle">Activar</button></div>
      </article>
      <div className="section-label"><span>PERMANENTES</span><span>{lists.length} setlists</span></div>
      <div className="setlist-list">
        {lists.map((list, index) => (
          <article className={`setlist-row ${active === list.name ? "active" : ""}`} key={list.name}>
            <div className="setlist-index">{String(index + 1).padStart(2, "0")}</div>
            <div className="setlist-main"><div className="setlist-name"><h3>{list.name}</h3>{active === list.name && <span className="badge green">ACTIVO</span>}</div><p>{list.count} canciones · {list.duration} · Actualizado {list.updated}</p></div>
            <div className="mini-track"><i /><i /><i /><i /><i /></div>
            {active === list.name ? <button className="button primary" onClick={onOpenMixer}><Play size={17} /> Abrir show</button> : <button className="button ghost" onClick={() => setActive(list.name)}>Activar</button>}
            <button className="icon-button"><MoreVertical size={20} /></button>
          </article>
        ))}
      </div>
    </section>
  );
}

function MixerScreen({ song, channels, playing, paused, seconds, state, activeBus, clickMuted, onBus, onPlay, onStop, onStage, onChannel, onClickMute, formatTime }) {
  return (
    <section className="page mixer-page">
      <div className="session-strip">
        <div className="session-info"><span>SETLIST ACTIVO</span><strong>Show Viernes</strong><small>03 / 12 canciones</small></div>
        <button className="button ghost"><Music2 size={18} /> Cambiar canción</button>
        <button className="button stage-button" onClick={onStage}><Zap size={18} /> Modo escenario</button>
      </div>
      <div className="transport-card">
        <div className="now-playing">
          <div className="playing-art"><Waves size={26} /></div>
          <div><div className="state-line"><span className={`state-dot ${playing ? "live" : ""}`} /> {state}</div><h2>{song.title}</h2><p>Show Viernes · Canción 03 de 12</p></div>
        </div>
        <div className="transport-time"><strong>{formatTime(seconds)}</strong><span>/ {song.duration}</span><div className="progress"><i style={{ width: `${Math.min(100, seconds / 2.58)}%` }} /></div></div>
        <div className="transport-controls">
          <button className="transport secondary" disabled={playing} aria-label="Anterior"><ArrowLeft size={21} /></button>
          <button className="transport play" onClick={onPlay} aria-label={playing ? "Pausar" : "Reproducir"}>{playing ? <Pause /> : <Play fill="currentColor" />}</button>
          <button className="transport stop" onClick={onStop} aria-label="Detener"><CircleStop size={24} /></button>
          <button className="transport secondary" disabled={playing} aria-label="Siguiente"><ArrowRight size={21} /></button>
        </div>
      </div>
      <div className="mixer-head">
        <div className="bus-tabs">
          {["FOH 1", "MONITOR"].map((bus) => <button key={bus} className={activeBus === bus ? "active" : ""} onClick={() => onBus(bus)}>{bus === "MONITOR" && <Headphones size={17} />}{bus} <small>{bus === "FOH 1" ? "OUT 1" : "OUT 2"}</small></button>)}
        </div>
        <OutputMeter playing={playing} />
      </div>
      <div className="channel-scroller">
        <div className="channels">
          {channels.map((channel, index) => <ChannelStrip key={channel.name} channel={channel} index={index} bus={activeBus} clickMuted={clickMuted} onChannel={onChannel} onClickMute={onClickMute} playing={playing} />)}
          {activeBus === "MONITOR" && <InputStrip />}
        </div>
      </div>
    </section>
  );
}

function ChannelStrip({ channel, index, bus, clickMuted, onChannel, onClickMute, playing }) {
  const [sourceMute, setSourceMute] = useState(false);
  const [monitorMute, setMonitorMute] = useState(false);
  const [solo, setSolo] = useState(false);
  const fohLocked = channel.click && bus === "FOH 1";
  return (
    <div className={`channel-strip ${sourceMute ? "muted" : ""}`}>
      <div className="channel-top" style={{ "--channel": channel.color }}><span>{channel.short}</span><div><strong>{channel.name}</strong><small>{channel.click ? "CLICK · SOLO-SAFE" : "STEM MONO"}</small></div></div>
      <div className="meter-vertical"><i style={{ height: `${playing && !sourceMute ? channel.peak : 8}%`, background: channel.color }} /><b /></div>
      <VerticalFader label="SRC" value={channel.src} color={channel.color} onChange={(value) => onChannel(index, "src", value)} />
      <VerticalFader label={`→ ${bus === "MONITOR" ? "MON" : "FOH"}`} value={channel.send} color={channel.color} locked={fohLocked} onChange={(value) => onChannel(index, "send", value)} />
      <div className="channel-actions">
        {channel.click ? <button className={`mute-button wide ${clickMuted ? "active" : ""}`} onClick={onClickMute}><VolumeX size={16} /> CLICK</button> : <button className={`mute-button ${sourceMute ? "active" : ""}`} onClick={() => setSourceMute((value) => !value)}>MS</button>}
        {bus === "MONITOR" && !channel.click && <button className={`mute-button ${monitorMute ? "active" : ""}`} onClick={() => setMonitorMute((value) => !value)}>MM</button>}
        <button className={`solo-button ${solo ? "active" : ""}`} onClick={() => setSolo((value) => !value)}>S</button>
      </div>
    </div>
  );
}

function VerticalFader({ label, value, color, locked, onChange }) {
  return (
    <label className={`vertical-fader ${locked ? "locked" : ""}`}>
      <span>{label}</span>
      <div className="range-wrap">{locked ? <Lock size={18} /> : <input type="range" min="-18" max="6" step="1" value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ "--fader": color }} />}</div>
      <strong>{locked ? "LOCK" : `${value > 0 ? "+" : ""}${value} dB`}</strong>
    </label>
  );
}

function InputStrip() {
  const [muted, setMuted] = useState(false);
  const [gain, setGain] = useState(-3);
  return (
    <div className="channel-strip input-strip">
      <div className="channel-top"><span><Mic2 size={18} /></span><div><strong>Entrada física</strong><small>MONITOR EXCLUSIVO</small></div></div>
      <div className="meter-vertical"><i style={{ height: muted ? "6%" : "56%", background: "#38bdf8" }} /><b /></div>
      <VerticalFader label="INPUT" value={gain} color="#38bdf8" onChange={setGain} />
      <div className="input-note"><Lock size={14} /> Nunca se envía a FOH</div>
      <div className="channel-actions"><button className={`mute-button wide ${muted ? "active" : ""}`} onClick={() => setMuted((value) => !value)}><VolumeX size={16} /> INPUT</button></div>
    </div>
  );
}

function OutputMeter({ playing }) {
  return (
    <div className="output-meter"><span>PEAK</span><div><i style={{ width: playing ? "72%" : "14%" }} /><b /></div><strong>{playing ? "-8.2" : "-42.0"} dBFS</strong><span className="gr">GR 1.8 dB</span></div>
  );
}

function AudioScreen({ onToast }) {
  const [buffer, setBuffer] = useState("64");
  const checks = [
    { label: "Interfaz USB autorizada", detail: "Behringer UMC22 · 2 entradas / 2 salidas", done: true },
    { label: "Permiso de micrófono", detail: "Entrada física disponible para Monitor", done: true },
    { label: "Optimización de batería", detail: "BackTrack Live excluida en MIUI", done: true },
    { label: "Alimentación externa", detail: "Hub USB-C conectado y cargando", done: true },
  ];
  return (
    <section className="page">
      <div className="page-heading"><div><p className="eyebrow">PREPARACIÓN PRE-SHOW</p><h1>Audio y dispositivo</h1><p>Verifica la cadena completa antes de subir al escenario.</p></div><div className="ready-badge"><Check size={20} /> LISTO PARA TOCAR</div></div>
      <div className="audio-grid">
        <article className="panel device-panel">
          <div className="panel-title"><div><Usb size={20} /><span>INTERFAZ CONECTADA</span></div><span className="badge green">AUTORIZADA</span></div>
          <div className="device-visual"><div className="device-box"><div className="device-knobs"><i /><i /><i /><i /></div><strong>UMC22</strong><span>U-PHORIA</span></div><div><p>Behringer</p><h2>U-PHORIA UMC22</h2><span>USB Audio Class · Full duplex</span></div></div>
          <div className="device-stats"><div><span>Entradas</span><strong>2</strong></div><div><span>Salidas</span><strong>2</strong></div><div><span>Resolución</span><strong>24 bit</strong></div><div><span>Tasa</span><strong>48 kHz</strong></div></div>
        </article>
        <article className="panel config-panel">
          <div className="panel-title"><div><Settings2 size={20} /><span>CONFIGURACIÓN DE MOTOR</span></div><span className="saved-dot">Guardado</span></div>
          <label>Tasa de muestreo<select><option>48 kHz</option><option>44.1 kHz</option></select></label>
          <div className="buffer-control"><label>Tamaño de buffer</label><div>{["64", "128", "256"].map((value) => <button key={value} className={buffer === value ? "active" : ""} onClick={() => setBuffer(value)}>{value}<small>frames</small></button>)}</div></div>
          <div className={`latency-card ${buffer !== "64" ? "warning" : ""}`}><Activity size={23} /><div><span>Latencia estimada</span><strong>{buffer === "64" ? "6.6 ms" : buffer === "128" ? "10.6 ms" : "18.4 ms"}</strong></div><div className="badge green">{buffer === "64" ? "CERTIFICADA" : "SIN CERTIFICAR"}</div></div>
        </article>
      </div>
      <article className="panel checklist-panel">
        <div className="panel-title"><div><ShieldCheck size={20} /><span>CHECKLIST PRE-SHOW</span></div><span>4 / 4 completados</span></div>
        <div className="checklist">{checks.map((item) => <div className="check-row" key={item.label}><span className="check-icon"><Check size={17} /></span><div><strong>{item.label}</strong><p>{item.detail}</p></div><span className="badge green">OK</span></div>)}</div>
      </article>
      <div className="audio-actions"><button className="button ghost"><Activity size={18} /> Abrir diagnóstico</button><button className="button primary" onClick={() => onToast("Prueba de salidas completada: FOH y Monitor OK")}><Volume2 size={18} /> Probar salidas</button></div>
    </section>
  );
}

function StageMode({ song, channels, playing, seconds, state, clickMuted, touchLock, keepAwake, onPlay, onStop, onClickMute, onTouchLock, onKeepAwake, onExit, onChannel, formatTime }) {
  return (
    <main className="stage-mode">
      <header className="stage-header">
        <div className="stage-live"><span /><div><strong>MODO ESCENARIO</strong><small>CONTROLES SEGUROS ACTIVOS</small></div></div>
        <div className="stage-status"><span><Usb size={17} /> UMC22</span><span><Activity size={17} /> XRUN 0</span><button className={keepAwake ? "active" : ""} onClick={onKeepAwake}><Sun size={18} /> Pantalla fija</button><button onClick={onTouchLock}><Lock size={18} /> Bloquear</button><button className="exit-stage" onClick={onExit}><Unlock size={18} /> Salir</button></div>
      </header>
      <section className="stage-body">
        <div className="stage-song">
          <p>AHORA SONANDO · 03 / 12</p>
          <h1>{song.title}</h1>
          <div className="stage-state"><span className={playing ? "playing" : ""}>{state}</span><strong>{formatTime(seconds)}</strong><small>/ {song.duration}</small></div>
          <div className="stage-progress"><i style={{ width: `${Math.min(100, seconds / 2.58)}%` }} /></div>
          <p className="next-song">SIGUIENTE <strong>04 — Último Tren</strong> <span>Inicio manual</span></p>
        </div>
        <div className="stage-transport">
          <button className="stage-skip" disabled={playing}><ArrowLeft /> ANTERIOR</button>
          <button className={`stage-play ${playing ? "pause" : ""}`} onClick={onPlay}>{playing ? <Pause size={38} fill="currentColor" /> : <Play size={38} fill="currentColor" />}<span>{playing ? "PAUSA" : "PLAY"}</span></button>
          <button className="stage-stop" onClick={onStop}><CircleStop size={34} /><span>STOP</span></button>
          <button className="stage-skip" disabled={playing}>SIGUIENTE <ArrowRight /></button>
        </div>
        <div className="stage-controls">
          <div className="stage-monitor">
            <div className="stage-section-title"><div><Headphones /><span><strong>MEZCLA MONITOR</strong><small>Los cambios no alteran FOH</small></span></div><span className="saving">● Guardado automático</span></div>
            <div className="stage-faders">
              {channels.map((channel, index) => <StageFader key={channel.name} channel={channel} value={channel.send} onChange={(value) => onChannel(index, value)} />)}
            </div>
          </div>
          <button className={`click-control ${clickMuted ? "muted" : ""}`} onClick={onClickMute}><span><VolumeX size={31} /></span><div><small>CLICK TRACK</small><strong>{clickMuted ? "MUTE ACTIVO" : "MUTE CLICK"}</strong><p>Solo-Safe · Solo Monitor</p></div></button>
        </div>
        <div className="stage-meters">{["FOH 1", "MONITOR"].map((name, index) => <div className="stage-meter" key={name}><strong>{name}</strong><div><i style={{ width: playing ? `${index ? 78 : 68}%` : "8%" }} /><b /></div><span>{playing ? (index ? "-7.4" : "-9.2") : "-∞"} dBFS</span><small>GR {playing ? "1.8" : "0.0"} dB</small></div>)}</div>
      </section>
      {touchLock && <div className="touch-overlay"><Lock size={42} /><h2>Pantalla bloqueada</h2><p>Los controles están protegidos contra toques accidentales.</p><button onClick={onTouchLock}><Unlock size={20} /> Mantener para desbloquear</button></div>}
    </main>
  );
}

function StageFader({ channel, value, onChange }) {
  const [muted, setMuted] = useState(false);
  return (
    <div className={`stage-fader ${muted ? "muted" : ""}`}><div className="stage-channel-dot" style={{ background: channel.color }} /> <strong>{channel.short}</strong><input type="range" min="-18" max="6" value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ "--fader": channel.color }} /><span>{value} dB</span><button onClick={() => setMuted((v) => !v)}>MM</button></div>
  );
}

function ImportModal({ onClose, onDone }) {
  const [name, setName] = useState("");
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head"><div><p className="eyebrow">NUEVA CANCIÓN</p><h2>Importar stems</h2></div><button className="icon-button" onClick={onClose}><X /></button></div>
        <label className="field-label">Nombre de la canción<input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Apertura del show" /></label>
        <button className="drop-zone"><Import size={28} /><strong>Seleccionar archivos WAV</strong><span>1–6 archivos · PCM 16/24-bit · 44.1 o 48 kHz</span></button>
        <div className="sample-files">
          {[["backing_vox.wav", "24-bit · 48 kHz · Mono"], ["synths.wav", "24-bit · 48 kHz · Estéreo"], ["click.wav", "16-bit · 48 kHz · Mono"]].map(([file, meta], index) => <div key={file}><FileAudio size={20} /><div><strong>{file}</strong><span>{meta}</span></div>{index === 2 ? <span className="badge amber">CLICK</span> : <Check size={18} className="valid" />}</div>)}
        </div>
        <div className="info-note"><ShieldCheck size={20} /><p>Los originales no se modificarán. Los archivos se copiarán al almacenamiento privado y los estéreo se convertirán a mono.</p></div>
        <div className="modal-actions"><span>3 / 6 archivos</span><div><button className="button ghost" onClick={onClose}>Cancelar</button><button className="button primary" disabled={!name} onClick={onDone}>Importar y guardar</button></div></div>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
