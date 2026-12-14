# Backlog de Ingeniería y Plan de Entrega (MVP v1.0)

| Campo | Valor |
| :--- | :--- |
| **Project ID** | `BTL-MP-001` |
| **Proyecto** | BackTrack Live Multitrack Player *(nombre provisional)* |
| **Documento** | `07-backlog.md` — Backlog de Ingeniería y Plan de Entrega |
| **Versión** | `1.3` |
| **Estado de revisión** | Verificado por QA (`QA-01`..`QA-14` y `N-01`..`N-13` cerrados) |
| **Estado de aprobación** | **Aprobada formalmente — Línea base congelada** (`DEC-BL-BTL-MP-001-20261213`, `2026-12-13`, ver §6) |
| **Documentos base** | `01-vision-y-alcance.md` (`v1.12`) · `02-srs.md` (`v2.13`) · `03-arquitectura.md` (`v1.9`) · `04-riesgos-amenazas.md` (`v1.8`) · `05-contratos-api.md` (`v1.20`) · `06-wireframes-ui-ux.md` (`v1.16`) |
| **Estado de viabilidad** | `OD-01` abierto — todos los ítems específicos de 4 salidas (`UMC404HD`) están bloqueados por el gate `EP-00` (`BKL-001`); la entrega de `UMC22` (2 salidas) no queda bloqueada |
| **Fecha** | 13 de diciembre de 2026 |
| **Plataforma objetivo** | Android nativo (`minSdk 30`, `targetSdk 35`, `compileSdk 35`, Kotlin + C++17/20 vía JNI/NDK, 100% *offline*) |
| **Hardware de referencia** | Xiaomi Redmi 10 (MediaTek Helio G88, ARM64-v8a, 4 GB RAM, eMMC) + Behringer UMC22 / UMC404HD |
| **Responsable** | Product Owner / Equipo de Ingeniería |

---

## 1. Propósito, gobernanza y reglas del backlog

### 1.1 Propósito
Este documento traduce los requisitos normativos del paquete documental (`01` a `06`, indexados en [`docs/README.md`](./README.md)) en un **backlog ejecutable, priorizado y verificable** para construir y certificar **BackTrack Live Multitrack Player (v1.0 MVP)**.

### 1.2 Reglas de gobierno y priorización
1. **Respeto estricto al Gate `OD-01`:** Ningún ítem que comprometa soporte certificado de **4 salidas independientes (`UMC404HD`)** puede cerrarse como `Done` antes del acta formal de cierre de **`BKL-001` (Spike `OD-01`)**. La ruta de **`UMC22` (2 salidas)** avanza en paralelo sin bloqueo.
2. **Prioridades alineadas a la matriz `P × I` de `04-riesgos-amenazas.md` (`v1.8`):**
   - **P0 (Bloqueante / Ruta crítica):** Viabilidad `OD-01`, seguridad de tiempo real, aislamiento digital, protección `-6 dBFS`, desconexión USB segura `≤ 50 ms`, operación *offline* y estabilidad.
   - **P1 (Obligatorio MVP):** Ingesta WAV + Room v1 + journal/cuarentena durable, transporte, mezcla/ruteo 1:1, Foreground Service `targetSdk 35`, Modo Escenario y telemetría.
   - **P2 (Cierre MVP / Regresión):** Ergonomía avanzada, exportación de diagnósticos y verificación ampliada.
3. **Definición de Terminado (*Definition of Done* — DoD):**
   - Implementación en los módulos aprobados de `03-arquitectura.md` (`v1.9`), respetando fronteras de capa (`05-contratos-api.md` `v1.20`).
   - Pruebas unitarias, de integración y de conformidad (`TST-API-*`) en verde.
   - Cero permisos `INTERNET`/`ACCESS_NETWORK_STATE` en el *merged manifest* (`RNF-11`).
   - Evidencia registrada para los criterios `AC-*` / `VER-ERR-11` vinculados (con unidad de certificación cuando aplique).
4. **Exclusiones estrictas (No-Objetivos v1.0):** No se admiten ítems de red/nube, cuentas, MIDI/OSC/DMX, conversión de setlist temporal a permanente, *gapless*/*crossfade*, EQ/FX creativos, ruteo estéreo o >1 entrada física simultánea.

---

## 2. Mapa de Épicas y dependencias

```mermaid
flowchart LR
    EP00["EP-00: Gate OD-01\n(Spike UMC404HD)"] -. "Condiciona 4 salidas" .-> EP04["EP-04: USB Backends\ny Captura Full-Duplex"]
    EP01["EP-01: Base Gradle,\nManifiesto y CI Offline"] --> EP02["EP-02: Ingesta WAV,\nRoom v1 y Journal"]
    EP01 --> EP03["EP-03: Motor C++ RT,\nTriple-Buffer y DSP"]
    EP03 --> EP04
    EP02 --> EP05["EP-05: Dominio, CAS,\nTransporte y FGS"]
    EP04 --> EP05
    EP05 --> EP06["EP-06: Telemetría y\nUI Jetpack Compose"]
    EP06 --> EP07["EP-07: Certificación\nAC-01..AC-11 y Estrés"]
    EP00 -. "Corridas 3 y 4" .-> EP07
```

| Épica | Nombre | Prioridad | Condicionada a `OD-01` | Módulos principales (`03` v1.9) |
| :---: | :--- | :---: | :---: | :--- |
| **EP-00** | Gate técnico obligatorio: *Spike* multicanal `OD-01` (`UMC404HD`) | **P0** | Gate origen | Prototipo NDK / `:native-audio-engine` |
| **EP-01** | Fundación del proyecto Android, SDK 35 y build 100% *offline* | **P0** | No | `:app`, Gradle multimódulo |
| **EP-02** | Ingesta WAV (PCM + Extensible), modelo físico Room v1 y journal | **P1** | No | `:core-data`, `:core-domain` |
| **EP-03** | Motor nativo C++ RT, Triple-Buffer 3 slots, DSP y `DigitalTapSink` | **P0** | No *(4 outs cond.)* | `:native-audio-engine`, `:core-audio-bridge` |
| **EP-04** | Backends USB (`UMC22` / `UMC404HD`), invalidación `generationId` y captura | **P0** | Parcial (`UMC404HD`) | `:native-audio-engine`, `:core-audio-bridge` |
| **EP-05** | Dominio de transporte, setlists, persistencia CAS y ciclo de vida Android | **P1** | No | `:core-domain`, `:core-audio-bridge` |
| **EP-06** | Telemetría RT-safe e interfaz Jetpack Compose (`UI-01`…`UI-13`) | **P1** | Parcial (vista 4 outs) | `:feature-*`, `:core-audio-bridge` |
| **EP-07** | Suite de conformidad, sanitizers y certificación física en Redmi 10 | **P0** | Parcial (corridas 3–4) | Todo el sistema + harness |

---

## 3. Catálogo detallado de ítems del backlog

### EP-00 — Gate técnico obligatorio: *Spike* `OD-01` (`UMC404HD`)

| ID | Ítem / Historia técnica | Pri. | Dependencias | Requisitos / Riesgos | Criterios de cierre / Evidencia |
| :---: | :--- | :---: | :---: | :--- | :--- |
| **BKL-001** | **Ejecutar *spike* físico `OD-01` en Xiaomi Redmi 10 (sin root) + Behringer UMC404HD:** evaluar Candidato A (`Oboe/AAudio`) vs. Candidato B (C++ nativo sobre `UsbManager.openDevice().fileDescriptor` vía `usbdevfs` isócrono). Para Candidato B demostrar explícitamente: (1a) parseo UAC2 e interfaces/*alternate settings* 4-ch OUT + IN; (1b) relojes `44.1`/`48 kHz` y *feedback* isócrono; (1c) cola *full-duplex* de URBs isócronos y cancelación `USBDEVFS_DISCARDURB` en `≤ 50 ms`. Para cualquier candidato ganador demostrar los 7 puntos de `03` §5.3 incluyendo verificación física 1:1 en las 4 salidas (`Outputs 1–4`), latencia *round-trip* `≤ 12 ms` y estabilidad 1 h con `0 xruns`. | **P0** | Hardware físico (Redmi 10 + UMC404HD + hub USB-C PD) | `OD-01`, `R-01`, `VC-01`, `RF-22(b)`, `AC-06`, `AC-08`, `AC-11` | Acta firmada de cierre de `OD-01` (Go Candidato A/B o escalamiento formal al PO sin bloquear `UMC22`). |

---

### EP-01 — Fundación del proyecto Android, SDK 35 y build 100% *offline*

| ID | Ítem / Historia técnica | Pri. | Dependencias | Requisitos / Riesgos | Criterios de cierre / Evidencia |
| :---: | :--- | :---: | :---: | :--- | :--- |
| **BKL-010** | **Inicializar proyecto multimódulo Gradle acíclico y toolchain NDK C++17/20:** crear `:app`, `:core-domain` (Kotlin JVM puro), `:core-data`, `:core-audio-bridge`, `:native-audio-engine` (CMake/NDK) y `:feature-*` fijando `minSdk = 30`, `targetSdk = 35`, `compileSdk = 35`. | **P0** | — | `03` §2, `RNF-13`, `ADR-01` | Compilación limpia debug/release y verificación de grafo de dependencias acíclico. |
| **BKL-011** | **Configurar `AndroidManifest.xml` maestro y gate automatizado de *merged manifest* *offline*:** declarar `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `FOREGROUND_SERVICE_MICROPHONE`, `WAKE_LOCK`, `RECORD_AUDIO`, `POST_NOTIFICATIONS`, `uses-feature usb.host`, `allowBackup="false"`, servicio `mediaPlayback\|microphone` (`exported="false"`), y tarea Gradle que falle el build *release* si aparece `INTERNET` o `ACCESS_NETWORK_STATE`. | **P0** | `BKL-010` | `RF-36`, `RNF-11`, `RNF-16`, `THR-08`, `THR-11`, `THR-13`, `CTRL-P09`, `CTRL-D05`, `R-12`, `ADR-07` | Gate CI en verde sobre APK/AAB *release*; `TST-API-12-MANIFEST-FOCUS` (parte manifiesto). |

---

### EP-02 — Ingesta WAV (PCM + Extensible), modelo físico Room v1 y journal

| ID | Ítem / Historia técnica | Pri. | Dependencias | Requisitos / Riesgos | Criterios de cierre / Evidencia |
| :---: | :--- | :---: | :---: | :--- | :--- |
| **BKL-020** | **Implementar `WavParser` defensivo (64-bit) con soporte `WAVE_FORMAT_PCM`, `WAVE_FORMAT_EXTENSIBLE` PCM, lista blanca `dwChannelMask` y límites normativos (`N-06`, `N-12`):** validar `fileSize ≥ 44`, `RIFF`/`WAVE`/`fmt `/`data` y `8 + riffChunkSize ≤ fileSize` en 64-bit sin signo; recorrido con *padding* y `MAX_UNKNOWN_CHUNKS = 64`; aceptar `AudioFormat == 1` (`fmtChunkSize ≥ 16`) y `AudioFormat == 0xFFFE` (`fmtChunkSize ≥ 40`, `cbSize ≥ 22`, `18 + cbSize ≤ fmtChunkSize`, `KSDATAFORMAT_SUBTYPE_PCM`, `ValidBitsPerSample == BitsPerSample ∈ {16, 24}`, y `dwChannelMask` estrictamente en `{0x00000000, 0x00000004}` para mono o `{0x00000000, 0x00000003}` para estéreo `L/R`); exigir `dataChunkSize > 0` y `dataChunkSize % BlockAlign == 0`; rechazar IEEE Float, comprimidos, máscaras de altavoces incompatibles/bits reservados y estructuras truncadas. | **P1** | `BKL-010` | `RF-01`, `RF-02`, `RF-03`, `ERR-05`, `THR-02`, `THR-06`, `CTRL-P01`, `R-09` | `TST-API-02-IMPORT-NEG`, `TST-API-02-IMPORT-WAV-FORMAT`, suite de *fuzzing* sin *crash*. |
| **BKL-021** | **Implementar `MonoDownmixer` determinista y escritura WAV mono canónico:** convertir archivos estéreo mediante $Mono = 0.5(L+R)$ en `float32`/`float64` con redondeo determinista y *clamping* estricto (sin *wrap-around*), escribiendo siempre WAV mono canónico `AudioFormat == 1` en almacenamiento privado sin alterar el archivo SAF externo. | **P1** | `BKL-020` | `RF-04`, `RF-06`, `OD-06`, `OD-07`, `THR-05`, `AC-01` | `TST-API-02-DOWNMIX` (L=R, oposición de fase, `0 dBFS`, original intacto). |
| **BKL-022** | **Implementar modelo físico Room v1 (`schemaVersion = 1`), configuración durable SQLite por conexión (`WAL` + `synchronous = FULL` + `FK ON`), codificación uniforme `-∞` (`REAL NULL`) y tabla `quarantine_entries` (`N-03`, `N-04`, `N-10`, `N-11`, `N-13`):** crear entidades/DAOs para `songs` (con `is_click_muted`, `selected_physical_input_index`, `input_gain_db REAL NULL`, `input_muted`, `config_version`), `stems` (`source_gain_db REAL NULL`, `UNIQUE(song_id, stem_id)`, índice parcial 1 Click), `bus_routes` (índice parcial `UNIQUE` 1:1), `mix_sends` (`send_gain_db REAL NULL`, PK `(song_id, stem_id, bus_type)` con FKs compuestas), `setlists`, `setlist_items`, `persistence_ops` (incluyendo `QUARANTINED` y terminal `QUARANTINE_RESOLVED`) y `quarantine_entries` (`OPEN`/`PURGING`/`PURGED`, `updated_at`, índice `(tx_id, status)`); fijar `JournalMode.WRITE_AHEAD_LOGGING` + `SupportSQLiteOpenHelper.Factory` (`SQLiteDatabase.OpenParams.Builder` `WAL`/`FULL` + `onConfigure` `setForeignKeyConstraintsEnabled(true)`) o decorador `SQLiteDriver.open()` por conexión (prohibido depender solo de `onOpen`), chequeo *fail-fast* de apertura, `exportSchema = true` y prohibir `fallbackToDestructiveMigration()` en *release*. | **P1** | `BKL-010` | `DAT-01..05`, `RF-21`, `RF-24`, `RF-28`, `03` §7.2, `API-02`, `API-03`, `API-05` | Pruebas de esquema Room, integridad referencial FK, cascadas, `TST-API-05-ROUNDTRIP`, `TST-API-05-GAIN-SILENCE` y `TST-API-13-SQLITE-DURABILITY`. |
| **BKL-023** | **Implementar `IAudioPersistenceJournal` (`API-13`), helper POSIX `fsyncDir`, recuperación ante corte de energía y purga recuperable de cuarentena (`N-02`, `N-04`, `N-10`, `N-11`, `N-13`):** implementar `fsyncDir(path)` (`O_RDONLY \| O_DIRECTORY` + `fsync`) aplicado a directorios padre origen/destino tras cada `rename`/`unlink`/`rmdir`; `beginImport`/`.tx_id`+`fsync`+`fsyncDir`/`publishImportFiles`/`commitImport`, `beginDelete`/`moveSongToTrash`/`commitDelete`/`purgeTrashAfterCommit`; la matriz exhaustiva de `03` §7.3.3 (prohibiendo promover `PENDING`/`ROLLBACK_REQUIRED` a `COMMITTED`); contrato durable `filesDir/quarantine/<id>/` (`manifest.json` + `artifacts/` + `quarantine_entries`) con purga recuperable en 3 pasos (`OPEN` → `PURGING` → `PURGED` + transición atómica del padre a `QUARANTINE_RESOLVED` al cerrarse la última hermana de `tx_id`), Fase B con *roll-forward* de `PURGING` y `artifactsMissing` sin auto-purga, retención de `QUARANTINE_RESOLVED`, y `ObserveStartupRecovery` → `StartupRecoveryView`. | **P1** | `BKL-021`, `BKL-022` | `RF-05`, `RF-07`, `RF-12`, `RNF-12`, `ERR-06`, `THR-04`, `CTRL-P02`, `CTRL-D03`, `ADR-05`, `API-02`, `API-13` | `TST-API-02-IMPORT-OK`, `TST-API-02-IMPORT-CARD`, `TST-API-13-SQLITE-DURABILITY`, `TST-API-13-KILL` (incluyendo barreras POSIX + corte de energía en Redmi 10 eMMC), `TST-API-13-QUARANTINE-DURABLE` (incluyendo interrupciones en purga y múltiples entradas por `tx_id`). |

---

### EP-03 — Motor nativo C++ RT, Triple-Buffer 3 slots, DSP y `DigitalTapSink`

| ID | Ítem / Historia técnica | Pri. | Dependencias | Requisitos / Riesgos | Criterios de cierre / Evidencia |
| :---: | :--- | :---: | :---: | :--- | :--- |
| **BKL-030** | **Implementar `StemDiskStreamer` C++ y *Ring Buffers* SPSC preasignados:** hilo I/O dedicado leyendo hasta 6 WAV mono (`16/24-bit` → `float32`) hacia 6 *ring buffers* fijos (`~2.3 MB` totales), avance *sample-accurate* por `currentFrame`, *pre-roll* previo a `LOAD_OK`, cancelación por `loadRequestId` y liberación secuencial estricta antes de cargar la siguiente canción. | **P0** | `BKL-010` | `RF-07`, `RF-15`, `ERR-07`, `RNF-02`, `RNF-03`, `THR-15`, `CTRL-P03`, `R-05`, `ADR-02` | `TST-API-06-OOM`, `TST-API-01-SONG-END`, `TST-API-01-STALE-LOAD`, `TST-API-14-RT-SAFE`. |
| **BKL-031** | **Implementar Triple-Buffer *lock-free* de 3 slots y frontera JNI (`API-14`, `N-01`, `N-09`):** implementar `slots[0..2]` (`rtSlot`, `sharedReady` con `NEW_BIT` vía `exchange(acq_rel)`, `writerSlot`, inicialización previa a `API-09.start()`) con `static_assert(std::atomic<uint32_t>::is_always_lock_free)` para `nativePublishSnapshot`, más bandera atómica disjunta `std::atomic<bool> clickMuted` (`static_assert(is_always_lock_free)`, `nativeSetClickMuted`) como única excepción fuera de `RoutingSnapshot`. | **P0** | `BKL-010` | `INT-04`, `RNF-04`, `RNF-05`, `THR-17`, `THR-18`, `CTRL-P03`, `R-10`, `API-14` | `TST-API-14-SNAPSHOT-RECLAMATION` (TSan/ASan/UBSan bajo ráfagas rápidas), `TST-API-14-RT-SAFE`. |
| **BKL-032** | **Implementar `RoutingMatrix` C++ de 3 entidades (con separación Stem vs. Entrada Lógica):** exclusividad física 1:1 (`physicalOwner`), buses FOH anulables, cascada de 2 etapas para stems con suavizado anti-clic (`5–10 ms`), suma exclusiva del Canal de Entrada Lógica al Monitor, `Solo` volátil por bus, bloqueo de Click a FOH cuando la autorización efectiva del mismo slot es `false` y `Click Solo-Safe` en Monitor. | **P0** | `BKL-030`, `BKL-031` | `RF-20..27`, `RF-29`, `RF-30`, `RNF-09`, `THR-12`, `CTRL-P04`, `R-08`, `API-07` | `TST-API-07-EXCLUSIVE`, `TST-API-07-SOLO-SCOPE`, `TST-API-07-CLICK-COMMIT-RT`, `AC-04`, `AC-05`. |
| **BKL-033** | **Implementar `OutputProtectionChain` (Auto-Trim + Peak Limiter `-6 dBFS`) y `DigitalTapSink` pre-USB:** Auto-Trim solo atenuador (`≤ 0 dB`), Peak Limiter con techo duro `-6.0 dBFS` *Sample Peak* (`0 dB` *overshoot* digital, *lookahead* `≤ 1.0 ms` o modo *zero-lookahead*), detectores atómicos Pico/GR y `DigitalTapSink` vinculado a `runId` con detección estricta de `tapOverflow`/`droppedTapSamples`. | **P0** | `BKL-032` | `RF-31..34`, `RNF-09`, `RNF-10`, `OD-03`, `OD-04`, `OD-12`, `THR-18`, `CTRL-P05`, `CTRL-D04`, `R-07`, `ADR-04` | `AC-07` (volcado digital `≤ -6 dBFS`, `0 dB` overshoot + loopback), `AC-04` (`RNF-09` `≤ -96 dBFS` individual y simultáneo). |

---

### EP-04 — Backends USB (`UMC22` / `UMC404HD`), invalidación `generationId` y captura

| ID | Ítem / Historia técnica | Pri. | Dependencias | Requisitos / Riesgos | Criterios de cierre / Evidencia |
| :---: | :--- | :---: | :---: | :--- | :--- |
| **BKL-040** | **Implementar puerto `IAudioDeviceBackend` (`API-09`), `OboeBackend` (`UMC22`) y secuencia normativa única de invalidación USB:** vinculación explícita `setDeviceId` sin fallback al altavoz interno; secuencia obligatoria de 4 pasos tanto en desconexión como en `closeSession()` (`activeGenerationId++` con callback vivo → `stop()` → `closeAndInvalidate()` hasta quiescencia → destrucción posterior del callback). | **P0** | `BKL-031`, `BKL-033` | `RF-35`, `ERR-01..03`, `ERR-10`, `ERR-11`, `INT-02`, `THR-03`, `THR-14`, `THR-18`, `CTRL-P06`, `R-10`, `ADR-03`, `ADR-06` | `TST-API-09-NO-FALLBACK`, `TST-API-09-CALLBACK-LIFECYCLE`, `TST-API-09-STALE-CALLBACK`, `TST-API-14-GEN`, `AC-09`. |
| **BKL-041** | **Implementar `UsbHardwareCoordinator` (`API-10`) y detección redundante de desconexión:** enumeración de capacidades, flujo de autorización `UsbManager`, detección triple (`ACTION_USB_DEVICE_DETACHED` + `AudioDeviceCallback.onAudioDevicesRemoved` + `onErrorBeforeClose`) alcanzando `SAFE_STOPPED_USB_ERROR` en `≤ 50 ms`, preferencias DataStore revalidadas, etiquetas de Unidad Certificada y confirmación manual de reconexión (`ERR-02`). | **P0** | `BKL-040` | `RF-35`, `RF-37`, `ERR-01..03`, `ERR-10`, `THR-01`, `THR-10`, `CTRL-D02`, `CTRL-R01`, `R-04`, `API-10` | `TST-API-10-AUTH`, `TST-API-10-DISCONNECT`, `TST-API-10-RECONNECT`, `AC-09` (3 marcas de tiempo). |
| **BKL-042** | **Implementar captura *full-duplex* del Canal de Entrada Lógica (`API-08`):** *ring buffer* SPSC `4 × burstSize`, cebado de `1` burst, correlación `delta`, detección de *drift* sostenido (`driftCorrectionWindowMs=1000`, `driftDegradeCount=3`, `driftRecoverHoldMs=2000`), degradación controlada sin `RECORD_AUDIO` (`ERR-04`) e integración delegada en `API-07`. | **P1** | `BKL-040`, `BKL-032` | `RF-29`, `RF-30`, `RF-36`, `ERR-04`, `ERR-08`, `RNF-01`, `CTRL-R03`, `R-02`, `API-08` | `TST-API-08-MONO`, `TST-API-08-DEGRADE`, `AC-11` (`≤ 12 ms` bucle físico). |
| **BKL-043** | **[CONDICIONADO A `OD-01`] Implementar backend ganador de 4 salidas para `UMC404HD`:** integrar Candidato A (`Oboe` 4 ch) o Candidato B (`UsbDirectIsochronousBackend` nativo sobre `fd`/`usbdevfs`) bajo `IAudioDeviceBackend` conforme al acta de cierre de `BKL-001`. | **P0** | `BKL-001` (Go), `BKL-040`, `BKL-042` | `OD-01`, `RF-22(b)`, `RF-35`, `INT-02`, `R-01`, `VC-01`, `ADR-03` | Verificación física 1:1 en las 4 salidas de `UMC404HD`, `AC-06` (UMC404HD), `AC-08` corridas 3–4, `AC-11`. |

---

### EP-05 — Dominio de transporte, setlists, persistencia CAS y ciclo de vida Android

| ID | Ítem / Historia técnica | Pri. | Dependencias | Requisitos / Riesgos | Criterios de cierre / Evidencia |
| :---: | :--- | :---: | :---: | :--- | :--- |
| **BKL-050** | **Implementar `TransportStateMachine` (`API-01`), Setlists Permanentes (`API-03`) y Sesión Temporal (`API-04`):** máquina de 8 estados determinista, bloqueo `NEXT`/`PREV`/`SELECT_SONG` en `PLAYING`, confirmación diferida de `STOP` (`00:00` solo tras `engineStopped`), `SONG_END` con liberación previa + precarga automática y `Play` manual, recuperación `SAFE_STOPPED_AUDIO_ERROR` sin desconectar USB (`ERR-11`), y rechazo `API-ERR-UNSUPPORTED-IN-V1` en conversión temporal→permanente. | **P1** | `BKL-022`, `BKL-041` | `DAT-05`, `DAT-06`, `RF-08..19`, `ERR-01..03`, `ERR-11`, `OD-08`, `CTRL-P08`, `CTRL-R02`, `API-01`, `API-03`, `API-04` | `TST-API-01-*`, `TST-API-03-CRUD`, `TST-API-04-VOLATILE`, `TST-API-04-NO-CONVERT`, `TST-API-06-FATAL`, `VER-ERR-11`. |
| **BKL-051** | **Implementar frontera única `API-07`, delegación de `API-06`/`API-08`, cola serial por canción y CAS `configVersion` (`API-05`):** punto de linealización atómico en plano de control de `API-07` (`validate()` pura + `ValidationReceipt` consumido solo tras `exchange(acq_rel)` exitoso), `commitClickFohEnable`, `commitClickFohDisable`, matriz de 4 combinaciones en carga de canción, `SetMonitorSendMute`, delegación obligatoria de `API-06`/`API-08`, cola serial FIFO por `songId` y `API-05.save(configuration, expectedVersion)` con manejo de `API-ERR-VERSION-CONFLICT` y merge de delta. | **P0** | `BKL-022`, `BKL-031`, `BKL-032` | `RF-20..28`, `RNF-12`, `THR-07`, `THR-12`, `CTRL-P04`, `API-05`, `API-06`, `API-07`, `API-08` | `TST-API-05-CONCURRENT-SAVE`, `TST-API-05-CLICK-MUTE`, `TST-API-05-CLICK-LOAD`, `TST-API-07-*` (incl. `SINGLE-BOUNDARY`, `RECEIPT-RACE`, `RECEIPT-ATOMIC-CONSUME`, `MONITOR-MUTE`). |
| **BKL-052** | **Implementar `AudioSessionForegroundService` (`API-12`) con orden `FGS → AudioFocus → Stream`:** arranque obligatorio desde primer plano (`targetSdk 35`), degradación a `mediaPlayback` sin `RECORD_AUDIO`, manejo no bloqueante de `POST_NOTIFICATIONS`, política completa de *Audio Focus* (`setAcceptsDelayedFocusGain(false)`, `setWillPauseWhenDucked(true)`, `AUDIOFOCUS_REQUEST_FAILED`, `LOSS`/`TRANSIENT`/`CAN_DUCK`), `PARTIAL_WAKE_LOCK`/`FLAG_KEEP_SCREEN_ON` y verificador de batería MIUI/HyperOS. | **P1** | `BKL-011`, `BKL-041` | `RF-19`, `RF-36`, `RF-37`, `ERR-04`, `ERR-09`, `RNF-13`, `INT-03`, `OD-09`, `THR-16`, `CTRL-P07`, `R-03`, `R-06`, `R-11`, `API-12` | `TST-API-12-FG`, `TST-API-12-NOTIF`, `TST-API-12-FOCUS`, `TST-API-12-MANIFEST-FOCUS`, prueba 30 min pantalla apagada (`AC-06`, `AC-08`). |

---

### EP-06 — Telemetría RT-safe e interfaz Jetpack Compose (`UI-01`…`UI-13`)

| ID | Ítem / Historia técnica | Pri. | Dependencias | Requisitos / Riesgos | Criterios de cierre / Evidencia |
| :---: | :--- | :---: | :---: | :--- | :--- |
| **BKL-060** | **Implementar `TelemetryLogger` (`API-11`), drenador único SPSC y exportación local:** registros de 64 bytes con `eventSeq`/`runEpoch`/`appliedRunEpoch`, protocolo de reinicio de contadores y frontera `seqOpen`/`seqClose` (incluyendo `producerStopped`), colas secundarias independientes (UI, harness, logs), `readMeters()` atómico (`≥ 30 FPS`) y exportación manual local sin red. | **P1** | `BKL-031`, `BKL-040` | `RF-34`, `ERR-08`, `RNF-06`, `RNF-08`, `RNF-15`, `THR-09`, `CTRL-D01`, `API-11` | `TST-API-11-XRUN`, `TST-API-11-METERS`, `TST-API-11-EVENTS`, `TST-API-11-OVERFLOW`, `TST-API-11-RUN`, `TST-API-11-FANOUT`. |
| **BKL-061** | **Implementar pantallas de preparación: Biblioteca (`UI-01`), Importación (`UI-02`), Setlists (`UI-03`/`UI-04`) y Hardware/Diagnóstico (`UI-09`/`UI-10`):** tema oscuro alto contraste (`RNF-14`), consumo exclusivo vía casos de uso (`StartupRecoveryView` sin tocar `API-13`), confirmación diferida `Result.Success`, advertencia downmix mono, checklist pre-show y guía MIUI/HyperOS. | **P1** | `BKL-023`, `BKL-050`, `BKL-052`, `BKL-060` | `INT-01`, `RF-01..12`, `RF-35`, `RF-37`, `RNF-14`, `06` §8.2–§8.4, §8.9–§8.10 | `AC-D06-01`, `AC-D06-08`, `AC-D06-09`, `AC-D06-10`, `AC-D06-11`. |
| **BKL-062** | **Implementar Mezclador (`UI-05`), Modo Escenario (`UI-06`), Ruteo 1:1 (`UI-07`), Monitor/Click (`UI-08`) y Overlays de Estado Seguro (`UI-11`…`UI-13`):** cascada operable de 2 etapas para stems + etapa única de Entrada Lógica (sin faders Master), 4 controles de Mute diferenciados, columnas informativas de solo lectura en `UI-07`, diálogo protegido de Click→FOH, Modo Escenario (`≥ 64–72 dp`, bloqueo táctil, desbloqueo `1.5 s`, sin Mute Source ni selector de repertorio), medidores Pico/GR `≥ 30 FPS` con marca `-6 dBFS` y overlays prioritarios `UI-11`/`UI-12`. *(Las pestañas/salidas `FOH 2`/`FOH 3` muestran badge condicionado `OD-01` hasta cierre de `BKL-001`).* | **P0** | `BKL-050`, `BKL-051`, `BKL-060` | `INT-01`, `RF-13..34`, `RNF-04`, `RNF-05`, `RNF-06`, `RNF-14`, `THR-07`, `CTRL-P08`, `06` §8.5–§8.8, §8.11, §12 | `AC-D06-02..07`, `AC-D06-12`, `AC-D06-13`, `AC-03`, `AC-05`. |

---

### EP-07 — Suite de conformidad, sanitizers y certificación física en Redmi 10

| ID | Ítem / Historia técnica | Pri. | Dependencias | Requisitos / Riesgos | Criterios de cierre / Evidencia |
| :---: | :--- | :---: | :---: | :--- | :--- |
| **BKL-070** | **Ejecutar batería completa de conformidad de contratos (`TST-API-*`), *fuzzing* WAV y sanitizers (`ASan`/`UBSan`/`TSan`):** cubrir todos los casos de `05-contratos-api.md` §12.2, matriz de `kill -9` (`03` §7.3.4) y auditoría *offline* en Modo Avión con monitoreo de sockets igual a cero (`AC-10`). | **P0** | `EP-01`..`EP-06` | `AC-01`, `AC-02`, `AC-10`, `RNF-11`, `RNF-12`, `THR-06`, `THR-18`, `CTRL-D05`, `R-09`, `R-10`, `R-12` | Reporte automatizado 100% PASS, 0 hallazgos ASan/UBSan/TSan, acta `AC-10`. |
| **BKL-071** | **Ejecutar certificación física `UMC22` en Xiaomi Redmi 10 (no bloqueada por `OD-01`):** completar por unidad de certificación (`modelo + build + UMC22 + 44.1/48 kHz + buffer`): (1) `AC-04`/`RNF-09` aislamiento digital `≤ -96 dBFS`; (2) `AC-05` Click negativo/positivo y Solo local; (3) `AC-07` protección `-6 dBFS` `0 dB` overshoot + loopback; (4) `AC-11` latencias (bucle físico `≤ 12 ms`, Play `≤ 50 ms`, Stop `≤ 20 ms`, fader `≤ 20 ms`, Mute `≤ 15 ms`, UI `≤ 33 ms`); (5) `AC-08` corridas 1 y 2 de 1 h continua (30/30 min pantalla) con `0 xruns` y registro observacional CPU/RAM/temp; (6) `AC-09` desconexión/reconexión `≤ 50 ms` y `VER-ERR-11`. | **P0** | `BKL-070` | `AC-03..09`, `AC-11`, `VER-ERR-11`, `RNF-01..10`, `R-02..08`, `CTRL-D04`, `CTRL-D06` | Paquete de evidencias firmadas y matriz de compatibilidad `UMC22` aprobada por el PO. |
| **BKL-072** | **[CONDICIONADO A `OD-01`] Ejecutar certificación física `UMC404HD` (4 salidas) en Xiaomi Redmi 10:** completar `AC-04`/`RNF-09` (topología 4 salidas), `AC-05`, `AC-06` (UMC404HD), `AC-07`, `AC-08` corridas 3 y 4 (`44.1` y `48 kHz`, 1 h continua, `0 xruns`), `AC-09` y `AC-11`. | **P0** | `BKL-001` (Go), `BKL-043`, `BKL-071` | `OD-01`, `AC-04..09`, `AC-11`, `RNF-07` (corridas 3–4), `R-01` | Paquete de evidencias firmadas y matriz de compatibilidad `UMC404HD` aprobada por el PO. |

---

## 4. Orden recomendado de ejecución (Hitos)

| Hito | Ítems incluidos | Objetivo verificable | Bloqueado por `OD-01` |
| :---: | :--- | :--- | :---: |
| **M0 — Viabilidad y Fundación** | `BKL-001`, `BKL-010`, `BKL-011` | Cerrar *spike* `OD-01` y establecer esqueleto multimódulo `targetSdk 35` con gate *offline*. | `BKL-001` es el gate |
| **M1 — Núcleo de Datos y Motor DSP** | `BKL-020`..`BKL-023`, `BKL-030`..`BKL-033` | Ingesta WAV PCM+Extensible + Room v1 + Journal + Motor C++ RT con Triple-Buffer y `-6 dBFS` verificados en banco digital. | No |
| **M2 — USB `UMC22`, Dominio y FGS** | `BKL-040`..`BKL-042`, `BKL-050`..`BKL-052` | Reproducción y captura *full-duplex* en `UMC22`, transporte, CAS `configVersion`, FGS `targetSdk 35` y desconexión segura `≤ 50 ms`. | No |
| **M3 — Telemetría y UI Completa** | `BKL-060`..`BKL-062` | Aplicación operativa de extremo a extremo (`UI-01`…`UI-13`) con Modo Escenario y medidores `≥ 30 FPS`. | No |
| **M4 — Certificación `UMC22` y Extensión `UMC404HD`** | `BKL-070`, `BKL-071`, *(y `BKL-043`, `BKL-072` si `OD-01` cierra Go)* | Certificación completa `AC-01`…`AC-11` y `VER-ERR-11` en Redmi 10 físico. | Solo `BKL-043`/`BKL-072` |

---

## 5. Matriz de trazabilidad con `01`–`06`

| Bloque funcional / riesgo | Ítems de Backlog (`07`) | SRS (`02` v2.13) | Riesgos (`04` v1.8) | Contratos (`05` v1.20) | UI/UX (`06` v1.16) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Gate `OD-01` y USB multicanal** | `BKL-001`, `BKL-040`, `BKL-041`, `BKL-043`, `BKL-072` | `RF-22(b)`, `RF-35`, `ERR-01..03`, `INT-02` | `R-01`, `R-04`, `R-10`, `VC-01`, `VC-02` | `API-09`, `API-10`, `API-14` | `UI-09`, `UI-11` |
| **Ingesta WAV, Room v1 y journal** | `BKL-020`..`BKL-023` | `DAT-01..05`, `RF-01..07`, `RF-12`, `ERR-05`, `ERR-06`, `RNF-12` | `THR-02`, `THR-04..06`, `THR-11`, `R-09` | `API-02`, `API-05`, `API-13` | `UI-01`, `UI-02`, `UI-10` |
| **Motor RT, Triple-Buffer, DSP y captura** | `BKL-030`..`BKL-033`, `BKL-042` | `RF-15`, `RF-20..34`, `RNF-01..10`, `ERR-07`, `ERR-08` | `R-02`, `R-05`, `R-07`, `R-08`, `THR-12`, `THR-15`, `THR-17`, `THR-18` | `API-06`, `API-07`, `API-08`, `API-14` | `UI-05`, `UI-07`, `UI-08` |
| **Transporte, Setlists, CAS y Modo Escenario** | `BKL-050`, `BKL-051`, `BKL-061`, `BKL-062` | `DAT-06`, `RF-08..19`, `RF-28`, `ERR-11`, `RNF-14` | `THR-07`, `CTRL-P08`, `CTRL-R02`, `CTRL-R04` | `API-01`, `API-03`, `API-04`, `API-05`, `API-07` | `UI-03`..`UI-08`, `UI-12`, `UI-13` |
| **Ciclo de vida Android `targetSdk 35`, FGS y *offline*** | `BKL-010`, `BKL-011`, `BKL-052`, `BKL-060`, `BKL-070`, `BKL-071` | `RF-36`, `RF-37`, `ERR-04`, `ERR-09`, `RNF-11`, `RNF-13`, `RNF-15`, `RNF-16` | `R-03`, `R-06`, `R-11`, `R-12`, `THR-08`, `THR-16` | `API-11`, `API-12` | `UI-09`, `UI-10`, `COMP-STATUS-BAR` |

---

## 6. Control de aprobación e historial de cambios

### 6.1 Registro de aprobación formal

| Versión | Estado | Rol aprobador | Aprobador (Nombre / ID) | Fecha de aprobación | ID de decisión / Acta | Commit Git |
| :---: | :--- | :--- | :--- | :---: | :--- | :--- |
| `1.3` | **Aprobada — Línea base congelada** | Product Owner | Fernan Fortich (Product Owner — `BTL-MP-001`) | 2026-12-13 | `DEC-BL-BTL-MP-001-20261213` | `a18c765` · tag `docs-baseline-v1.0` |

### 6.2 Historial de cambios

| Versión | Fecha | Autor | Descripción |
| :---: | :---: | :--- | :--- |
| `1.0` | 2026-12-13 | Equipo de Ingeniería | Creación inicial del Documento 07 para cerrar `QA-12` y completar el paquete documental de `BTL-MP-001`. |
| `1.1` | 2026-12-13 | Equipo de Ingeniería | Cierre de `QA-09` y hallazgos `N-01`..`N-09`: actualización de `BKL-031` a Triple-Buffer *lock-free* (`static_assert(is_always_lock_free)`), `BKL-020` con límites normativos WAV, `BKL-022` con `REAL NULL` para `-∞` y `quarantine_entries`, `BKL-023` con cuarentena durable y matriz alineada al commit SQLite; sincronización con `01` v1.10, `02` v2.11, `03` v1.7, `04` v1.6, `05` v1.18 y `06` v1.14. |
| `1.2` | 2026-12-13 | Equipo de Ingeniería | Resolución de `N-10`, `N-11` y `N-12`: actualización de `BKL-020` con lista blanca estricta `dwChannelMask`, `BKL-022` con `PRAGMA synchronous = FULL`, `QUARANTINE_RESOLVED` y `PURGING`/`updated_at`, y `BKL-023` con helper POSIX `fsyncDir`, pruebas de corte de energía en Redmi 10 eMMC y purga recuperable en 3 pasos; sincronización con `01` v1.11, `02` v2.12, `03` v1.8, `04` v1.7, `05` v1.19 y `06` v1.15. |
| `1.3` | 2026-12-13 | Equipo de Ingeniería | Cierre de `N-13` y completitud de `N-10`: actualización de `BKL-022` y `BKL-023` con `JournalMode.WRITE_AHEAD_LOGGING`, `SupportSQLiteOpenHelper.Factory` (`OpenParams` + `onConfigure`) / `SQLiteDriver` por conexión (prohibiendo depender solo de `onOpen`), chequeo *fail-fast* de apertura y `TST-API-13-SQLITE-DURABILITY`; sincronización con `01` v1.12, `02` v2.13, `03` v1.9, `04` v1.8, `05` v1.20 y `06` v1.16. |

*Fin del Documento 07 — Backlog de Ingeniería y Plan de Entrega v1.3 (Línea base congelada — `DEC-BL-BTL-MP-001-20261213`).*
