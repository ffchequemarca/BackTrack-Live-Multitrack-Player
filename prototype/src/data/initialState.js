export const NEG_INF_DB = -60;
export const MIN_AUDIBLE_DB = -48;
export const MAX_GAIN_DB = 6;

export const HARDWARE_PROFILES = {
  UMC22: {
    id: "UMC22",
    brand: "Behringer",
    model: "U-PHORIA UMC22",
    shortName: "UMC22",
    inputs: 2,
    outputs: 2,
    resolution: "24-bit",
    supportedRates: [44100, 48000],
    certifiedBuffers: [64],
    od01Conditioned: false,
    buses: ["FOH_1", "MONITOR"],
  },
  UMC404HD: {
    id: "UMC404HD",
    brand: "Behringer",
    model: "U-PHORIA UMC404HD",
    shortName: "UMC404HD",
    inputs: 4,
    outputs: 4,
    resolution: "24-bit",
    supportedRates: [44100, 48000],
    certifiedBuffers: [], // Condicionada a cierre del spike físico OD-01
    od01Conditioned: true,
    buses: ["FOH_1", "FOH_2", "FOH_3", "MONITOR"],
  },
};

export const BUS_META = {
  FOH_1: { id: "FOH_1", label: "FOH 1", short: "FOH 1", isMonitor: false, od01: false },
  FOH_2: { id: "FOH_2", label: "FOH 2", short: "FOH 2", isMonitor: false, od01: true },
  FOH_3: { id: "FOH_3", label: "FOH 3", short: "FOH 3", isMonitor: false, od01: true },
  MONITOR: { id: "MONITOR", label: "MONITOR", short: "MON", isMonitor: true, od01: false },
};

export function formatDb(value) {
  if (value === null || value === undefined || value <= NEG_INF_DB) {
    return "-∞";
  }
  const rounded = Math.round(value * 10) / 10;
  const fixed = rounded.toFixed(1);
  return `${rounded > 0 ? "+" : ""}${fixed} dB`;
}

export function dbToLinear(value) {
  if (value === null || value === undefined || value <= NEG_INF_DB) return 0;
  return Math.pow(10, value / 20);
}

export function formatTime(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatRate(sampleRate) {
  return sampleRate === 44100 ? "44.1 kHz" : "48 kHz";
}

export function estimateLatencyMs(sampleRate, bufferFrames) {
  const burstMs = (bufferFrames / sampleRate) * 1000;
  // ADC (~0.8) + 1 in burst + DSP/lookahead (~1.0) + 2 out bursts + DAC (~0.8)
  const total = 0.8 + burstMs + 1.0 + burstMs * 2 + 0.8;
  return total.toFixed(1);
}

export function isCertifiedConfiguration(profileId, bufferFrames) {
  const profile = HARDWARE_PROFILES[profileId];
  if (!profile || profile.od01Conditioned) return false;
  return profile.certifiedBuffers.includes(bufferFrames);
}

function makeStem({
  id,
  name,
  short,
  color,
  isClick = false,
  bits = 24,
  originalChannels = "Mono",
  sourceGainDb = 0,
  isSourceMuted = false,
  foh1 = 0,
  foh2 = NEG_INF_DB,
  foh3 = NEG_INF_DB,
  mon = -2,
  monMuted = false,
  basePeak = 70,
}) {
  return {
    id,
    name,
    short,
    color,
    isClick,
    bits,
    originalChannels,
    sourceGainDb,
    isSourceMuted,
    sends: {
      FOH_1: { gainDb: isClick ? NEG_INF_DB : foh1 },
      FOH_2: { gainDb: isClick ? NEG_INF_DB : foh2 },
      FOH_3: { gainDb: isClick ? NEG_INF_DB : foh3 },
      MONITOR: { gainDb: mon, isMuted: monMuted },
    },
    basePeak,
  };
}

export function createInitialSongs() {
  return [
    {
      id: "song-1",
      title: "Fuego en la Ciudad",
      genre: "Show principal",
      color: "#950952",
      sampleRate: 48000,
      durationSec: 258,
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
      stems: [
        makeStem({ id: "s1-bv", name: "Backing Vox", short: "BV", color: "#950952", sourceGainDb: -2.0, foh1: -1.0, mon: -2.5, basePeak: 76 }),
        makeStem({ id: "s1-sy", name: "Synths", short: "SY", color: "#6b234d", originalChannels: "Estéreo → Mono", sourceGainDb: -4.0, foh1: -2.0, foh2: 0.0, mon: -4.0, basePeak: 64 }),
        makeStem({ id: "s1-bs", name: "Bass", short: "BS", color: "#005c69", sourceGainDb: -1.0, foh1: 0.0, foh3: 0.0, mon: -3.0, basePeak: 82 }),
        makeStem({ id: "s1-pc", name: "Percusión", short: "PC", color: "#155c38", originalChannels: "Estéreo → Mono", sourceGainDb: -3.0, foh1: -3.5, mon: -5.0, basePeak: 70 }),
        makeStem({ id: "s1-fx", name: "FX & Pads", short: "FX", color: "#3b5563", originalChannels: "Estéreo → Mono", sourceGainDb: -6.0, foh1: -5.0, mon: -8.0, basePeak: 50 }),
        makeStem({ id: "s1-ck", name: "Click Track", short: "CK", color: "#9e6b1b", isClick: true, bits: 16, sourceGainDb: 0.0, mon: -4.0, basePeak: 88 }),
      ],
    },
    {
      id: "song-2",
      title: "Medianoche",
      genre: "Show principal",
      color: "#5e0035",
      sampleRate: 48000,
      durationSec: 222,
      integrityOk: true,
      integrityError: null,
      configVersion: 1,
      busRoutes: { FOH_1: 1, FOH_2: null, FOH_3: null, MONITOR: 2 },
      selectedPhysicalInput: 1,
      inputGainDb: -2.0,
      inputMuted: false,
      isClickMuted: false,
      allowClickToExternalOutput: false,
      clickExternalBusId: null,
      stems: [
        makeStem({ id: "s2-bv", name: "Coros", short: "BV", color: "#950952", sourceGainDb: -1.5, foh1: -1.0, mon: -2.0, basePeak: 74 }),
        makeStem({ id: "s2-sy", name: "Keys / Rhodes", short: "KY", color: "#6b234d", originalChannels: "Estéreo → Mono", sourceGainDb: -2.5, foh1: -1.5, mon: -3.5, basePeak: 68 }),
        makeStem({ id: "s2-bs", name: "Synth Bass", short: "BS", color: "#005c69", sourceGainDb: 0.0, foh1: -1.0, mon: -3.0, basePeak: 80 }),
        makeStem({ id: "s2-pc", name: "Loops Perc", short: "PC", color: "#155c38", sourceGainDb: -3.0, foh1: -4.0, mon: -6.0, basePeak: 66 }),
        makeStem({ id: "s2-ck", name: "Click + Cues", short: "CK", color: "#9e6b1b", isClick: true, bits: 16, sourceGainDb: 0.0, mon: -3.0, basePeak: 86 }),
      ],
    },
    {
      id: "song-3",
      title: "Sin Mirar Atrás",
      genre: "Show principal",
      color: "#023618",
      sampleRate: 48000,
      durationSec: 246,
      integrityOk: true,
      integrityError: null,
      configVersion: 1,
      busRoutes: { FOH_1: 1, FOH_2: null, FOH_3: null, MONITOR: 2 },
      selectedPhysicalInput: 1,
      inputGainDb: -4.0,
      inputMuted: false,
      isClickMuted: false,
      allowClickToExternalOutput: false,
      clickExternalBusId: null,
      stems: [
        makeStem({ id: "s3-bv", name: "Backing Vox", short: "BV", color: "#950952", sourceGainDb: -2.0, foh1: 0.0, mon: -2.0, basePeak: 78 }),
        makeStem({ id: "s3-gt", name: "Guitarras Seq", short: "GT", color: "#5e0035", originalChannels: "Estéreo → Mono", sourceGainDb: -3.0, foh1: -2.0, mon: -5.0, basePeak: 72 }),
        makeStem({ id: "s3-sy", name: "Arp Synth", short: "SY", color: "#6b234d", sourceGainDb: -4.0, foh1: -3.0, mon: -4.5, basePeak: 63 }),
        makeStem({ id: "s3-bs", name: "Sub Bass", short: "BS", color: "#005c69", sourceGainDb: -1.0, foh1: -0.5, mon: -4.0, basePeak: 85 }),
        makeStem({ id: "s3-pc", name: "Shaker / Clap", short: "PC", color: "#155c38", sourceGainDb: -4.5, foh1: -4.0, mon: -6.0, basePeak: 60 }),
        makeStem({ id: "s3-ck", name: "Click Track", short: "CK", color: "#9e6b1b", isClick: true, bits: 16, sourceGainDb: 0.0, mon: -3.5, basePeak: 89 }),
      ],
    },
    {
      id: "song-4",
      title: "Último Tren",
      genre: "Acústico",
      color: "#005c69",
      sampleRate: 44100,
      durationSec: 215,
      integrityOk: true,
      integrityError: null,
      configVersion: 1,
      busRoutes: { FOH_1: 1, FOH_2: null, FOH_3: null, MONITOR: 2 },
      selectedPhysicalInput: 1,
      inputGainDb: -2.5,
      inputMuted: false,
      isClickMuted: false,
      allowClickToExternalOutput: false,
      clickExternalBusId: null,
      stems: [
        makeStem({ id: "s4-str", name: "Cuerdas", short: "ST", color: "#6b234d", originalChannels: "Estéreo → Mono", sourceGainDb: -2.0, foh1: -1.5, mon: -3.0, basePeak: 66 }),
        makeStem({ id: "s4-pn", name: "Piano", short: "PN", color: "#005c69", originalChannels: "Estéreo → Mono", sourceGainDb: -1.5, foh1: -1.0, mon: -2.5, basePeak: 74 }),
        makeStem({ id: "s4-bv", name: "Armonías", short: "BV", color: "#950952", sourceGainDb: -3.0, foh1: -2.0, mon: -3.5, basePeak: 69 }),
        makeStem({ id: "s4-ck", name: "Click Track", short: "CK", color: "#9e6b1b", isClick: true, bits: 16, sourceGainDb: 0.0, mon: -4.0, basePeak: 86 }),
      ],
    },
  ];
}

export function createInitialSetlists() {
  return [
    {
      id: "sl-perm-1",
      name: "Show Viernes",
      isTemporary: false,
      updatedAt: "Hoy",
      songIds: ["song-1", "song-2", "song-3", "song-4"],
    },
    {
      id: "sl-perm-2",
      name: "Boda · Set completo",
      isTemporary: false,
      updatedAt: "Ayer",
      songIds: ["song-3", "song-1", "song-2"],
    },
    {
      id: "sl-perm-3",
      name: "Ensayo acústico",
      isTemporary: false,
      updatedAt: "12 dic",
      songIds: ["song-4", "song-2"],
    },
  ];
}

export function createInitialTemporarySetlist() {
  return {
    id: "sl-temp",
    name: "Setlist Temporal",
    isTemporary: true,
    updatedAt: "Solo esta sesión",
    songIds: ["song-1", "song-3", "song-4"],
  };
}

export function createInitialLogs() {
  return [
    {
      id: "ev-3",
      seq: 3,
      monoMs: "00:00:04.210",
      level: "info",
      code: "SESSION_READY",
      message: "Sesión audio lista: UMC22 · 48 kHz · 64 frames (Unidad Certificada).",
    },
    {
      id: "ev-2",
      seq: 2,
      monoMs: "00:00:02.105",
      level: "info",
      code: "USB_AUTHORIZED",
      message: "Interfaz Behringer U-PHORIA UMC22 autorizada (2 IN / 2 OUT).",
    },
    {
      id: "ev-1",
      seq: 1,
      monoMs: "00:00:00.412",
      level: "info",
      code: "STARTUP_RECOVERY_OK",
      message: "ObserveStartupRecovery completado: 0 cuarentenas, 0 inconsistencias.",
    },
  ];
}
