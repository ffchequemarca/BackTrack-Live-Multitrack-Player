# Arquitectura y Diseño del Sistema

| Campo | Valor |
| :--- | :--- |
| **Project ID** | `BTL-MP-001` |
| **Proyecto** | BackTrack Live Multitrack Player *(nombre provisional)* |
| **Documento** | `03-arquitectura.md` — Arquitectura y Diseño del Sistema |
| **Versión** | `1.9` |
| **Estado de revisión** | Verificado por QA (`QA-01`..`QA-14` y `N-01`..`N-13` cerrados) |
| **Estado de aprobación** | **Aprobada formalmente — Línea base congelada** (`DEC-BL-BTL-MP-001-20261213`, `2026-12-13`, ver §12) |
| **Documentos base** | `01-vision-y-alcance.md` (`v1.12` — Línea base congelada) · `02-srs.md` (`v2.13` — Línea base congelada) · `04-riesgos-amenazas.md` (`v1.8` — Línea base congelada) |
| **Estado de viabilidad** | `OD-01` abierto — subsistema de 4 salidas (`UMC404HD`) diseñado como arquitectura condicionada hasta completar el *spike* técnico · `OD-12` cerrado — aislamiento entre salidas especificado exclusivamente en el dominio digital antes de USB |
| **Fecha** | 13 de diciembre de 2026 |
| **Plataforma objetivo** | Android nativo (`minSdk 30`, `targetSdk 35`, `compileSdk 35`, Kotlin + C++17/20 vía JNI/NDK, 100% *offline*) |
| **Hardware de referencia** | Xiaomi Redmi 10 (MediaTek Helio G88, ARM64-v8a, 4 GB RAM, eMMC) + Behringer UMC22 / UMC404HD |
| **Responsable** | Equipo de Ingeniería / Arquitectura de Software y Audio |

---

## 1. Arquitectura general del sistema

### 1.1 Propósito y principios rectores
Este documento define la arquitectura técnica, el diseño modular, el motor de audio en tiempo real, el modelo de concurrencia, la persistencia local, la gestión del ciclo de vida Android y la estrategia de recuperación ante fallos de **BackTrack Live Multitrack Player (v1.0 MVP)**.

La arquitectura se rige por seis principios invariables derivados del Charter (`v1.12`), el SRS (`v2.13`) y el Análisis de Riesgos (`v1.8`):
1. **Separación estricta entre plano de control (JVM/Kotlin) y plano de audio en tiempo real (C++ nativo):** Ninguna operación de UI, base de datos, *Garbage Collection* o E/S de disco puede bloquear el hilo de audio RT.
2. **Determinismo *lock-free* y *allocation-free* en el callback de audio:** El hilo de procesamiento RT no adquiere *mutex*, no asigna ni libera memoria dinámica (`malloc`/`new`) y no realiza llamadas de sistema bloqueantes.
3. **Doble verificación de invariantes críticas:** Las reglas de seguridad operativa (exclusividad 1:1 de salida física, bloqueo de Click a FOH por defecto, techo digital `-6 dBFS`, no-fallback al altavoz interno) se validan tanto en la capa de dominio como dentro del motor nativo C++.
4. **Aislamiento de salidas exclusivamente digital (`OD-12`):** El aislamiento normativo (`≤ -96 dBFS` *Sample Peak*) y el techo del limitador (`-6 dBFS` *Sample Peak*) se garantizan y verifican en un punto de inspección digital determinista a la salida del motor **antes de la transferencia USB**, sin imponer umbrales analógicos sobre el hardware externo.
5. **Abstracción del backend USB ante la incertidumbre de `OD-01`:** El núcleo DSP es agnóstico al transporte físico mediante una interfaz `IAudioDeviceBackend`, permitiendo avanzar con **`UMC22` (2 salidas)** sin bloqueo mientras el backend definitivo de **`UMC404HD` (4 salidas)** permanece condicionado al *spike* técnico `OD-01`.
6. **Operación 100% *offline* por construcción:** Sin capas de red, sin SDKs de telemetría remota y sin permisos `INTERNET` ni `ACCESS_NETWORK_STATE` en el manifiesto final fusionado (`RNF-11`).

### 1.2 Visión arquitectónica por capas

```mermaid
flowchart TB
    subgraph L1["Capa de Presentación (Kotlin / Jetpack Compose)"]
        UI_LIB["Biblioteca e Ingesta WAV"]
        UI_SET["Gestor de Setlists\n(Permanentes y Temporales)"]
        UI_STG["Modo Escenario y Mezclador\n(Transporte, Faders, Medidores ≥30 FPS)"]
        UI_HW["Configuración USB, Buffers y Guía MIUI"]
    end

    subgraph L2["Capa de Dominio (Kotlin Puro)"]
        DOM_SM["Máquina de Estados de Transporte\n(IDLE/LOADING/READY/PLAYING/PAUSED/ERROR)"]
        DOM_RT["Validador de Ruteo 3 Entidades\n(Exclusividad 1:1, Click-Safe, Solo volátil)"]
        DOM_UC["Casos de Uso\n(Ingesta transaccional, Setlists, Recuperación)"]
    end

    subgraph L3["Capa de Servicios e Infraestructura Android (Kotlin)"]
        SRV_FG["AudioSessionForegroundService\n(mediaPlayback + microphone)"]
        SRV_USB["UsbHardwareCoordinator\n(UsbManager, AudioDeviceCallback, Permisos)"]
        SRV_DATA["Persistencia Local\n(Room/SQLite + Almacenamiento Privado SAF)"]
        SRV_LOG["TelemetryLogger Local\n(Logs estructurados exportables)"]
    end

    subgraph L4["Frontera JNI Lock-Free (C++ / JNI)"]
        JNI["AudioEngineBridge\n(Comandos atómicos, Snapshots, Generation IDs)"]
    end

    subgraph L5["Motor de Audio Nativo C++17/20 (NDK)"]
        CPP_IO["Hilo I/O Streaming Disco\n(6 Stems Mono -> Ring Buffers SPSC)"]
        CPP_MIX["Hilo RT: Motor de Mezcla 3 Entidades\n(Source -> FOH / Monitor, Gain, Mute, Solo)"]
        CPP_DSP["Cadena DSP por Salida\n(Auto-Trim solo-atenuación + Peak Limiter -6 dBFS)"]
        CPP_TAP["DigitalTapSink (Pre-USB)\n(Verificación RNF-09 / AC-07)"]
        CPP_BE["IAudioDeviceBackend\n(Oboe/AAudio UMC22 | UMC404HD condicionado OD-01)"]
    end

    L1 --> L2
    L2 --> L3
    L2 --> L4
    L3 --> L4
    L4 <--> CPP_IO
    L4 <--> CPP_MIX
    CPP_IO --> CPP_MIX
    CPP_MIX --> CPP_DSP
    CPP_DSP --> CPP_TAP
    CPP_TAP --> CPP_BE
    SRV_USB -. "Eventos USB / fd / deviceId" .-> CPP_BE
```

### 1.3 Responsabilidades por capa

| Capa | Tecnología | Responsabilidad principal | Restricciones estrictas |
| :--- | :--- | :--- | :--- |
| **Presentación** | Kotlin, Jetpack Compose, StateFlow (MVI) | Renderizado de Biblioteca, Setlists, Mezclador, Modo Escenario, alertas y medidores a `≥ 30 FPS` (`≤ 33 ms`). | Nunca invoca APIs nativas directamente ni ejecuta E/S en el hilo principal. |
| **Dominio** | Kotlin puro (sin dependencias Android) | Reglas de negocio, máquina de estados de transporte, invariantes de ruteo 1:1, lógica de Click/Solo y contratos de repositorios. | 100% testeable en JVM; desconoce detalles de Room, SAF o JNI. |
| **Servicios / Infraestructura** | Android SDK, Room, Coroutines | Ciclo de vida del *Foreground Service*, permisos, `UsbManager`, parser/ingesta SAF, persistencia con consistencia recuperable Room+FS y logs locales. | Cero permisos de red; toda copia externa en modo solo lectura hacia directorio privado. |
| **Frontera JNI** | C++ / JNI | Traducción de comandos de control, transferencia de *snapshots* de ruteo, gestión de *generation IDs* de handles USB y lectura de medidores/telemetría. | Prohibido bloquear el hilo RT; toda lectura de métricas usa variables atómicas o *ring buffers* SPSC. |
| **Motor Nativo C++** | C++17/20, NDK, Oboe (y backend condicionado `OD-01`) | Streaming de 6 stems mono, captura de entrada física mono, matriz de ruteo, Auto-Trim, Peak Limiter `-6 dBFS`, *DigitalTapSink* y E/S USB. | Cero `malloc`/`new`, cero *mutex* y cero excepciones en el callback RT. |

---

## 2. Arquitectura modular

El proyecto Android se organiza como un multimódulo Gradle con dependencias estrictamente acíclicas (las capas externas dependen hacia `:core-domain`, nunca en sentido inverso):

| Módulo | Tipo | Responsabilidades concretas | Límites de confianza (`04`) |
| :--- | :---: | :--- | :---: |
| **`:app`** | Android App | Punto de entrada, ensamblado de dependencias (DI manual o Hilt sin módulos de red), `AndroidManifest.xml` maestro con exclusión de permisos de red y `allowBackup="false"`. | `TB-03`, `TB-06` |
| **`:core-domain`** | Kotlin Library | Entidades (`Song`, `Stem`, `Setlist`, `RoutingSnapshot`, `CertificationUnit`), máquina de estados (`TransportStateMachine`), validador de exclusividad 1:1 y casos de uso. | `TB-04` |
| **`:core-data`** | Android Library | Base de datos Room/SQLite, repositorios transaccionales, `WavParser` defensivo (64-bit), `MonoDownmixer` (`0.5*(L+R)` `float32`/`float64`), gestor de almacenamiento privado (`filesDir/stems/`). | `TB-01` |
| **`:core-audio-bridge`** | Android Library | `AudioSessionForegroundService`, `UsbHardwareCoordinator`, envoltorio JNI (`AudioEngineBridge`), gestor de telemetría local y tabla de unidades de certificación. | `TB-02`, `TB-03`, `TB-05` |
| **`:native-audio-engine`** | CMake / NDK (C++) | `AudioEngine`, `StemDiskStreamer`, `RoutingMatrix`, `OutputProtectionChain` (Auto-Trim + Limiter), `DigitalTapSink`, `IAudioDeviceBackend` (`OboeBackend` y puerto `UsbDirectBackend` sujeto a `OD-01`). | `TB-02`, `TB-05` |
| **`:feature-library`** | Android Library | Pantallas de importación SAF, listado de canciones, inspección de stems, borrado con consistencia recuperable (journal `persistence_ops`) y visualización de errores de archivo (`ERR-05`, `ERR-06`). | `TB-01`, `TB-04` |
| **`:feature-setlist`** | Android Library | Gestión de setlists permanentes (crear, renombrar, eliminar, reordenar) y setlist temporal volátil en RAM (sin conversión a permanente en v1.0). | `TB-04` |
| **`:feature-stage-mixer`** | Android Library | Vista de operación en vivo: transporte (`Play`/`Pause`/`Stop`/`Next`/`Prev`), Modo Escenario, faders de Source/FOH/Monitor, `Mute`, `Solo` volátil, control protegido de Click y medidores Pico/GR. | `TB-04` |
| **`:feature-hardware-setup`** | Android Library | Diagnóstico de interfaz USB, selector de tasa/buffer con aviso de certificación (`RF-35`), estado de permisos y asistente de exclusión de ahorro de batería MIUI/HyperOS (`RF-37`). | `TB-02`, `TB-03` |

---

## 3. Motor de audio nativo C++/JNI, concurrencia y presupuesto de latencia

### 3.1 Modelo de hilos y sincronización *lock-free*

El motor divide su ejecución en **cuatro dominios de hilos** estrictamente aislados, diseñados para **minimizar** la ocurrencia de *xruns* en el Redmi 10. El cumplimiento de `0 xruns` no lo demuestra la arquitectura por sí sola: se verifica únicamente mediante las corridas de certificación `AC-08` / `RNF-07` de cada unidad.

| Hilo | Lenguaje / Prioridad | Función | Mecanismo de comunicación | Prohibiciones |
| :--- | :--- | :--- | :--- | :--- |
| **1. UI / Main Thread** | Kotlin / Normal | Renderizado Compose, eventos táctiles, sondeo de medidores a `30–60 Hz` (`≤ 33 ms`). | `StateFlow` hacia dominio; lectura atómica de picos/GR vía JNI. | E/S de disco, espera de *locks* nativos. |
| **2. Control & Ingesta Worker** | Kotlin Coroutines (`IO`/`Default`) | Parseo WAV, downmix mono, consultas Room, precarga secuencial de canción (`LOADING`), comandos de estado. | Cola de comandos *SPSC* y **Triple-Buffer *lock-free* de 3 slots** hacia motor C++. | Mutación directa de buffers activos del hilo RT. |
| **3. Disk Streaming I/O Thread** | C++ (`std::thread`, prioridad elevada) | Lectura continua de hasta **6 archivos WAV mono** (`16/24-bit` → `float32`) desde eMMC hacia 6 *Ring Buffers SPSC* preasignados. | 6 *SPSC Ring Buffers* (1 por stem, índices `std::atomic<size_t>` *acquire/release*). | Compartir *mutex* con el hilo RT; asignar memoria durante `PLAYING`. |
| **4. Real-Time Audio Callback Thread** | C++ (prioridad RT administrada por el subsistema de audio de Android vía `AAudio`/`Oboe`; la app **no** establece de forma independiente una política `SCHED_FIFO` controlable) | Lee stems de los *ring buffers* + entrada física mono, ejecuta mezcla 3 entidades, Auto-Trim, Peak Limiter, `DigitalTapSink` y escribe al backend USB. | Adquisición *lock-free* (sin mutex ni espera bloqueante) de slot de snapshot mediante **Triple-Buffer de 3 slots** (`exchange(acq_rel)`) + lectura atómica disjunta de `clickMuted` (`std::atomic<bool>`, `acquire`) + escritura *lock-free* a *ring buffer* de telemetría/medidores. | **`malloc`/`new`**, **`std::mutex`**, syscalls, logging a disco, llamadas JNI hacia JVM. |

#### Protocolo normativo de reclamación de snapshots RT (Triple-Buffer *lock-free* de 3 slots)
Un doble búfer clásico de 2 slots con publicación `release` no impide que dos publicaciones consecutivas del hilo de control reutilicen y sobrescriban el slot que todavía lee el callback RT (*data race* y comportamiento indefinido en C++). Por tanto, el intercambio de `RoutingSnapshot` + autorización efectiva de Click FOH **DEBE** implementarse mediante un **Triple-Buffer *lock-free* de 3 slots POD preasignados** (`slots[0..2]`):

1. **Garantía de progreso y verificación en compilación (`N-01`):**
   - El protocolo es estrictamente ***lock-free*** (sin `std::mutex`, sin variables de condición y sin bucles de espera entre Control y RT). **No** se promete garantía *wait-free* de número estrictamente acotado de instrucciones hardware, porque en el estándar C++17/20 `std::atomic<uint32_t>::exchange` garantiza como máximo progreso *lock-free* (en ARMv8.0-A sin extensión LSE, como el MediaTek Helio G88 del Redmi 10, `exchange` compila a un par `LDAXR`/`STLXR` con reintento ante contención).
   - La compilación nativa **DEBE** imponer en tiempo de compilación:
     - `static_assert(std::atomic<uint32_t>::is_always_lock_free, "TripleBuffer requiere std::atomic<uint32_t> lock-free");`
     - `static_assert(std::atomic<bool>::is_always_lock_free, "clickMuted requiere std::atomic<bool> lock-free");`
   - El cumplimiento de plazos RT (`≤ 12 ms` y `0 xruns`) se demuestra empíricamente en `AC-08` y `AC-11`, no asumiendo *wait-free*.
2. **Invariante de propiedad disjunta e inicialización previa al arranque (`N-09`):**
   - En todo instante tras la inicialización, los tres índices `{rtSlot, sharedReady & SLOT_MASK, writerSlot}` forman una permutación exacta de `{0, 1, 2}`: `writerSlot` pertenece en exclusiva al escritor único (bajo la compuerta de linealización de `API-07`); `rtSlot` pertenece en exclusiva al callback RT durante todo el bloque; y `sharedReady` (`std::atomic<uint32_t>`) almacena `(slotIndex & 0x3u) | NEW_BIT`.
   - **Inicialización (estrictamente antes de `API-09.start()`):** El hilo de control puebla `slots[0]` con el snapshot inicial válido, fija `rtSlot = 0`, ejecuta `sharedReady.store(1u, std::memory_order_relaxed)` (`NEW_BIT = 0`) y fija `writerSlot = 2` **antes** de invocar `API-09.start()`. La frontera de inicio del stream/hilo RT de `API-09.start()` establece la relación *happens-before* entre esa inicialización y la primera invocación del callback RT.
3. **Publicación desde Control (no bloqueante, bajo compuerta de `API-07`):**
   - Escribe el POD completo (`RoutingSnapshot` + `effectiveClickAuthorization`) en `slots[writerSlot]`.
   - Ejecuta `E_w: uint32_t prev = sharedReady.exchange(writerSlot | NEW_BIT, std::memory_order_acq_rel);` — este `exchange(acq_rel)` atómico constituye el único punto de publicación del snapshot y de consumo del `ValidationReceipt`.
   - Adquiere como nuevo búfer privado de escritura `writerSlot = prev & SLOT_MASK`.
4. **Adquisición en el Callback RT (*lock-free*, una sola vez al inicio de cada bloque):**
   - Comprueba `if ((sharedReady.load(std::memory_order_acquire) & NEW_BIT) != 0u)` → ejecuta `E_r: uint32_t prev = sharedReady.exchange(rtSlot, std::memory_order_acq_rel);` (limpiando `NEW_BIT`) y actualiza `rtSlot = prev & SLOT_MASK`.
   - Durante el resto del bloque lee exclusivamente `slots[rtSlot]` sin ninguna operación atómica adicional. Si `NEW_BIT == 0`, no modifica `sharedReady` y continúa leyendo `slots[rtSlot]` en exclusiva.
5. **Prueba exacta *reads-from* / *synchronizes-with* en C++17/20 (`N-09`):**
   - **Entrega Control → RT:** Cuando `E_r` lee el valor `W | NEW_BIT` escrito por una operación `E_w` de Control (o por la última `E_w` que sobrescribió `sharedReady` antes de `E_r`), la relación *reads-from* hace que `E_w` (operación `release` dentro de `acq_rel`) *synchronizes-with* `E_r` (operación `acquire` dentro de `acq_rel`). En consecuencia, todas las escrituras de Control en `slots[W]` ocurren estrictamente antes (*strongly happen-before*) de que el callback RT lea `slots[W]`.
   - **Reclamación RT → Control:** Cuando el callback RT concluye sus lecturas de `slots[R]` y publica `R` (`NEW_BIT = 0`) mediante `E_r`, y una operación posterior `E_w_next` de Control lee exactamente ese valor `R` escrito por `E_r`, la relación *reads-from* hace que `E_r` (`release`) *synchronizes-with* `E_w_next` (`acquire`). Por tanto, todas las lecturas previas del RT sobre `slots[R]` ocurren estrictamente antes (*happen-before*) de que Control recupere `R` como su nuevo `writerSlot` y vuelva a escribir en `slots[R]`.
6. **Comportamiento bajo publicaciones rápidas:** Si control publica múltiples veces mientras el callback RT procesa un bloque (p. ej., arrastre rápido de fader), control únicamente intercambia `writerSlot` con `sharedReady`, sin tocar jamás `slots[rtSlot]` ni esperar al RT. Los snapshots intermedios no consumidos se reemplazan limpiamente (*latest-wins*) y el callback RT adopta siempre el último snapshot completo comprometido al iniciar el siguiente bloque.
7. **Excepción atómica disjunta (`isClickMuted`):** El estado de Mute Click viaja en una variable separada `std::atomic<bool> clickMuted` (`release`/`acquire`, con `is_always_lock_free` verificado en compilación), leída una vez al inicio del bloque RT y completamente disjunta de `slots[0..2]`, sin posibilidad de carrera ni sobrescritura cruzada con `API-07`.

*Prioridad del callback RT:* `Oboe`/`AAudio` puede solicitar el modo de rendimiento de baja latencia del dispositivo; la política de planificación efectiva (incluida cualquier clase `SCHED_FIFO`) la concede y administra el sistema de audio de Android. Si `OD-01` elige un backend USB directo (`UsbDirectIsochronousBackend`), el hilo de E/S USB **solicitará** prioridad elevada (`setpriority` / afinidad documentada) y el acta de cierre registrará qué prioridad quedó realmente garantizada en el Redmi 10; no se asumirá `SCHED_FIFO` como control de aplicación.

### 3.2 Reproducción multitrack, gestión de memoria y precarga secuencial
- **Sincronización *sample-accurate*:** Los hasta 6 stems de una canción comparten una única frecuencia de muestreo (`44.1 kHz` o `48 kHz`) y avanzan bajo un contador global de *frame* (`uint64_t currentFrame`) en el callback RT, garantizando alineación de fase exacta de `0` muestras entre todos los stems y el *Click Track*.
- **Streaming con *Ring Buffers* preasignados (sin carga completa en RAM):** En lugar de cargar 6 stems completos en RAM (lo que pondría en riesgo los 4 GB del Redmi 10), el motor mantiene **6 *ring buffers* fijos preasignados** (p. ej. `2 s` de audio mono `float32` por stem ≈ `384 KB` a `48 kHz` × 6 ≈ **`2.3 MB` totales** en RAM), alimentados en bloques contiguos de `16–32 KB` desde el hilo I/O para amortiguar variaciones de latencia de la memoria eMMC.
- **Precarga secuencial obligatoria (`RF-15` / `ERR-07`):** La selección manual (`SELECT_SONG` / `NEXT` / `PREV`) solo está permitida fuera de `PLAYING`. Tras el final natural (`SONG_END`) el controlador también inicia precarga de la siguiente canción, conservando disparo **manual** (nunca auto-reproducción). En ambos casos ejecuta:
  1. Cierre de descriptores de archivo y liberación/reinicio de buffers de la canción saliente **antes** de abrir la siguiente (evita duplicar memoria de dos canciones).
  2. Verificación de existencia e integridad de cabeceras de los WAV privados de la nueva canción (`RF-07`).
  3. Llenado inicial (*pre-roll*) de los *ring buffers* SPSC desde disco antes de emitir `LOAD_OK` (`LOADING` → `READY`).
  4. Ante presión de memoria o fallo de apertura/lectura (`ERR-06`, `ERR-07`), limpieza inmediata de buffers parciales y transición segura a `SONG_ERROR` sin cerrar la app.
  5. Si `SONG_END` corresponde a la **última** canción del setlist, no hay precarga: el transporte queda en `READY` (`00:00`) sobre esa misma canción.
- **Tiempo de disparo y parada:** Con los *ring buffers* prellenados en `READY`, `Play` solo cambia una bandera atómica de estado en el hilo RT (latencia de inicio `< 1` periodo de buffer, muy por debajo de `≤ 50 ms`, `RNF-02`). `Stop` aplica un *fade-out* ultracorto anti-clic (`2–5 ms`, acotado dentro de `≤ 20 ms`, `RNF-03`), silencia salidas, reinicia `currentFrame = 0` y solo tras confirmación del motor actualiza el contador visual a `00:00`. Tras `SONG_END` y `LOAD_OK` la siguiente canción queda en `READY` a la espera de `Play` manual.

### 3.3 Cadena DSP por salida física y punto de inspección digital (`DigitalTapSink`)

Cada salida física activa (FOH 1..3 y Monitor Bus) atraviesa exactamente la misma cadena determinista en `float32`:

```mermaid
flowchart LR
    SUM["Suma de Bus Mono\n(float32)"] --> AT["Auto-Trim\n(Solo atenuación: gain ≤ 0 dB)"]
    AT --> LIM["Peak Limiter\n(Techo duro -6 dBFS Sample Peak,\n0 dB overshoot digital)"]
    LIM --> MTR["Detector Pico y GR\n(Atomics -> UI ≥30 FPS)"]
    LIM --> TAP["DigitalTapSink (Pre-USB)\n(Volcado verificación RNF-09 / AC-07)"]
    TAP --> OUT["IAudioDeviceBackend\n(Escritura PCM hacia USB)"]
```

- **Auto-Trim (solo atenuación, `RF-31`, `OD-03`):** Monitoriza la envolvente de la suma del bus y aplica exclusivamente atenuación suave (`≤ 0 dB`, nunca ganancia positiva) cuando la suma sostenida supera el umbral de *headroom* operativo (p. ej. `-10 dBFS`), manteniendo constante el margen antes del limitador sin inducir bombeo audible.
- **Peak Limiter (`-6 dBFS` *Sample Peak*, `0 dB` *overshoot*, `RF-32`, `RF-33`, `OD-04`):** Implementado con techo duro digital exactamente en `0.501187` lineal (`-6.0 dBFS` *Sample Peak*) y tiempo de ataque efectivo instantáneo sobre picos (mediante *look-ahead* ultracorto `≤ 1.0 ms` acotado en el presupuesto de latencia, o etapa de ganancia rápida + *hard-ceiling* exacto a `-6 dBFS` como salvaguarda final muestra a muestra) garantizando **`0 dB` de *overshoot* digital** incluso ante impulsos de `1 muestra` a `0 dBFS`.
- **Suavizado de parámetros (*zipper-free*):** Todos los cambios de ganancia (`-∞` a `+6 dB`) se interpolan linealmente por muestra en `5–10 ms` (cumpliendo `≤ 20 ms`, `RNF-04`). `Mute` se aplica en el siguiente bloque de audio (`≤ 15 ms`, `RNF-05`) con rampa anti-clic de `2–3 ms`.
- **Punto de inspección digital (`DigitalTapSink`, `OD-12`):** En builds de verificación/certificación (activable solo mediante harness de prueba), captura muestra a muestra los canales de salida digitales inmediatamente después del Peak Limiter y **antes** de entregarlos al backend USB, escribiendo en un *ring buffer* secundario sin bloquear el hilo RT. Este punto constituye la fuente única de verdad para:
  - **`RNF-09` / `AC-04` (`OD-12`):** Aislamiento digital `≤ -96 dBFS` *Sample Peak* en escenario individual y simultáneo (tonos DFT coherente + residuo temporal y secuencias de impulsos).
  - **`AC-07`:** Verificación digital exacta de techo `-6 dBFS` *Sample Peak* con `0 dB` de *overshoot*.
  - **Reinicio, trazabilidad por corrida y *overflow* del *ring buffer* de inspección:** Al iniciar cada corrida de certificación (`startCapture(runId)`), el harness reinicia atómicamente `tapOverflow = false` y `droppedTapSamples = 0`, y vincula ambos indicadores (junto con la cabecera/manifiesto del volcado digital) al identificador único **`runId`** de esa corrida. Si durante la ejecución el productor RT no puede escribir una muestra, **no bloquea** el callback: activa `tapOverflow = true` para ese `runId` e incrementa `droppedTapSamples`. Al cerrar la captura, el harness exige `tapOverflow == false` y `droppedTapSamples == 0` asociados al `runId` vigente; de lo contrario, marca la corrida como **inválida** y prohíbe emitir `PASS` de `RNF-09` o `AC-07`, evitando tanto descartes silenciosos como contaminación entre corridas consecutivas.

### 3.4 Presupuesto de latencia *round-trip* (`≤ 12 ms`, `RNF-01` / `AC-11`)

Objetivo normativo: latencia analógica de ida y vuelta (*round-trip* entrada física → Monitor Bus → salida física) **`≤ 12.0 ms`** medida mediante bucle físico externo (`AC-11`) en Xiaomi Redmi 10.

| Etapa de la cadena *full-duplex* | Presupuesto estimado (`48 kHz`, `64` frames) | Presupuesto estimado (`48 kHz`, `128` frames) | Notas de ingeniería |
| :--- | :---: | :---: | :--- |
| **ADC interfaz USB (conversión + filtro)** | `~0.8 ms` | `~0.8 ms` | Propio del conversor de la interfaz (UMC22 / UMC404HD). |
| **Buffer de captura USB + entrega al callback** | `1.33 ms` (`1` burst) | `2.67 ms` (`1` burst) | `64/48000` o `128/48000`; doble buffering mínimo en modo *LowLatency*. |
| **Procesamiento RT (ruteo + Auto-Trim + Limiter)** | `≤ 1.0 ms` | `≤ 1.0 ms` | Incluye *look-ahead* acotado (`≤ 1.0 ms`) y cómputo C++ *lock-free* (`< 0.2 ms` CPU). |
| **Buffer de salida USB + cola *isochronous*** | `2.67 ms` (`2` bursts) | `5.33 ms` (`2` bursts) | Objetivo de diseño para estabilidad; el `0 xruns` se demuestra solo en `AC-08`. |
| **DAC interfaz USB (conversión + filtro)** | `~0.8 ms` | `~0.8 ms` | Propio del conversor de la interfaz. |
| **Total *round-trip* estimado** | **`~6.6 ms`** *(margen `5.4 ms`)* | **`~10.6 ms`** *(margen `1.4 ms`)* | **Válido solo tras medición física `AC-11` en Redmi 10 real.** |

*Regla de diseño:* Si el *spike* `OD-01` o la certificación `AC-11` muestran que el *look-ahead* de `1.0 ms` compromete el margen de `12 ms` en una unidad de certificación con `128` frames, el limitador conmutará a modo *zero-lookahead* con *soft-knee* rápido + *hard-ceiling* exacto a `-6 dBFS`, liberando `1.0 ms` íntegro del presupuesto.

---

## 4. Sistema de ruteo de 3 entidades (100% Mono)

El motor implementa estrictamente el modelo de **3 entidades** (`RF-20..30`, `DAT-04`, `OD-02`), diferenciando explícitamente en la entidad de fuentes los **Canales Fuente de Stem** (stems WAV 1..6 con cascada de 2 etapas y envíos paralelos a FOH/Monitor) frente al **Canal de Entrada Lógica** (1 entrada física mono con ganancia/Mute propios y destino exclusivo al `Monitor Bus`):

```mermaid
flowchart LR
    subgraph SRC["1. Fuentes de Señal (Mono — 2 subtipos diferenciados)"]
        subgraph STEMS["1a. Canales Fuente de Stem"]
            S1["Stems 1..5 (WAV Mono)"]
            SC["Click Track (WAV Mono)"]
        end
        subgraph LIN["1b. Canal de Entrada Lógica"]
            SIN["Entrada Física Mono\n(Captura RT · Solo Monitor)"]
        end
    end

    subgraph BUS["2. Buses Lógicos"]
        FOH1["FOH Output Bus 1"]
        FOH2["FOH Output Bus 2\n(UMC404HD · OD-01)"]
        FOH3["FOH Output Bus 3\n(UMC404HD · OD-01)"]
        MON["Monitor Submix Bus"]
    end

    subgraph PHY["3. Salidas Físicas (Exclusividad 1:1)"]
        P1["Salida Física 1"]
        P2["Salida Física 2"]
        P3["Salida Física 3\n(UMC404HD · OD-01)"]
        P4["Salida Física 4\n(UMC404HD · OD-01)"]
    end

    S1 -->|"Nivel Fuente -> Envío FOH"| FOH1
    S1 -->|"Nivel Fuente -> Envío FOH"| FOH2
    S1 -->|"Nivel Fuente -> Envío FOH"| FOH3
    S1 -->|"Nivel Fuente -> Envío Monitor"| MON
    SC -. "Bloqueado por defecto\n(allowClickToExternalOutput)" .-> FOH1
    SC -->|"Solo-Safe por defecto"| MON
    SIN -->|"Solo a Monitor (Gain + Mute)"| MON

    FOH1 -->|"1:1 (anulable)"| P1
    MON -->|"1:1 (UMC22: Out 2 / UMC404HD: Out 4)"| P2
    FOH2 -->|"1:1 (anulable)"| P3
    FOH3 -->|"1:1 (anulable)"| P4
```

### 4.1 Invariantes de ruteo garantizadas en Dominio y Motor C++
1. **Exclusividad física 1:1 (`RF-21`):** La estructura `RoutingSnapshot` indexa un arreglo fijo `physicalOwner[MAX_OUTPUTS]`. Ninguna salida física puede tener dos buses propietarios simultáneamente; cualquier intento de colisión es rechazado en dominio y descartado en el motor.
2. **Asignación FOH anulable (`DAT-04`):** Un bus FOH puede existir con `physicalOutputIndex = UNASSIGNED (-1)` hasta que el usuario lo asigne a una salida disponible; un bus sin salida física asignada no escribe muestras en ningún canal de salida.
3. **Ganancia en cascada (`RF-22`, `RF-23`):** Para cada stem $i$ y bus $b$: $g_{\text{total}}(i,b) = g_{\text{source}}(i) \cdot g_{\text{send}}(i,b)$, con rango `-∞` (silencio exacto `0.0f`) a `+6 dB` (`1.99526f`) y `0 dB = 1.0f`.
4. **`Solo` estrictamente volátil y confinado al bus (`RF-25`):** El estado `soloMask[busId]` vive únicamente en memoria de sesión (nunca se persiste en Room y se reinicia al cambiar canción, reiniciar app o tras recuperación USB/audio). Activar `Solo` en `Monitor` jamás atenúa ni silencia `FOH 1..3`; activar `Solo` en `FOH 1` jamás afecta `FOH 2`, `FOH 3` ni `Monitor`.
5. **Confinamiento y *Solo-Safe* del *Click Track* (`RF-26`, `RF-27`, `RF-28`):**
   - El motor fuerza `clickToFohGain = 0.0f` mientras `allowClickToExternalOutput == false` (valor por defecto en toda canción nueva).
   - El *Click Track* posee `Mute` independiente y bandera `clickSoloSafe = true` por defecto en el **Monitor Bus**, manteniéndose audible en monitoreo aunque otro canal tenga `Solo` activo en dicho bus.
6. **Separación y aislamiento del Canal de Entrada Lógica (`RF-29`, `RF-30`):** A diferencia de los Canales Fuente de Stem, el Canal de Entrada Lógica **no** entra en la matriz de envíos FOH, **no** tiene cascada de dos etapas ni `Mute Source` global y **no** participa en `Solo` de buses FOH. Su ganancia (`inputGainDb`) y su `Mute Input` (`inputMuted`) se suman **exclusivamente** al acumulador del `Monitor Bus`; el código de mezcla FOH ni siquiera referencia el buffer de entrada física, haciendo estructuralmente imposible una fuga de la entrada física hacia FOH.

---

## 5. Gestión de interfaces USB (`UMC22` y `UMC404HD`) y Gate `OD-01`

### 5.1 Abstracción `IAudioDeviceBackend`
Para desacoplar el motor DSP de las particularidades del subsistema USB de Android y aislar el riesgo **`OD-01`**, el motor nativo interactúa exclusivamente contra la interfaz abstracta `IAudioDeviceBackend`:
- `enumerateCapabilities()` → expone canales de entrada, canales de salida, tasas soportadas (`44.1`/`48 kHz`) y tamaños de buffer disponibles.
- `open(AudioStreamConfig, AudioCallback*)` → vincula el stream explícitamente al `deviceId` / descriptor USB autorizado (prohibiendo *fallback* al altavoz interno).
- `start()` / `stop()` / `closeAndInvalidate(uint64_t generationId)` → detiene el flujo y descarta cualquier *callback* rezagado perteneciente a una generación previa (`CTRL-P06`).

### 5.2 Perfiles de interfaz prioritaria y condicionamiento `OD-01`

| Interfaz | Canales objetivo | Topología de buses | Estado arquitectónico | Backend previsto |
| :--- | :---: | :--- | :---: | :--- |
| **Behringer UMC22** | 2 salidas / 1 entrada mono seleccionable | 1 Bus FOH (suma balanceada mono) + 1 Bus de Monitoreo | **Habilitada para implementación (no bloqueada por `OD-01`)** | `OboeBackend` (`AAudio` en API 30+, `LowLatency`, `Exclusive`, `setDeviceId` explícito). |
| **Behringer UMC404HD** | 4 salidas / 1 entrada mono seleccionable | Hasta 3 Buses FOH discretos + 1 Bus de Monitoreo | **CONDICIONADA A `OD-01` (NO congelada como garantizada)** | A definir tras *spike* `OD-01`: **Candidato A** (`Oboe/AAudio` multicanal) vs. **Candidato B** (`UsbDirectIsochronousBackend` en C++ nativo sobre el descriptor `UsbManager.openDevice().fileDescriptor` vía `usbdevfs` isócrono / UAC2 en espacio de usuario). |
| **Scarlett / UMC1820** | Variable | Secundarias / experimentales | Fuera de certificación obligatoria v1.0 | Reutilizan `IAudioDeviceBackend` sin garantía de certificación. |

### 5.3 Protocolo técnico del *spike* `OD-01` (Go / No-Go para `UMC404HD`)
Antes de congelar el soporte garantizado de 4 salidas para `UMC404HD`, se ejecutará un prototipo mínimo sobre el **Xiaomi Redmi 10 físico (sin root) + Behringer UMC404HD + cable/hub USB-C OTG**. `UMC22` permanece habilitada y **no** queda bloqueada por este gate. Ni la enumeración de 4 canales ni la sola inspección pre-USB bastan por sí solas: es obligatorio demostrar mapeo independiente tanto en el dominio digital del motor como en las **4 salidas físicas** de la interfaz.

*Nota de plataforma sobre Candidato B:* La documentación AOSP de USB Audio limita el subconjunto de soporte mínimo host/framework a 1–2 canales (dependiendo del HAL del OEM, no del estándar UAC1 en sí). Asimismo, la API pública Java `UsbDeviceConnection` de Android expone transferencias *control* y *bulk*, pero **no** transferencias isócronas; el descriptor de archivo (`fileDescriptor`) se ofrece precisamente para acceso nativo C++. Por ello, si se evalúa **Candidato B**, el *spike* **DEBE** demostrar la ruta isócrona nativa real vía Linux `usbdevfs` (`USBDEVFS_SUBMITURB`, `USBDEVFS_REAPURB`, `USBDEVFS_DISCARDURB` o librería nativa equivalente sobre ese `fd`) sin denegación SELinux en el Redmi 10 de fábrica.

1. **Enumeración de 4 canales discretos:** Comprobar si `AudioManager`/`Oboe` expone `channelCount == 4` en el Redmi 10; si el subconjunto host/HAL de Android los limita a 2 canales, activar **Candidato B** (driver UAC2 *isochronous* en C++ nativo sobre `fd` de `UsbManager`).
   - **Evidencia obligatoria adicional si se propone Candidato B (transporte nativo isócrono):**
     - **1a. Descriptores, interfaces y *alternate settings*:** Parseo de descriptores UAC2 de la `UMC404HD`, reclamación de interfaces AudioControl/AudioStreaming y selección efectiva de *alternate settings* de 4 canales OUT y ≥ 1 canal IN (formato PCM y profundidad de bits).
     - **1b. Relojes, tasa de muestreo y *feedback* isócrono:** Configuración explícita de la fuente de reloj (`44.1 kHz` y `48 kHz`) y manejo verificado del endpoint de *feedback* asíncrono (o política de sincronización adaptativa documentada) evitando *drift* y *xruns*.
     - **1c. Cola *full-duplex* de URBs isócronos y cancelación limpia:** Envío/recolección concurrente de URBs isócronos OUT (4 ch) + IN (≥ 1 ch) en el Redmi 10 sin root, más verificación de descarte inmediato de URBs (`USBDEVFS_DISCARDURB`) y cierre seguro en `≤ 50 ms` ante desconexión física (`AC-09`, `ERR-01`).
2. **Escritura digital independiente pre-USB (`DigitalTapSink`):** Inyectar 4 señales distinguibles (una por bus/canal de salida) y verificar en el punto `DigitalTapSink` pre-USB que cada canal digital del motor recibe **solo** su señal asignada.
3. **Verificación física post-USB de las 4 salidas de la `UMC404HD` (ruteo físico 1:1):** Dado que `DigitalTapSink` opera antes de la transferencia USB y no demuestra por sí solo el mapeo del transporte USB hacia el hardware, todo candidato (A o B) propuesto para aprobación debe superar esta comprobación física:
   - Generar 4 señales distinguibles simultáneas o secuenciales identificables (una por bus/canal).
   - Capturar o medir de forma individual cada una de las **4 salidas físicas** (`Outputs 1–4`) de la `UMC404HD`.
   - Confirmar ruteo físico 1:1: cada salida física reproduce exclusivamente su señal asignada (sin pares estéreo espejados, canales intercambiados ni salidas mudas). Si dos salidas físicas reproducen la misma señal o una permanece muda, el candidato **falla** aunque `channelCount == 4` y `DigitalTapSink` sean correctos.
   - Registrar el resultado por canal y las condiciones exactas de prueba (dispositivo, build Android, interfaz, frecuencia de muestreo, tamaño de buffer y candidato de backend evaluado).
   - *Límite con `OD-12`:* Esta comprobación verifica únicamente la **independencia funcional de ruteo físico de 4 canales** requerida para cerrar `OD-01` y **no** reintroduce umbrales fijos de diafonía analógica sobre el hardware externo (preservando `OD-12`).
4. **Captura simultánea de 1 entrada mono:** Con las 4 salidas activas, capturar al menos 1 entrada física mono de la `UMC404HD` sin bloquear endpoints USB.
5. **Operación *full-duplex* simultánea:** Reproducción de 4 salidas independientes + captura de 1 entrada mono, con pantalla encendida y apagada.
6. **Presupuesto de latencia (`AC-11`):** Medición analógica *round-trip* `≤ 12 ms`.
7. **Estabilidad inicial:** Corrida continua de 1 hora (30 min pantalla encendida + 30 min apagada) con `0 xruns` totales, **incluidos los recuperados**. Puede reutilizarse la evidencia de las corridas `AC-08` de `UMC404HD` si cumplen exactamente las mismas condiciones (build, buffer, frecuencia, 30/30 min y 0 xruns).
- **Criterio de decisión:** Si Candidato A o B supera los 7 puntos (incluyendo la verificación física post-USB del punto 3), se congela el backend ganador en una revisión menor de este documento y se cierra `OD-01`. Si ninguno lo logra en el Redmi 10, se escala al Product Owner para decisión formal de alcance (sin bloquear la entrega de `UMC22`). Hasta el acta de cierre, la arquitectura de 4 salidas permanece **condicionada**, no garantizada.

### 5.4 Matriz de Unidades de Certificación, buffers y corridas `AC-08` (`RNF-07`, `RF-35`)
El módulo `:core-audio-bridge` mantiene un registro embebido de **Unidades de Certificación** (`deviceModel`, `androidBuild`, `interfaceModel`, `sampleRate`, `bufferFrames`, `isCertifiedUnit`). Al iniciar sesión, el usuario ve etiquetado el tamaño de buffer certificado de referencia; si selecciona manualmente un tamaño de buffer distinto, la UI muestra una advertencia visible y el log marca `isCertifiedUnit = false`.

Por cada **build de Android certificado** en el Xiaomi Redmi 10 (alimentado por hub USB-C con carga; 6 stems mono WAV 16/24-bit + 1 entrada física; procesamiento interno `float32`) se ejecutan **4 corridas independientes de 1 hora continua**:

| # | Interfaz | Frecuencia | Salidas / buses | Duración y pantalla | Buffer | Criterio | Estado |
| :---: | :--- | :---: | :---: | :--- | :--- | :--- | :--- |
| 1 | `UMC22` | `44.1 kHz` | 2 / 2 | 1 h: 30 min encendida + 30 min apagada | Buffer de referencia **registrado** para esa unidad | `0 xruns` totales (incluidos recuperados) | Habilitada (no bloqueada por `OD-01`) |
| 2 | `UMC22` | `48 kHz` | 2 / 2 | 1 h: 30 min encendida + 30 min apagada | Buffer de referencia **registrado** | `0 xruns` totales (incluidos recuperados) | Habilitada (no bloqueada por `OD-01`) |
| 3 | `UMC404HD` | `44.1 kHz` | 4 / 4 | 1 h: 30 min encendida + 30 min apagada | Buffer de referencia **registrado** | `0 xruns` totales (incluidos recuperados) | **Condicionada a `OD-01`** |
| 4 | `UMC404HD` | `48 kHz` | 4 / 4 | 1 h: 30 min encendida + 30 min apagada | Buffer de referencia **registrado** | `0 xruns` totales (incluidos recuperados) | **Condicionada a `OD-01`** |

Reglas de ejecución y dictamen:
- Cada corrida certifica la tupla completa `modelo + firmware/build + interfaz + frecuencia + tamaño de buffer`, compilada con **`minSdk = 30`, `targetSdk = 35`, `compileSdk = 35`**, incluyendo verificación de permisos FGS en manifiesto (`FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `FOREGROUND_SERVICE_MICROPHONE`), secuencia `FGS → AudioFocus → Stream` y manejo de fallo/pérdida de *Audio Focus* (`ERR-09`, `RF-36`).
- El log de certificación registra el tramo de pantalla encendida y el de pantalla apagada, el buffer efectivo y el conteo de *xruns* (incluidos recuperados).
- Cualquier tamaño de buffer adicional que se declare soportado es una **unidad de certificación adicional** y exige su propia corrida independiente de 1 hora con evidencia asociada.
- Durante `RNF-07` se registran métricas observacionales `RNF-08` (CPU máxima, RAM máxima, temperatura) sin umbral de fallo certificado en v1.0.
- Cada corrida cierra con evidencia (logs, configuración, buffer) y **dictamen PASS/FAIL**. Un *xrun*, incluido uno recuperado, falla la corrida.
- Las corridas 3 y 4 no pueden declararse certificadas mientras `OD-01` permanezca abierto.

---

## 6. Captura de audio: entrada mono y operación *full-duplex*

- **Selección de entrada física (`RF-29`):** El usuario elige un único canal de entrada mono disponible en la interfaz USB (p. ej. `Input 1` o `Input 2`).
- **Capacidad del *ring buffer* SPSC de captura:** El puente entre captura y mezcla utiliza un *ring buffer* SPSC preasignado de capacidad fija igual a **`4 × burstSize` frames** (p. ej., `256` frames para bursts de `64` frames o `512` frames para bursts de `128` frames), operando con un nivel objetivo nominal (*target fill*) de **`1` burst** para absorber *jitter* de planificación sin exceder el presupuesto *round-trip* de `≤ 12 ms`.
- **Política de sincronización por *frame* y detección de discontinuidades prolongadas:** Ambos streams se abren sobre la misma interfaz USB, mismo dominio de reloj hardware y **la misma tasa de muestreo** (`44.1` o `48 kHz`), sin conversión implícita de frecuencia ni SRC automático. Compartir interfaz y tasa nominal **no** se toma como prueba de correspondencia temporal perfecta en ejecución prolongada; la estrategia real de sincronización es la siguiente. El callback de **salida** actúa como maestro temporal:
  1. **Cebado inicial (*priming*) y consumo `1:1`:** Antes de habilitar la suma de la entrada física al `Monitor Bus`, se espera un cebado inicial de `1` burst en el *ring buffer* de captura; a partir de ese instante, cada periodo del callback de salida consume exactamente `burstSize` frames (`relación nominal 1:1`) de forma **no bloqueante** (`read(..., 0)` o lectura SPSC inmediata sin timeout).
  2. **Correlación temporal entrada/salida:** Cada periodo de salida avanza `renderedFramesTotal` en `burstSize`. El productor de captura incrementa `capturedFramesTotal` con los frames efectivamente recibidos. El desfase de alineación se calcula como `delta = capturedFramesTotal - renderedFramesTotal - primingOffset`, donde `primingOffset` es el número de frames cebados al arrancar el *full-duplex*. En el mismo periodo se observa el *fill* instantáneo del *ring buffer* y la continuidad de sellos temporales/bloques de captura. `delta` y *fill* son las referencias temporales que correlacionan ambos streams; no se infiere sincronía solo por el reloj USB común.
  3. **Desfase transitorio vs. acumulativo:**
     - **Transitorio:** el *fill* sale de la banda nominal `[0, 2 × burstSize]` y **regresa** al objetivo de `1` burst dentro de un número acotado de periodos (jitter de planificación). Si la recuperación implicó *underrun* u *overrun*, el evento se cuenta como *xrun*.
     - **Acumulativo (*drift* sostenido):** `|delta|` crece de forma sostenida a lo largo de una ventana de al menos `1 s` **sin** regresar al *fill* objetivo. Eso no es un pico aislado: indica desviación persistente entre captura y reproducción.
  4. **Subdesbordamiento (*underrun* de captura):** Si hay menos de `burstSize` frames disponibles, los faltantes se completan con silencio digital `0.0f` sin esperar en el hilo RT.
  5. **Desbordamiento (*overrun* o exceso de *backlog*):** Si el llenado supera el margen nominal (`> 2 × burstSize` o acumulación superior a `1` burst de margen tras la lectura), se drenan las muestras más antiguas hasta restablecer la alineación nominal de `1` burst, evitando crecimiento ilimitado de latencia.
  6. **Respuesta al *drift* sostenido, criterio de no conformidad y degradación controlada (RT-safe):**
     - El motor **no realiza SRC automático** (conversión de frecuencia de muestreo) ni bloquea jamás el callback RT.
     - Las correcciones por descarte de muestras antiguas (cuando el *fill* permanece alto) o inserción de silencio `0.0f` (cuando el *fill* permanece bajo) constituyen **recuperaciones de discontinuidad** para acotar la latencia, **no** una sincronización temporal perfecta entre captura y reproducción.
     - Cada corrección de discontinuidad incrementa `xrunCount` y emite un evento no bloqueante (`sustainedDrift`, `delta`, causa) hacia `TelemetryLogger`.
     - **Criterio de no conformidad (`AC-08`):** Si el *drift* persiste y produce correcciones repetidas, la corrida se declara **no conforme** y **no puede obtener `PASS` en `AC-08`** (`RNF-07`, que exige `0 xruns` totales incluidos los recuperados).
     - **Criterio de degradación en operación en vivo:** La degradación usa parámetros de ingeniería explícitos, con valores iniciales documentados y ajustables solo tras validación en el Redmi 10. **No** son umbrales de certificación: `AC-08` sigue fallando ante cualquier *xrun*.
       - `driftCorrectionWindowMs = 1000`: ventana móvil para contar correcciones de discontinuidad (alineada con la ventana de `1 s` usada para declarar *drift* sostenido).
       - `driftDegradeCount = 3`: si en esa ventana hay **3 o más** correcciones (`underrun`/`overrun`/descarte de muestras/inserción de silencio por *drift*), se activa la degradación de la entrada física.
       - `driftRecoverHoldMs = 2000`: la entrada se considera recuperada solo si, durante **2 s continuos**, no hay correcciones y el *fill* permanece en la banda nominal con objetivo de `1` burst.
     - **Activación:** al alcanzar `driftDegradeCount` dentro de `driftCorrectionWindowMs`, se silencia **únicamente** la inyección de la entrada física al `Monitor Bus` (`0.0f`), con aviso visible al usuario. La reproducción de stems hacia FOH permanece intacta. Se mantiene el acotamiento a `1` burst, se siguen contando *xruns*, no se bloquea el callback RT y no se inserta SRC.
     - **Reactivación:** tras `driftRecoverHoldMs` estable se repite el cebado de `1` burst y se vuelve a sumar la entrada física al Monitor. Si durante el *hold* reaparece una corrección, se reinicia el temporizador de recuperación.
     - Un cambio posterior de estos tres valores exige justificación de validación; no modifica el requisito SRS.
  7. **Registro estricto de *xruns* y discontinuidades:** Todo *underrun*, *overrun*, discontinuidad temporal o *drift* sostenido recuperado incrementa `xrunCount` (incluidos los recuperados) y envía un evento estructurado no bloqueante a `TelemetryLogger` (marca monotónica, causa y `delta`). El recuento combinado de entrada y salida alimenta `RNF-07`/`RNF-15`/`AC-08`; una discontinuidad recuperada sigue siendo *xrun*.
- **Procesamiento de entrada (`RF-30`):** Ganancia digital suavizada (`-∞` a `+6 dB`) + `Mute` rápido (`≤ 15 ms`), sumándose exclusivamente al **Monitor Bus** antes de la cadena Auto-Trim + Peak Limiter.
- **Degradación controlada sin `RECORD_AUDIO` (`RF-36`, `ERR-04`):** Si el permiso `RECORD_AUDIO` fue denegado o revocado, el backend abre únicamente el stream de salida (`mediaPlayback`), inyecta silencio digital exacto (`0.0f`) en el canal de entrada físico y muestra un aviso persistente con acceso rápido para conceder el permiso, sin detener la reproducción FOH.

---

## 7. Persistencia local, ingesta transaccional y modelo de datos

### 7.1 Separación de los tres ámbitos de estado

| Ámbito | Persistencia | Almacenamiento | Datos incluidos | Comportamiento ante cierre / recuperación USB |
| :--- | :---: | :--- | :--- | :--- |
| **1. Configuración persistente** | Permanente | Room/SQLite + `filesDir/stems/` + `filesDir/quarantine/` (privado, `allowBackup="false"`) | Canciones, `configVersion` (CAS), metadatos de stems, archivos WAV mono normalizados, ruteo FOH/Monitor 1:1, ganancias de fuente/envío (`REAL NULL` = `-∞`), `isSourceMuted`, `isMonitorMuted`, `allowClickToExternalOutput`, `isClickMuted`, configuración del Canal de Entrada Lógica (`selectedPhysicalInputIndex`, `inputGainDb`, `inputMuted`), setlists permanentes, journal `persistence_ops` y registros durables `quarantine_entries` *(esquema físico exhaustivo en §7.2)*. | Se conserva íntegra y se recarga en cada sesión. |
| **2. Estado volátil de sesión** | Solo RAM | `TransportStateMachine` / ViewModel | Estado `Solo` por bus, setlist temporal, posición de reproducción (`currentFrame`), estado de precarga. | Se descarta al cerrar la app; `Solo` se reinicia también al cambiar canción o tras recuperación USB/audio. |
| **3. Configuración de hardware** | Preferencias locales + validación en vivo | DataStore privado + re-enumeración USB | Última interfaz preferida, tasa de muestreo, tamaño de buffer seleccionado. | Se revalida obligatoriamente contra las capacidades reales del dispositivo USB conectado antes de habilitar `LOADING`/`READY`. |

### 7.2 Modelo físico de base de datos local (Room / SQLite, `schemaVersion = 1`)

**Configuración durable por conexión de SQLite/Room (`N-10`, `N-13`):**
1. **Modo de journal y sincronización fijados obligatoriamente:** La base de datos Room **DEBE** operar en **`journal_mode = WAL`** + **`synchronous = FULL` (`2`)** + **`foreign_keys = ON` (`1`)** efectivos en **todas las conexiones actuales y futuras** del pool, con exportación de esquema JSON activada (`exportSchema = true`).
   - *Justificación SQLite/Android:* En modos *rollback journal* (`DELETE`/`TRUNCATE`), SQLite advierte que `synchronous = FULL (2)` no siempre garantiza durabilidad de la última transacción ante corte de energía (exigiría `EXTRA (3)`). Por el contrario, en **`journal_mode = WAL` + `synchronous = FULL (2)`**, SQLite ejecuta `fsync()` sobre el archivo `-wal` en cada `COMMIT` antes de retornar, garantizando durabilidad completa frente a pérdida de batería o reinicio abrupto (`THR-04`). Android activa `synchronous = NORMAL (1)` por defecto cuando Room usa WAL (lo que puede perder commits recientes ante corte de energía); por ello se prohíbe dejar `RoomDatabase.JournalMode.AUTOMATIC` o `synchronous = NORMAL`.
2. **Prohibición de configuración solo en `onOpen`:** Queda **prohibido** confiar en `PRAGMA synchronous = FULL` o `PRAGMA foreign_keys = ON` ejecutados únicamente dentro de `RoomDatabase.Callback.onOpen`, porque ese callback se ejecuta sobre una sola conexión y **no** actualiza `SQLiteDatabaseConfiguration` para el resto de conexiones actuales o futuras del pool WAL.
3. **Mecanismo obligatorio por conexión (Android `minSdk 30`–`targetSdk 35`):**
   - **Ruta Android Framework (`SupportSQLiteOpenHelper.Factory`):** (a) Fijar explícitamente `RoomDatabase.Builder.setJournalMode(RoomDatabase.JournalMode.WRITE_AHEAD_LOGGING)` (impidiendo degradación silenciosa a `TRUNCATE` en dispositivos de baja RAM); (b) inyectar en `RoomDatabase.Builder.openHelperFactory(...)` una `SupportSQLiteOpenHelper.Factory` dedicada que construya `SQLiteOpenHelper` mediante `SQLiteDatabase.OpenParams.Builder` (API 28+) configurando `addOpenFlags(SQLiteDatabase.ENABLE_WRITE_AHEAD_LOGGING)`, `setJournalMode("WAL")` (`SQLiteDatabase.JOURNAL_MODE_WAL` en API 33+) y `setSynchronousMode("FULL")` (`SQLiteDatabase.SYNC_MODE_FULL` en API 33+, preservando `"FULL"` aunque Room invoque `setWriteAheadLoggingEnabled(true)`); y (c) invocar **`db.setForeignKeyConstraintsEnabled(true)`** dentro de `SQLiteOpenHelper.onConfigure(db)`. Android persiste estos tres ajustes en `SQLiteDatabaseConfiguration`, garantizando que `SQLiteConnectionPool` los aplique a **todas las conexiones actuales y futuras** del pool (primaria, lectoras concurrentes y conexiones reabiertas tras *idle timeout*).
   - **Ruta alternativa `SQLiteDriver` (Room 2.7+ / `BundledSQLiteDriver`, si se adopta):** Envolver el driver en un `SQLiteDriver` decorador que ejecute `PRAGMA journal_mode = WAL;`, `PRAGMA synchronous = FULL;` y `PRAGMA foreign_keys = ON;` dentro de `open(fileName)` sobre **cada** `SQLiteConnection` recién creada antes de entregarla al pool de Room.
4. **Verificación efectiva obligatoria:** El almacén ejecuta un chequeo *fail-fast* de durabilidad al abrirse (`verifyDatabaseDurabilityConfig()`) y la prueba instrumentada **`TST-API-13-SQLITE-DURABILITY`** verifica dentro de las conexiones reales del pool que ejecutan transacciones concurrentes (y tras cierre/reapertura) que `PRAGMA journal_mode == "wal"`, `PRAGMA synchronous == 2` (`FULL`) y `PRAGMA foreign_keys == 1` (`ON`).

Todas las tablas, claves primarias, claves foráneas, cascadas, índices y campos persistentes exigidos por `DAT-01..05` y `API-05` se especifican a continuación:

| Tabla | Clave primaria | Columnas y tipos SQLite | Claves foráneas, cascadas, restricciones e índices |
| :--- | :---: | :--- | :--- |
| **`songs`** | `song_id TEXT NOT NULL` (UUID) | `title TEXT NOT NULL`, `sample_rate INTEGER NOT NULL` (`CHECK (sample_rate IN (44100, 48000))`), `duration_frames INTEGER NOT NULL`, `allow_click_to_external_output INTEGER NOT NULL DEFAULT 0`, `is_click_muted INTEGER NOT NULL DEFAULT 0`, `selected_physical_input_index INTEGER NULL`, `input_gain_db REAL NULL DEFAULT 0.0` (`CHECK (input_gain_db IS NULL OR (input_gain_db > -1e308 AND input_gain_db <= 6.0))`), `input_muted INTEGER NOT NULL DEFAULT 0`, `config_version INTEGER NOT NULL DEFAULT 1`, `created_at INTEGER NOT NULL`, `updated_at INTEGER NOT NULL` | Eliminación en cascada **dentro de Room** sobre `stems`, `bus_routes`, `mix_sends` y `setlist_items`. `input_gain_db = NULL` codifica `-∞` (silencio exacto `0.0f`, §7.2.2). `config_version` se incrementa atómicamente (`+1`) en cada `API-05.save()` validado por CAS optimista (`QA-03`). El borrado físico de `filesDir/stems/<song_id>/` **no** forma parte de SQLite: se coordina con `persistence_ops` (§7.3). |
| **`persistence_ops`** | `tx_id TEXT NOT NULL` (UUID) | `op_type TEXT NOT NULL` (`IMPORT`/`DELETE`), `song_id TEXT NOT NULL`, `state TEXT NOT NULL` (`PENDING` / `COMMITTED` / `ROLLBACK_REQUIRED` / `ROLLED_BACK` / `QUARANTINED` / `QUARANTINE_RESOLVED`), `payload_json TEXT NULL`, `created_at INTEGER NOT NULL`, `updated_at INTEGER NOT NULL` | Índice `IDX_persistence_ops_state_created (state, created_at)`. Sin FK hacia `songs` para preservar trazabilidad de operaciones revertidas, eliminadas, en cuarentena o resueltas (`QUARANTINE_RESOLVED`, `N-11`). Journal persistente de recuperación al arranque. |
| **`quarantine_entries`** | `quarantine_id TEXT NOT NULL` (UUID) | `tx_id TEXT NULL`, `song_id TEXT NULL`, `origin_op TEXT NOT NULL` (`IMPORT` / `DELETE` / `ORPHAN`), `quarantine_path TEXT NOT NULL` (`quarantine/<quarantine_id>/`), `reason_code TEXT NOT NULL`, `status TEXT NOT NULL DEFAULT 'OPEN'` (`OPEN` / `PURGING` / `PURGED`), `created_at INTEGER NOT NULL`, `updated_at INTEGER NOT NULL`, `resolved_at INTEGER NULL` | `FK (tx_id) REFERENCES persistence_ops(tx_id) ON DELETE SET NULL`. Índices `IDX_quarantine_status_created (status, created_at)`, `IDX_quarantine_song (song_id)` e `IDX_quarantine_tx_status (tx_id, status)` (consulta rápida de hermanas activas al purgar, `N-11`). Contrato durable y purga recuperable (§7.3.5). |
| **`stems`** | `stem_id TEXT NOT NULL` (UUID) | `song_id TEXT NOT NULL`, `name TEXT NOT NULL`, `is_click_track INTEGER NOT NULL DEFAULT 0`, `relative_wav_path TEXT NOT NULL`, `bit_depth INTEGER NOT NULL` (`CHECK (bit_depth IN (16, 24))`), `file_size_bytes INTEGER NOT NULL`, `source_gain_db REAL NULL DEFAULT 0.0` (`CHECK (source_gain_db IS NULL OR (source_gain_db > -1e308 AND source_gain_db <= 6.0))`), `is_source_muted INTEGER NOT NULL DEFAULT 0` | `FK (song_id) REFERENCES songs(song_id) ON DELETE CASCADE`. Restricción `UNIQUE (song_id, stem_id)` (habilita FK compuesta desde `mix_sends`). Índice parcial `UNIQUE (song_id) WHERE is_click_track = 1` (máximo 1 Click Track por canción). Índice `IDX_stems_song (song_id)`. `source_gain_db = NULL` codifica `-∞` (§7.2.2). Máximo `6` stems por `song_id` validado en dominio y transacción Room. |
| **`bus_routes`** | `(song_id, bus_type)` | `song_id TEXT NOT NULL`, `bus_type TEXT NOT NULL` (`FOH_1`, `FOH_2`, `FOH_3`, `MONITOR`), `physical_output_index INTEGER NULL`, `bus_master_gain_db REAL NOT NULL DEFAULT 0.0` *(interno fijo `0.0` en v1.0, no expuesto en UI)* | `FK (song_id) REFERENCES songs(song_id) ON DELETE CASCADE`. Índice parcial `UNIQUE (song_id, physical_output_index) WHERE physical_output_index IS NOT NULL` (garantiza exclusividad física 1:1 en SQLite). |
| **`mix_sends`** | `(song_id, stem_id, bus_type)` | `song_id TEXT NOT NULL`, `stem_id TEXT NOT NULL`, `bus_type TEXT NOT NULL`, `send_gain_db REAL NULL` (`CHECK (send_gain_db IS NULL OR (send_gain_db > -1e308 AND send_gain_db <= 6.0))`), `is_muted INTEGER NOT NULL DEFAULT 0` | `FK (song_id, stem_id) REFERENCES stems(song_id, stem_id) ON DELETE CASCADE` **y** `FK (song_id, bus_type) REFERENCES bus_routes(song_id, bus_type) ON DELETE CASCADE` (garantiza en BD que el stem y el bus pertenecen a la misma canción). `send_gain_db = NULL` codifica `-∞` (§7.2.2). Índices `IDX_mix_sends_song_bus (song_id, bus_type)` e `IDX_mix_sends_stem (stem_id)`. |
| **`setlists`** | `setlist_id TEXT NOT NULL` (UUID) | `name TEXT NOT NULL`, `created_at INTEGER NOT NULL`, `updated_at INTEGER NOT NULL` | Solo setlists permanentes (setlist temporal vive exclusivamente en RAM). |
| **`setlist_items`** | `(setlist_id, position)` | `setlist_id TEXT NOT NULL`, `position INTEGER NOT NULL`, `song_id TEXT NOT NULL` | `FK (setlist_id) REFERENCES setlists(setlist_id) ON DELETE CASCADE` y `FK (song_id) REFERENCES songs(song_id) ON DELETE CASCADE`. Índice `IDX_setlist_items_song (song_id)`. Reordenamiento atómico dentro de transacción Room. |

#### 7.2.1 Mapeo exhaustivo `SongConfiguration` → Room y política de migraciones

| Campo persistente de `SongConfiguration` (`API-05`) | Tabla y columna Room | Valor por defecto (`applyDefaults`) |
| :--- | :--- | :--- |
| `songId`, `title`, `sampleRateHz`, `durationFrames` | `songs.song_id`, `songs.title`, `songs.sample_rate`, `songs.duration_frames` | Definidos en ingesta (`API-02`) |
| `configVersion` | `songs.config_version` | `1` (incremento `+1` atómico por `save()`) |
| `allowClickToExternalOutput` | `songs.allow_click_to_external_output` | `0` (`false`) |
| `isClickMuted` | `songs.is_click_muted` | `0` (`false`) |
| `selectedPhysicalInputIndex` | `songs.selected_physical_input_index` | `NULL` (sin entrada seleccionada) |
| `inputGainDb` | `songs.input_gain_db` (`REAL NULL`) | `0.0` (`0 dB`; `NULL` = `-∞`) |
| `inputMuted` | `songs.input_muted` | `0` (`false`) |
| `stems[].{stemId, name, relativeWavPath, isClickTrack, sourceGainDb, isSourceMuted}` | `stems.{stem_id, name, relative_wav_path, is_click_track, source_gain_db, is_source_muted}` | `source_gain_db = 0.0` (`NULL` = `-∞`), `is_source_muted = 0` |
| `busRoutes[].{busType, physicalOutputIndex, busMasterGainDb}` | `bus_routes.{bus_type, physical_output_index, bus_master_gain_db}` | FOH: `NULL`, Monitor: asignado, `bus_master_gain_db = 0.0` |
| `mixSends[].{stemId, busType, sendGainDb, isMuted}` | `mix_sends.{stem_id, bus_type, send_gain_db, is_muted}` (con `mix_sends.song_id`) | Click→FOH: sin envío; Monitor: `0.0 dB` (`NULL` = `-∞`), `is_muted = 0` |
| `soloMask[busType]` | **No mapeado (volátil en RAM)** | Desactivado al cargar/reiniciar |

#### 7.2.2 Codificación uniforme de `-∞` y conversión lineal exacta (`N-03`)
Todas las ganancias persistentes (`stems.source_gain_db`, `mix_sends.send_gain_db` y `songs.input_gain_db`) comparten exactamente la misma representación y regla de conversión:
1. **Dominio (`GainDb`):** Tipo sellado `GainDb.NegativeInfinity` (`-∞`) | `GainDb.Finite(db: Float)` donde `db.isFinite() && db <= 6.0f`. Quedan rechazados `NaN`, `+Infinity`, `-Infinity` como `Float` y cualquier valor `> +6.0 dB` (`API-ERR-GAIN-RANGE`). Queda **prohibido** codificar `-∞` como un número finito aproximado (p. ej. `-144.0 dB`, que produce amplitud distinta de cero).
2. **Persistencia Room/SQLite:** `GainDb.NegativeInfinity` se persiste exclusivamente como **`NULL`**; `GainDb.Finite(db)` se persiste como `REAL` finito (normalizando `-0.0` a `+0.0`).
3. **Huella `contentFingerprint`:** `GainDb.NegativeInfinity` se serializa con el marcador canónico `"NEG_INF"`; `GainDb.Finite(db)` se serializa con los bits IEEE-754 canónicos de `Float` tras normalizar `-0.0f` → `+0.0f`.
4. **Conversión lineal en JNI / Motor DSP C++:** `GainDb.NegativeInfinity` (`NULL`) produce exactamente **`0.0f`** (silencio digital bit a bit exacto). `GainDb.Finite(db)` produce `std::pow(10.0f, db / 20.0f)` (`0.0 dB` = `1.0f`; `+6.0 dB` = `1.9952623f`).

**Política de migraciones Room:**
1. **`schemaVersion = 1`** constituye el esquema inicial de producción v1.0 con todas las columnas, FKs e índices anteriores.
2. Queda **prohibido** usar `fallbackToDestructiveMigration()` en builds *release* para impedir la pérdida silenciosa de la biblioteca del músico.
3. Toda evolución futura (`vN → vN+1`) **DEBE** proveer una `Migration(N, N+1)` explícita, idempotente, probada con `MigrationTestHelper` sobre esquemas JSON exportados y preservando `PRAGMA foreign_keys = ON`.

### 7.3 Pipeline de ingesta y eliminación con consistencia recuperable (`CTRL-P01`, `CTRL-P02`, `RF-05`, `RF-12`, `RNF-12`)

Room/SQLite y el sistema de archivos son mecanismos independientes. La arquitectura **no** declara una transacción ACID única que los cubra. Armonizando con `RF-05`, `RF-12` y `RNF-12` (SRS `v2.13`), el **punto de commit normativo** es la transacción SQLite de Room (`journal_mode = WAL` + `synchronous = FULL (2)` efectivo por conexión, §7.2) que aplica el cambio en Biblioteca y marca `persistence_ops.state = COMMITTED` en una sola transacción atómica: todo fallo **previo** al punto de commit (`PENDING`/`ROLLBACK_REQUIRED`) revierte íntegramente el estado original y **jamás** puede promoverse a `COMMITTED`; todo fallo **posterior** al punto de commit (`COMMITTED` confirmado en SQLite) se completa hacia adelante en la recuperación al arranque; y todo estado ambiguo o contradictorio con la atomicidad de SQLite se preserva en **cuarentena durable** (§7.3.5) sin borrado por inferencia.

**Protocolo normativo POSIX de durabilidad de archivos y directorios (`fsyncDir`, `N-10`):** Conforme a `fsync(2)` en Linux/Android (ext4/f2fs sobre eMMC), sincronizar un archivo persiste su contenido/inodo pero **no** garantiza la persistencia de las entradas de directorio (*dentries*) tras una pérdida de batería o reinicio abrupto (`THR-04`). Dado que `java.io.File` no expone `fsync` sobre directorios, `:core-data` **DEBE** proveer un helper nativo/POSIX `fsyncDir(path)` (`open(path, O_RDONLY | O_DIRECTORY)` → `fsync(fd)` → `close(fd)`, o `Os.open`/`Os.fsync`) y aplicar obligatoriamente estas tres barreras de ordenamiento:
1. **Creación de archivos/subdirectorios:** `fsync(file_fd)` para cada archivo creado → `fsyncDir(new_subdir)` → `fsyncDir(parent_dir)`.
2. **Renombre (`rename(src, dst)` dentro de `filesDir`):** inmediatamente después de `rename()`, ejecutar **`fsyncDir(parent(dst))`** y **`fsyncDir(parent(src))`** (cuando `parent(src) != parent(dst)`) **antes** de cualquier transacción SQLite que asuma la mutación (`commitImport`, `commitDelete`, registro de cuarentena o rollback).
3. **Eliminación (`unlink` / `rmdir` recursivo):** tras completar la eliminación de los hijos y del directorio objetivo, ejecutar **`fsyncDir(parent(deleted_path))`** **antes** de registrar en SQLite el estado terminal correspondiente (`ROLLED_BACK`, cierre tras `purgeTrashAfterCommit`, o `PURGED` en cuarentena).

#### 7.3.1 Importación (`RF-05`)
1. **Apertura solo lectura (SAF):** Se abre el `InputStream` del archivo externo sin solicitar permisos de escritura externos (`RF-04`).
2. **Validación defensiva de cabecera y límites estructurales (`WavParser`, `N-06`, `N-12`):** Toda aritmética de desplazamientos y tamaños se ejecuta en **enteros de 64-bit sin signo (`uint64_t` / `Long` con comprobación de desbordamiento)** verificando de forma normativa:
   - **Contenedor `RIFF`/`WAVE`:** `fileSize ≥ 44`, firma `RIFF` en byte `0`, tipo `WAVE` en byte `8`, y `8 + riffChunkSize ≤ fileSize` (definiendo `riffEnd = 8 + riffChunkSize` sin desbordamiento).
   - **Recorrido acotado de *chunks*:** Para cada *chunk* visitado (`chunkId[4]`, `chunkSize`), comprobar `offset + 8 ≤ riffEnd`, `payloadEnd = offset + 8 + chunkSize ≤ riffEnd`, y avanzar al siguiente *chunk* sumando *padding* de alineación de palabra RIFF (`nextOffset = payloadEnd + (chunkSize & 1)` sin superar `riffEnd`). Rechazar archivos con más de `MAX_UNKNOWN_CHUNKS = 64` *chunks* desconocidos o *chunks* duplicados/corruptos (`fmt `/`data`).
   - **Formato PCM sin comprimir (`RF-01`, `RF-02`) y coherencia de `fmt `:**
     - **PCM clásico (`AudioFormat == 1`, `WAVE_FORMAT_PCM`):** `fmtChunkSize ≥ 16`; si `fmtChunkSize ≥ 18`, leer `cbSize` y verificar `18 + cbSize ≤ fmtChunkSize`.
     - **PCM extensible (`AudioFormat == 0xFFFE`, `WAVE_FORMAT_EXTENSIBLE`):** `fmtChunkSize ≥ 40`, `cbSize ≥ 22`, **`18 + cbSize ≤ fmtChunkSize`**, `SubFormat` igual al GUID `KSDATAFORMAT_SUBTYPE_PCM` (`{00000001-0000-0010-8000-00AA00389B71}`), `ValidBitsPerSample == BitsPerSample ∈ {16, 24}` y **lista blanca estricta de `dwChannelMask` compatible con mono y downmix `0.5*(L+R)` (`N-12`)**:
       - Para **`NumChannels == 1` (mono):** se admiten exclusivamente **`0x00000000`** (canal mono directo sin posición espacial asignada) o **`0x00000004`** (`SPEAKER_FRONT_CENTER` / `KSAUDIO_SPEAKER_MONO`).
       - Para **`NumChannels == 2` (estéreo):** se admiten exclusivamente **`0x00000000`** (par directo interpretado en orden estándar canal 0 = `L`, canal 1 = `R`, equivalente a `WAVE_FORMAT_PCM`) o **`0x00000003`** (`SPEAKER_FRONT_LEFT | SPEAKER_FRONT_RIGHT` / `KSAUDIO_SPEAKER_STEREO`, orden garantizado por Microsoft: canal 0 = Front Left `L`, canal 1 = Front Right `R`).
       - Cualquier otra máscara —incluyendo máscaras mono como `0x00000001` (`FL`) o `0x00000008` (`LFE`), combinaciones de 2 bits distintas de `L/R` como `0x00000009` (`FL|LFE`), `0x00000005` (`FL|FC`), `0x00000030` (`BL|BR`) o `0x00000600` (`SL|SR`), o cualquier bit reservado/desconocido como `0x80000003`— **DEBE rechazarse con `ERR-05`**.
     - Parámetros obligatorios en ambas variantes: `NumChannels ∈ {1, 2}`, `SampleRate ∈ {44100, 48000}`, `BitsPerSample ∈ {16, 24}`, `BlockAlign == NumChannels * (BitsPerSample / 8)`, `ByteRate == SampleRate * BlockAlign` y coherencia de tasa con el resto de stems de la canción.
   - **Límites y alineación de *frames* del *chunk* `data`:** Debe existir un *chunk* `fmt ` válido antes de decodificar `data`, verificando `dataOffset + dataChunkSize ≤ riffEnd ≤ fileSize`, **`dataChunkSize > 0`** (rechazar stems vacíos de 0 *frames*) y **`dataChunkSize % BlockAlign == 0`** (número entero de *frames* completos, rechazando truncamientos parciales).
   - Cualquier incumplimiento (IEEE Float `AudioFormat == 3` o `KSDATAFORMAT_SUBTYPE_IEEE_FLOAT`, códecs comprimidos, `ValidBitsPerSample != BitsPerSample`, `18 + cbSize > fmtChunkSize`, `dwChannelMask` fuera de la lista blanca, `dataChunkSize == 0`, `dataChunkSize % BlockAlign != 0`, >2 canales o *chunk* fuera de límites) se rechaza con `ERR-05`.
3. **Normalización y downmix mono único (`RF-04`, `OD-07`):** Si es estéreo, se convierte a mono mediante $Mono = 0.5(L+R)$ en `float32`/`float64` con *clamping* estricto y redondeo determinista a la profundidad de bits de salida, escribiendo siempre el archivo privado en formato WAV PCM mono canónico **`AudioFormat == 1` (`WAVE_FORMAT_PCM`)**.
4. **Journal `PENDING`:** Se inserta `persistence_ops(tx_id, IMPORT, song_id, PENDING)` con un `song_id` UUID nuevo **antes** de publicar la canción en Biblioteca.
5. **Escritura temporal durable con marcador de propiedad:** Se escriben los WAV mono, metadatos de trabajo y archivo marcador `.tx_id` (conteniendo `tx_id` y `song_id`) en `filesDir/tmp/<tx_id>/`, ejecutando `fsync(file_fd)` sobre cada archivo seguido de **`fsyncDir(filesDir/tmp/<tx_id>)`** y **`fsyncDir(filesDir/tmp)`**.
6. **Publicación durable de archivos (`N-10`):** `rename` atómico de `filesDir/tmp/<tx_id>/` → `filesDir/stems/<song_id>/`, seguido obligatoriamente de **`fsyncDir(filesDir/stems)`** y **`fsyncDir(filesDir/tmp)`** **antes** de iniciar el paso 7.
7. **Commit Room (punto de commit):** En una **única transacción SQLite atómica (`PRAGMA synchronous = FULL`)** se inserta el grafo completo (`songs`, `stems`, `bus_routes`, `mix_sends`) **y** se actualiza `persistence_ops.state = COMMITTED`. Tras el commit se elimina `filesDir/stems/<song_id>/.tx_id` y se ejecuta **`fsyncDir(filesDir/stems/<song_id>)`**.
8. **Fallo previo al commit o falta de espacio:** Journal → `ROLLBACK_REQUIRED`; se elimina `tmp/<tx_id>/` + **`fsyncDir(filesDir/tmp)`** y, si existe con marcador `.tx_id` coincidente, `stems/<song_id>/` + **`fsyncDir(filesDir/stems)`**; no queda canción visible; solo tras sincronizar los directorios padre se marca `ROLLED_BACK`.

#### 7.3.2 Eliminación (`RF-12`)
1. Journal `PENDING` con `op_type = DELETE` y `song_id`.
2. **Traslado durable a *trash* (`N-10`):** `rename` de `filesDir/stems/<song_id>/` → `filesDir/trash/<tx_id>/` (**no** `unlink` inmediato), seguido obligatoriamente de **`fsyncDir(filesDir/trash)`** y **`fsyncDir(filesDir/stems)`** **antes** del paso 3, de modo que los WAV sigan restaurables incluso ante corte de energía.
3. Transacción Room (`PRAGMA synchronous = FULL`): cascada de canción/referencias **y** journal `COMMITTED` en la misma transacción SQLite.
4. Solo tras `COMMITTED` se elimina recursivamente `filesDir/trash/<tx_id>/` seguido de **`fsyncDir(filesDir/trash)`**.
5. Si falla **antes** del commit Room: se restaura `rename(filesDir/trash/<tx_id>/, filesDir/stems/<song_id>/)` + **`fsyncDir(filesDir/stems)`** + **`fsyncDir(filesDir/trash)`** antes de marcar `ROLLED_BACK`, conservando la canción íntegra.
6. Si falla **después** del commit Room: la canción ya no está en Biblioteca; la recuperación completa el borrado de `trash/<tx_id>/` + **`fsyncDir(filesDir/trash)`**.

#### 7.3.3 Recuperación al iniciar la aplicación y reconciliación de huérfanos (`N-02`, `N-04`, `N-11`)
Al arrancar, **antes** de exponer la Biblioteca a la UI, `API-13.recoverOnStartup()` ejecuta tres fases deterministas:
- **Fase A (Journal `persistence_ops`):** Recorre en orden cronológico todas las entradas no terminales (`PENDING`, `COMMITTED`, `ROLLBACK_REQUIRED`, `ROLLED_BACK`, `QUARANTINED`; las entradas en estado terminal **`QUARANTINE_RESOLVED`** no requieren acción de recuperación y solo participan en la retención histórica) evaluando cuatro predicados observables:
  - **Room (`Completo` / `Parcial` / `Ausente`):** integridad del grafo completo de `song_id` (`songs`, `stems`, `bus_routes`, `mix_sends`).
  - **`stems` (`Presente` / `Incompleto` / `Ausente`):** estado de `filesDir/stems/<song_id>/`, marcador `.tx_id` y verificación de los WAV esperados.
  - **`trash` (`Presente` / `Ausente`):** existencia de `filesDir/trash/<tx_id>/` (en operaciones `DELETE`).
  - **`tmp` (`Presente` / `Ausente`):** existencia de `filesDir/tmp/<tx_id>/` (en operaciones `IMPORT`).
- **Fase B (Reconciliación de cuarentena durable y purgas interrumpidas):** Escanea `filesDir/quarantine/*` frente a `quarantine_entries` (`OPEN`, `PURGING`, `PURGED`, §7.3.5) para completar hacia adelante purgas `PURGING` interrumpidas, redescubrir entradas tras cualquier corte y reportar todas las entradas `OPEN` (indicando `artifactsMissing = true` si faltara su directorio en disco) en `RecoveryReport.quarantined[]`.
- **Fase C (Pasada de huérfanos):** Limpia únicamente directorios sin referencia en `persistence_ops` (abiertos/cuarentenados) **ni** en `quarantine_entries(status IN ('OPEN', 'PURGING'))`, aplicando **`fsyncDir`** sobre el directorio padre tras cada limpieza.

**Invariante fundamental del punto de commit (`N-02`):** Como el cambio del grafo Room y `persistence_ops.state = COMMITTED` ocurren en la **misma transacción SQLite atómica**, **ninguna** entrada en estado `PENDING` o `ROLLBACK_REQUIRED` puede promoverse a `COMMITTED`. Cualquier combinación donde Room refleje un efecto contradictorio con `persistence_ops.state` (p. ej., `IMPORT / PENDING` con `Room == Completo`, o `DELETE / PENDING` / `DELETE / ROLLBACK_REQUIRED` con `Room == Ausente`) se clasifica obligatoriamente como **contradicción / inconsistencia recuperable en cuarentena durable (`QUARANTINED`)**, jamás como éxito ni con borrado destructivo por inferencia.

**Matriz exhaustiva de recuperación para `IMPORT` (`trash` no aplica):**

| Estado del journal | Room | `stems` | `tmp` | Acción determinista |
| :--- | :---: | :---: | :---: | :--- |
| **`IMPORT / PENDING`** | Completo | Presente | Cualquiera | **Cuarentena (`QUARANTINED`):** contradicción con la transacción atómica del paso 7 (`Room` existe pero el journal sigue `PENDING`); **no** marcar `COMMITTED` ni borrar Room/`stems`; mover `tmp/<tx_id>/` (si existe) a cuarentena durable (§7.3.5) y declarar inconsistencia recuperable. |
| **`IMPORT / PENDING`** | Completo | Incompleto / Ausente | Cualquiera | **Cuarentena (`QUARANTINED`):** contradicción con el paso 7; marcar canción `SONG_ERROR` (`ERR-06`), no borrar Room, mover `tmp/<tx_id>/` (si existe) a cuarentena durable y declarar inconsistencia recuperable. |
| **`IMPORT / PENDING`** | Parcial | Cualquiera | Cualquiera | **Cuarentena (`QUARANTINED`):** contradicción con la atomicidad SQLite; mover `stems`/`tmp` (si existen) a cuarentena durable sin borrar registros por inferencia y no exponer canción parcial. |
| **`IMPORT / PENDING`** | Ausente | Presente / Incompleto | Cualquiera | **Revertir o Cuarentena:** fallo previo al commit Room tras el paso 6 (*rename*); **nunca** promover a `COMMITTED`. Si el marcador `.tx_id` confirma trazabilidad exclusiva a este `tx_id` no confirmado, eliminar `stems/<song_id>/` y `tmp/<tx_id>/` → `ROLLED_BACK`; si no puede verificarse pertenencia exclusiva, mover `stems` (y `tmp` si existe) a cuarentena durable → `QUARANTINED`. |
| **`IMPORT / PENDING`** | Ausente | Ausente | Presente / Ausente | **Revertir:** fallo previo al paso 6; borrar `tmp/<tx_id>/` (si existe) → `ROLLED_BACK`. |
| **`IMPORT / COMMITTED`** | Completo | Presente | Cualquiera | **Completar (*roll-forward*):** limpiar `tmp/<tx_id>/` residual y marcador `.tx_id` (si existen) y archivar journal. |
| **`IMPORT / COMMITTED`** | Completo | Incompleto / Ausente | Cualquiera | **Cuarentena (`QUARANTINED`):** contradicción post-commit; no borrar Room ni inventar WAV; aislar canción en `SONG_ERROR` (`ERR-06`), mover `tmp/<tx_id>/` (si existe) a cuarentena durable y declarar inconsistencia recuperable. |
| **`IMPORT / COMMITTED`** | Parcial / Ausente | Cualquiera | Cualquiera | **Cuarentena (`QUARANTINED`):** contradicción con `COMMITTED` en SQLite; preservar cualquier `stems`/`tmp` en cuarentena durable sin reconstruir ni borrar por inferencia y no exponer canción parcial. |
| **`IMPORT / ROLLBACK_REQUIRED`** | Completo / Parcial | Cualquiera | Cualquiera | **Cuarentena (`QUARANTINED`):** contradicción con el estado de reversión; no borrar Room ni `stems` válidos; aislar `SONG_ERROR` si `Room` es completo sin WAV; mover artefactos conflictivos (`tmp` / `stems` parciales) a cuarentena durable y declarar inconsistencia recuperable. |
| **`IMPORT / ROLLBACK_REQUIRED`** | Ausente | Presente / Incompleto | Cualquiera | **Revertir o Cuarentena:** limpiar `tmp/<tx_id>/`; eliminar `stems/<song_id>/` únicamente si el marcador `.tx_id` verifica pertenencia exclusiva a este `tx_id` → `ROLLED_BACK`; de lo contrario mover `stems` a cuarentena durable → `QUARANTINED`. |
| **`IMPORT / ROLLBACK_REQUIRED`** | Ausente | Ausente | Presente / Ausente | **Revertir:** borrar `tmp/<tx_id>/` (si existe) → `ROLLED_BACK`. |
| **`IMPORT / ROLLED_BACK`** | Ausente | Ausente | Presente / Ausente | **Completar limpieza:** eliminar `tmp/<tx_id>/` residual (si existe) y depurar registro histórico según política de retención. |
| **`IMPORT / ROLLED_BACK`** | Ausente | Presente / Incompleto | Cualquiera | **Revertir o Cuarentena:** limpiar `tmp/<tx_id>/`; eliminar `stems/<song_id>/` solo si el marcador `.tx_id` prueba pertenencia exclusiva al `tx_id` revertido; ante cualquier duda mover a cuarentena durable → `QUARANTINED`. |
| **`IMPORT / ROLLED_BACK`** | Completo / Parcial | Cualquiera | Cualquiera | **Cuarentena (`QUARANTINED`):** contradicción entre `ROLLED_BACK` y presencia en Room; conservar Room/`stems` sin borrado destructivo, mover `tmp/<tx_id>/` a cuarentena durable y declarar inconsistencia recuperable (`SONG_ERROR` si faltan WAV). |
| **`IMPORT / QUARANTINED`** | Cualquiera | Cualquiera | Cualquiera | **Mantener cuarentena:** preservar entradas en `quarantine_entries(status IN ('OPEN', 'PURGING'))` hasta resolución explícita del usuario (§7.3.5). |
| **`IMPORT / QUARANTINE_RESOLVED`** | Cualquiera | Cualquiera | Cualquiera | **Terminal (sin acción):** todas las entradas de cuarentena vinculadas a `tx_id` fueron purgadas explícitamente (`PURGED`); depurar según política de retención histórica (§7.3.5). |

**Matriz exhaustiva de recuperación para `DELETE` (`tmp` no aplica):**

| Estado del journal | Room | `stems` | `trash` | Acción determinista |
| :--- | :---: | :---: | :---: | :--- |
| **`DELETE / PENDING`** | Completo | Presente | Ausente | **Revertir:** fallo previo al paso 2 (*rename* a `trash`); conservar `stems` y marcar `ROLLED_BACK`. |
| **`DELETE / PENDING`** | Completo | Incompleto / Ausente | Presente | **Revertir o Cuarentena:** fallo previo al commit Room tras el paso 2; verificar integridad de `trash/<tx_id>/` y restaurar `trash/<tx_id>/` → `stems/<song_id>/` → `ROLLED_BACK` (si `trash` está corrupto, mover a cuarentena durable → `QUARANTINED` + `SONG_ERROR`). |
| **`DELETE / PENDING`** | Completo | Presente | Presente | **Cuarentena (`QUARANTINED`):** duplicidad inesperada (`stems` y `trash` presentes); conservar `stems` íntegros, mover `trash/<tx_id>/` a cuarentena durable y declarar inconsistencia recuperable. |
| **`DELETE / PENDING`** | Completo | Incompleto / Ausente | Ausente | **Cuarentena (`QUARANTINED`):** no inventar WAV ni borrar Room; aislar canción en `SONG_ERROR` (`ERR-06`) y registrar `QUARANTINED`. |
| **`DELETE / PENDING`** | Parcial / Ausente | Cualquiera | Cualquiera | **Cuarentena (`QUARANTINED`):** contradicción con la transacción atómica del paso 3 (`Room` ya no está completo pero el journal sigue `PENDING`); **prohibido** marcar `COMMITTED` o eliminar `trash/<tx_id>/`; mover `stems`/`trash` existentes a cuarentena durable y declarar inconsistencia recuperable. |
| **`DELETE / COMMITTED`** | Ausente | Ausente | Presente / Ausente | **Completar (*roll-forward*):** borrado confirmado en SQLite; eliminar `trash/<tx_id>/` (si existe) y archivar journal. |
| **`DELETE / COMMITTED`** | Ausente | Presente / Incompleto | Cualquiera | **Cuarentena (`QUARANTINED`):** contradicción post-commit; no borrar `stems` a ciegas; mover `stems` (y `trash` si existe) a cuarentena durable y declarar inconsistencia recuperable. |
| **`DELETE / COMMITTED`** | Completo / Parcial | Cualquiera | Cualquiera | **Cuarentena (`QUARANTINED`):** contradicción entre journal `COMMITTED` y presencia en Room; no borrar archivos ni registros, aislar canción (`SONG_ERROR`) y mover `trash` (si existe) a cuarentena durable. |
| **`DELETE / ROLLBACK_REQUIRED`** | Completo | Incompleto / Ausente | Presente | **Revertir o Cuarentena:** verificar integridad de `trash/<tx_id>/`, restaurar `trash/<tx_id>/` → `stems/<song_id>/` y marcar `ROLLED_BACK` (si `trash` está corrupto → `QUARANTINED` + `SONG_ERROR`). |
| **`DELETE / ROLLBACK_REQUIRED`** | Completo | Presente | Ausente | **Revertir:** nada que restaurar desde `trash`; conservar `stems` y marcar `ROLLED_BACK`. |
| **`DELETE / ROLLBACK_REQUIRED`** | Completo | Presente | Presente | **Cuarentena (`QUARANTINED`):** conservar `stems` íntegros, mover `trash/<tx_id>/` a cuarentena durable y declarar inconsistencia recuperable. |
| **`DELETE / ROLLBACK_REQUIRED`** | Completo | Incompleto / Ausente | Ausente | **Cuarentena (`QUARANTINED`):** no reconstruir WAV; aislar canción en `SONG_ERROR` (`ERR-06`) y registrar `QUARANTINED`. |
| **`DELETE / ROLLBACK_REQUIRED`** | Parcial / Ausente | Cualquiera | Cualquiera | **Cuarentena (`QUARANTINED`):** contradicción con la atomicidad SQLite; **prohibido** marcar `COMMITTED` o eliminar `trash/<tx_id>/`; preservar cualquier `stems`/`trash` en cuarentena durable y declarar inconsistencia recuperable. |
| **`DELETE / ROLLED_BACK`** | Completo | Presente | Ausente | **Completar limpieza:** restauración confirmada; depurar registro histórico según política de retención. |
| **`DELETE / ROLLED_BACK`** | Completo | Presente | Presente | **Completar limpieza o Cuarentena:** verificar integridad de `stems/<song_id>/`; solo tras confirmarla íntegra, eliminar `trash/<tx_id>/` residual y depurar journal (si hay duda, mover `trash` a cuarentena durable → `QUARANTINED`). |
| **`DELETE / ROLLED_BACK`** | Completo | Incompleto / Ausente | Presente | **Revertir o Cuarentena:** si `trash/<tx_id>/` está íntegro, restaurar `trash` → `stems` y verificar; si no, aislar canción en `SONG_ERROR` (`ERR-06`) y mover `trash` a cuarentena durable → `QUARANTINED`. |
| **`DELETE / ROLLED_BACK`** | Completo | Incompleto / Ausente | Ausente | **Cuarentena (`QUARANTINED`):** no declarar restauración exitosa ni borrar Room; aislar canción en `SONG_ERROR` (`ERR-06`) y registrar `QUARANTINED`. |
| **`DELETE / ROLLED_BACK`** | Parcial / Ausente | Cualquiera | Cualquiera | **Cuarentena (`QUARANTINED`):** contradicción entre reversión declarada y estado de Room; mover cualquier `stems`/`trash` existente a cuarentena durable sin borrado por inferencia y declarar inconsistencia recuperable. |
| **`DELETE / QUARANTINED`** | Cualquiera | Cualquiera | Cualquiera | **Mantener cuarentena:** preservar entradas en `quarantine_entries(status IN ('OPEN', 'PURGING'))` hasta resolución explícita del usuario (§7.3.5). |
| **`DELETE / QUARANTINE_RESOLVED`** | Cualquiera | Cualquiera | Cualquiera | **Terminal (sin acción):** todas las entradas de cuarentena vinculadas a `tx_id` fueron purgadas explícitamente (`PURGED`); depurar según política de retención histórica (§7.3.5). |

**Fase C — Pasada final de reconciliación de huérfanos:** Tras completar Fase A y Fase B:
1. Un directorio `tmp/<id>/` o `trash/<id>/` sin entrada activa en `persistence_ops` solo puede eliminarse si **tampoco** existe ninguna entrada en `quarantine_entries(status IN ('OPEN', 'PURGING'))` asociada a ese `tx_id` o `song_id` (ejecutando `fsyncDir(filesDir/tmp)` o `fsyncDir(filesDir/trash)` tras el borrado).
2. Un directorio `stems/<song_id>/` sin fila en Room: si existe cualquier entrada abierta/cuarentenada en `persistence_ops` o `quarantine_entries(status IN ('OPEN', 'PURGING'))` para ese `song_id`, o si contiene archivos WAV válidos sin trazabilidad de `tx_id` revertido, **se mueve a cuarentena durable** (§7.3.5) en lugar de borrarse por inferencia. Solo se purga como huérfano (con `fsyncDir(filesDir/stems)`) si no existe operación abierta ni cuarentena y está verificado como artefacto temporal descartado.
3. Canción en Room sin WAV: aislamiento `SONG_ERROR` (`ERR-06`); nunca se borra el registro Room en esta pasada.

#### 7.3.4 Pruebas de interrupción forzada, durabilidad SQLite por conexión y corte de energía (`N-10`, `N-11`, `N-13`)
Dado que `kill -9` únicamente interrumpe el proceso mientras el *page cache* del kernel sobrevive, la verificación frente a **`THR-04`** (pérdida de batería o reinicio abrupto) exige **tres niveles complementarios**:
1. **Verificación de configuración efectiva SQLite por conexión (`TST-API-13-SQLITE-DURABILITY`, `N-13`):**
   - Ejecuta transacciones de escritura y consultas concurrentes que ejercitan múltiples conexiones del pool WAL de Room (y tras cierre/reapertura del pool) verificando **en cada conexión que ejecuta transacciones** `PRAGMA journal_mode == "wal"`, `PRAGMA synchronous == 2` (`FULL`) y `PRAGMA foreign_keys == 1` (`ON`), además de un caso negativo de violación de FK sobre conexión secundaria/reabierta.
2. **Matriz automatizada de interrupción (`kill -9`) y simulación de corte de energía (*power-loss barrier fault-injection*):**
   - Cubre cada punto de corte y transición del journal (`PENDING`, `COMMITTED`, `ROLLBACK_REQUIRED`, `ROLLED_BACK`, `QUARANTINED`, `QUARANTINE_RESOLVED`) y de cuarentena (`OPEN`, `PURGING`, `PURGED`): escritura en `tmp/`, *rename* a `stems/`, commit Room, *rename* a `trash/`, borrado físico post-commit, creación de cuarentena en `filesDir/quarantine/`, **cada subpaso de `purgeQuarantineEntry`** (tras `PURGING`, a mitad de borrado recursivo, tras borrado antes de `fsyncDir`/`PURGED`), y directorios huérfanos sin entrada en journal.
   - Instrumenta la capa POSIX/FS para verificar que **ninguna** transacción SQLite (`COMMITTED`, `ROLLED_BACK`, `OPEN`, `PURGED`) ocurre sin los `fsync(file)` y `fsyncDir(srcParent)` / `fsyncDir(dstParent)` previos exigidos en §7.3, simulando la pérdida de entradas de directorio no sincronizadas en cada punto de corte.
   - Incluye estados contradictorios inyectados (`IMPORT / PENDING` con Room completo, `DELETE / PENDING` y `DELETE / ROLLBACK_REQUIRED` con Room ausente) verificando que **jamás** se marcan `COMMITTED` ni se purga `trash/`, sino que pasan a `QUARANTINED` con registro durable en `quarantine_entries`.
3. **Pruebas de reinicio abrupto / corte de energía en hardware real (Redmi 10 / eMMC):**
   - Ejecución de ciclos de reinicio abrupto (*hard power-cut / reboot*) durante importación, eliminación y purga de cuarentena en el dispositivo de referencia, comprobando tras el arranque que `recoverOnStartup()` converge a un estado consistente (original íntegro, operación completada o cuarentena durable con artefactos preservados; cero canciones visibles sin WAV y cero pérdidas silenciosas).

#### 7.3.5 Contrato durable de cuarentena y purga recuperable (`N-04`, `N-10`, `N-11`)
1. **Ubicación física canónica:** `filesDir/quarantine/<quarantine_id>/` (dentro del almacenamiento interno privado, `allowBackup="false"`), donde `<quarantine_id>` es un UUID v4 único.
2. **Estructura en disco y barreras POSIX en creación (`N-10`):** Cada directorio de cuarentena contiene:
   - `manifest.json` (escrito atómicamente vía `manifest.json.tmp` → `fsync` → `rename(manifest.json.tmp, manifest.json)`): `{ quarantineId, txId?, songId?, originOp, originalPath, reasonCode, createdAtEpochMs, files[] }`.
   - `artifacts/`: subdirectorio destino al que se mueven mediante *rename* atómico en el mismo sistema de archivos los directorios/WAV preservados (`stems/`, `tmp/` o `trash/`).
   - **Orden obligatorio de `fsyncDir` antes de tocar SQLite:** `fsyncDir(quarantine/<id>/artifacts)` → `fsyncDir(quarantine/<id>)` → `fsyncDir(filesDir/quarantine)` → `fsyncDir(parent(originalPath))`.
3. **Registro durable en Room:** Solo tras completar las barreras de disco anteriores, una transacción SQLite única (`PRAGMA synchronous = FULL`) inserta la fila `quarantine_entries(quarantine_id, tx_id, song_id, origin_op, quarantine_path, reason_code, status = 'OPEN', created_at = now, updated_at = now, resolved_at = NULL)` y actualiza `persistence_ops.state = 'QUARANTINED'` (si existe `tx_id` vinculado). Una misma operación `tx_id` puede generar una o varias `quarantine_entries` independientes (p. ej., al preservar simultáneamente `tmp/` y `stems/` o `stems/` y `trash/`).
4. **Protocolo recuperable de purga explícita (`purgeQuarantineEntry(quarantineId, userConfirmed)`, `N-11`):**
   - **Precondición:** Exige `userConfirmed == true` (si es `false`, rechaza con `API-ERR-INVALID-ARGUMENT`). Si la entrada ya está en `PURGED`, retorna éxito idempotente; si ya está en `PURGING`, reanuda desde el paso 2.
   - **Paso 1 (Compromiso durable de intención en SQLite):** En transacción Room (`PRAGMA synchronous = FULL`), actualizar `quarantine_entries.status = 'PURGING'` y `updated_at = now` **antes** de eliminar ningún archivo en disco. Este registro marca de forma durable la autorización explícita del usuario.
   - **Paso 2 (Borrado físico + durabilidad de directorio):** Eliminar recursivamente `filesDir/quarantine/<quarantine_id>/` (si aún existe) y ejecutar **`fsyncDir(filesDir/quarantine)`**.
   - **Paso 3 (Cierre atómico en SQLite y transición del padre `persistence_ops`):** En una **única transacción SQLite (`PRAGMA synchronous = FULL`)**:
     - Actualizar `quarantine_entries` a `status = 'PURGED'`, `updated_at = now`, `resolved_at = now`.
     - Si `tx_id IS NOT NULL`, consultar las entradas hermanas aún activas (`SELECT COUNT(*) FROM quarantine_entries WHERE tx_id = :txId AND status IN ('OPEN', 'PURGING')`):
       - Si el conteo es **`> 0`**, `persistence_ops.state` **permanece en `'QUARANTINED'`** hasta que se purguen todas las entradas hermanas.
       - Si el conteo es **`0`** (última entrada de ese `tx_id` purgada), transicionar atómicamente `persistence_ops.state` de `'QUARANTINED'` → **`'QUARANTINE_RESOLVED'`** (`updated_at = now`).
5. **Reconciliación determinista entre reinicios (Fase B de `recoverOnStartup()`, `N-11`):**
   - **Caso B1 (`status == 'PURGING'`):** La purga fue confirmada por el usuario antes de una interrupción (`kill -9` o corte de energía) → **completar hacia adelante (*roll-forward*):** eliminar cualquier residuo de `filesDir/quarantine/<id>/` + `fsyncDir(filesDir/quarantine)` + ejecutar el Paso 3 (marcar `PURGED` y transicionar `persistence_ops` a `QUARANTINE_RESOLVED` si el conteo de hermanas activas llega a `0`).
   - **Caso B2 (`status == 'OPEN'` y directorio presente):** Mantener `OPEN` y publicar en `RecoveryReport.quarantined[]` (`artifactsMissing = false`).
   - **Caso B3 (`status == 'OPEN'` pero directorio ausente en disco):** **Prohibido** marcar silenciosamente `PURGED` (no existió autorización de purga); mantener `status = 'OPEN'`, publicar la entrada en `RecoveryReport.quarantined[]` con **`artifactsMissing = true`** e incluirla en `inconsistencies[]` para que el usuario la inspeccione en `UI-10` y decida purgar el registro explícitamente.
   - **Caso B4 (Directorio `filesDir/quarantine/<id>/` en disco sin fila en `quarantine_entries`):** Crash ocurrido entre las barreras de disco y el `INSERT` en Room → leer `manifest.json` (o generar metadatos mínimos si faltara), insertar `quarantine_entries(status = 'OPEN')` y actualizar `persistence_ops.state = 'QUARANTINED'` (si existe `tx_id`) en una transacción SQLite sin eliminar los archivos.
   - **Caso B5 (Directorio residual en disco cuya fila ya está en `PURGED`):** Eliminar el directorio residual + `fsyncDir(filesDir/quarantine)` (la purga ya había sido confirmada y cerrada).
   - Todas las entradas en estado `OPEN` permanecen visibles en `UI-01` (banner) y `UI-10` (panel de persistencia) en **cada** arranque mediante `ObserveStartupRecovery` → `StartupRecoveryView`.
6. **Política de resolución y retención:**
   - **Prohibida la purga automática por tiempo o reinicio:** Ninguna entrada `OPEN` en `filesDir/quarantine/` se elimina automáticamente, evitando pérdida silenciosa de audio del músico.
   - **Acciones explícitas del usuario en `UI-10` (vía casos de uso de dominio sobre `API-13`):** (a) `exportQuarantineDiagnostics(quarantineId)` para exportar localmente `manifest.json` y logs (100% *offline*); y (b) `purgeQuarantineEntry(quarantineId, userConfirmed = true)` siguiendo el protocolo recuperable de 3 pasos.
   - **Retención de metadatos históricos:** Las filas cerradas —`quarantine_entries` con `status = 'PURGED'` y `persistence_ops` en estados terminales **`COMMITTED`**, **`ROLLED_BACK`** y **`QUARANTINE_RESOLVED`**— pueden depurarse tras `30` días conservando al menos los últimos `100` registros para diagnóstico local (`FK ON DELETE SET NULL` preserva integridad referencial en `quarantine_entries`). Las filas en `PENDING`, `ROLLBACK_REQUIRED`, `QUARANTINED`, `OPEN` o `PURGING` **nunca** se depuran por retención.

---

## 8. Gestión del ciclo de vida Android: SDK, manifiesto, *Foreground Service* y *Audio Focus*

### 8.1 Niveles SDK, manifiesto y *Foreground Service* (`AudioSessionForegroundService`, `RF-36`, `OD-09`)
- **Niveles SDK normativos en Gradle:**
  - `minSdk = 30` (Android 11)
  - `targetSdk = 35` (Android 15 — aplica formalmente el endurecimiento de tipos/permisos FGS de Android 14 y las restricciones de *Audio Focus* en segundo plano de Android 15)
  - `compileSdk = 35`
- **Declaración obligatoria en `AndroidManifest.xml` (con declaración explícita de namespaces `android` y `tools` y exclusión verificada de red, `N-08`):**
  ```xml
  <manifest xmlns:android="http://schemas.android.com/apk/res/android"
      xmlns:tools="http://schemas.android.com/tools">

      <!-- Permisos obligatorios de Foreground Service (Android 11–15+, API 34+ exige permisos por tipo) -->
      <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
      <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
      <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MICROPHONE" />
      <uses-permission android:name="android.permission.WAKE_LOCK" />

      <!-- Permisos de ejecución -->
      <uses-permission android:name="android.permission.RECORD_AUDIO" />
      <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

      <!-- Capacidad hardware USB Host (OTG) -->
      <uses-feature android:name="android.hardware.usb.host" android:required="true" />

      <!-- Exclusión defensiva de permisos de red (verificada también sobre merged manifest) -->
      <uses-permission android:name="android.permission.INTERNET" tools:node="remove" />
      <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" tools:node="remove" />

      <application android:allowBackup="false">
          <service
              android:name=".AudioSessionForegroundService"
              android:exported="false"
              android:foregroundServiceType="mediaPlayback|microphone" />
      </application>
  </manifest>
  ```
- **Orden normativo de inicio en primer plano (`FGS → AudioFocus → Stream`):**
  1. **Inicio del *Foreground Service* desde primer plano:** Mientras la `Activity` está visible/interactiva (*top/resumed*), se invoca `ContextCompat.startForegroundService()` y el servicio llama inmediatamente a `startForeground(id, notification, serviceTypeMask)`:
     - Si `RECORD_AUDIO` está concedido: `FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK | FOREGROUND_SERVICE_TYPE_MICROPHONE`.
     - Si `RECORD_AUDIO` fue denegado o revocado (o Android impide `microphone`): degradación controlada a `FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK`, silenciando el Canal de Entrada Lógica y mostrando advertencia visible (`ERR-04`) sin detener FOH.
  2. **Solicitud de *Audio Focus* tras activar el FGS:** Solo una vez activo el FGS (o estando aún como *top app* en primer plano, cumpliendo Android 15 / API 35), se ejecuta `AudioManager.requestAudioFocus(...)`.
  3. **Apertura y operación del stream de audio:** Solo tras obtener `AUDIOFOCUS_REQUEST_GRANTED` se habilita la reproducción (`PLAY`).
- **Permiso `POST_NOTIFICATIONS` (API 33+):** Su denegación es **no bloqueante**; el servicio mantiene su prioridad de primer plano y la UI presenta un indicador persistente de estado de sesión y aviso discreto para habilitar la notificación.

### 8.2 Ciclo de vida USB, política normativa de *Audio Focus* y MIUI/HyperOS (`RF-37`, `ERR-09`, `R-06`)
- **Autorización USB (`UsbManager`):** Solicitud explícita vía `PendingIntent` cuando se detecta una interfaz USB Audio compatible; nunca se intenta abrir el dispositivo sin permiso activo.
- **Detección redundante de desconexión:** Doble escucha en paralelo (`BroadcastReceiver` para `ACTION_USB_DEVICE_DETACHED` + `AudioDeviceCallback.onAudioDevicesRemoved()` + callback `onErrorBeforeClose` de Oboe) para reaccionar con la ruta más rápida posible (`≤ 50 ms` hacia `SAFE_STOPPED_USB_ERROR`).
- **Política normativa de *Audio Focus* (`AudioFocusRequest` con `AUDIOFOCUS_GAIN`, `USAGE_MEDIA`, `CONTENT_TYPE_MUSIC`, `setAcceptsDelayedFocusGain(false)`, `setWillPauseWhenDucked(true)`):**
  *(Solicitar foco no garantiza exclusividad absoluta del SO; la aplicación responde de forma determinista a cada resultado y pérdida).*

  | Resultado / Evento de *Audio Focus* | Comportamiento obligatorio |
  | :--- | :--- |
  | **`AUDIOFOCUS_REQUEST_GRANTED`** | Habilita la sesión y permite disparo manual de `PLAY`. |
  | **`AUDIOFOCUS_REQUEST_FAILED`** | Bloquea `PLAY` (`API-ERR-AUDIO-FOCUS`), registra `audioFocusLost(REQUEST_FAILED)` en telemetría y muestra aviso visible; nunca desvía al altavoz interno. |
  | **`AUDIOFOCUS_REQUEST_DELAYED`** | No aplicable porque `setAcceptsDelayedFocusGain(false)` prohíbe el arranque diferido/auto-reproducción en vivo; se trata como foco no concedido hasta nuevo intento manual del usuario. |
  | **`AUDIOFOCUS_LOSS`** (permanente) | Detención segura inmediata (`STOP` en silencio, nunca desvío al altavoz interno), log `audioFocusLost(LOSS)`, aviso visible; exige `PLAY` manual para reanudar. |
  | **`AUDIOFOCUS_LOSS_TRANSIENT`** (p. ej. llamada) | Detención segura inmediata sin desvío al altavoz interno, log `audioFocusLost(LOSS_TRANSIENT)`, aviso visible; prohibida la auto-reanudación al recuperar foco. |
  | **`AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK`** | Con `setWillPauseWhenDucked(true)`, se prohíbe atenuar silenciosamente una mezcla FOH en directo: ejecuta detención segura (`ERR-09`) sin desvío al altavoz interno, registra `audioFocusLost(TRANSIENT_CAN_DUCK)` y exige `PLAY` manual para retomar. |

- **Protección contra ahorro agresivo de batería (MIUI/HyperOS):** El asistente de configuración verifica `PowerManager.isIgnoringBatteryOptimizations()`, guía al usuario a configurar *"Sin restricciones"* en ajustes del sistema y ofrece un `PARTIAL_WAKE_LOCK` / `FLAG_KEEP_SCREEN_ON` opcional en Modo Escenario (`RF-19`, `RF-37`).

---

## 9. Máquina de estados, manejo de errores y degradación controlada

### 9.1 Máquina de estados normativa implementada en `:core-domain`

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> LOADING : SELECT_SONG (USB válida)
    LOADING --> READY : LOAD_OK
    LOADING --> IDLE : CANCEL_LOAD
    LOADING --> LOADING : SELECT_SONG (cancela carga anterior)
    LOADING --> SONG_ERROR : LOAD_FAIL / ERR-06 / ERR-07
    LOADING --> SAFE_STOPPED_USB_ERROR : USB_DISCONNECT (≤50 ms)
    LOADING --> SAFE_STOPPED_AUDIO_ERROR : FATAL_AUDIO_ERR (ERR-11)
    READY --> PLAYING : PLAY (≤50 ms)
    READY --> LOADING : NEXT / PREV / SELECT_SONG
    PLAYING --> PAUSED : PAUSE
    PLAYING --> READY : STOP (≤20 ms, 00:00)
    PLAYING --> LOADING : SONG_END (hay canción siguiente; precarga RF-15)
    PLAYING --> READY : SONG_END (última canción; READY 00:00, sin auto-play)
    PAUSED --> PLAYING : PLAY
    PAUSED --> READY : STOP (≤20 ms, 00:00)
    PAUSED --> LOADING : NEXT / PREV / SELECT_SONG
    SONG_ERROR --> LOADING : SELECT_OTHER_SONG / RETRY
    SONG_ERROR --> SAFE_STOPPED_USB_ERROR : USB_DISCONNECT
    READY --> SAFE_STOPPED_USB_ERROR : USB_DISCONNECT
    PLAYING --> SAFE_STOPPED_USB_ERROR : USB_DISCONNECT (≤50 ms)
    PAUSED --> SAFE_STOPPED_USB_ERROR : USB_DISCONNECT
    READY --> SAFE_STOPPED_AUDIO_ERROR : FATAL_AUDIO_ERR (ERR-11)
    PLAYING --> SAFE_STOPPED_AUDIO_ERROR : FATAL_AUDIO_ERR (ERR-11)
    PAUSED --> SAFE_STOPPED_AUDIO_ERROR : FATAL_AUDIO_ERR (ERR-11)
    SAFE_STOPPED_USB_ERROR --> LOADING : USB_RECONNECTED + VALID + USER_CONFIRM_RESTORE
    SAFE_STOPPED_USB_ERROR --> IDLE : USB_INCOMPATIBLE (ERR-02)
    SAFE_STOPPED_AUDIO_ERROR --> LOADING : USER_CONFIRM_AUDIO_RECOVERY (sin desconectar USB)
```

*Reglas de seguridad en `LOADING` y `PLAYING`:*
- **Cancelación y limpieza en `LOADING`:** Cada operación de precarga se identifica mediante un contador monotónico `loadRequestId` y un `CancellationToken`. Ante `CANCEL_LOAD` (`LOADING → IDLE`), un nuevo `SELECT_SONG` (`LOADING → LOADING`) o un error fatal (`LOADING → SAFE_STOPPED_USB_ERROR` / `SAFE_STOPPED_AUDIO_ERROR`), el controlador cancela la precarga en vuelo, cierra inmediatamente los descriptores WAV abiertos y libera/reinicia los *ring buffers* SPSC parciales antes de iniciar la siguiente carga o estabilizar el estado destino. Cualquier callback asíncrono pendiente (`LOAD_OK`, `LOAD_FAIL`) cuyo `loadRequestId` ya no coincida con el vigente se descarta determinísticamente para impedir transiciones rezagadas.
- **Protección en `PLAYING`:** Los comandos `NEXT`, `PREV` y `SELECT_SONG` son rechazados determinísticamente en `PLAYING` (`RF-18`). `SONG_END` no inicia reproducción: si hay siguiente canción, `LOADING` → `READY` queda a espera de `Play` manual; si era la última, permanece `READY` (`00:00`). No existe auto-reproducción al salir de ningún estado de error.

### 9.2 Secuencia normativa única de invalidación de handles USB y recuperación sin *use-after-free* (`ERR-01`, `R-10`)
Tanto ante cualquier evento de desconexión USB como durante el cierre controlado de sesión (`API-06.closeSession()`), el motor y los contratos (`API-06`, `API-09`, `API-10`, `API-14`) **DEBEN** aplicar exactamente esta única secuencia normativa de 4 pasos:
1. **Invalidación atómica inmediata con callback vivo:** Se incrementa atómicamente `activeGenerationId` (`std::atomic<uint64_t>`, `memory_order_release`) **antes** de invocar `stop()` y **mientras el objeto `AudioCallback` sigue vivo y propiedad de `AudioEngine`**. Toda invocación RT concurrente que compruebe `callbackGenerationId != activeGenerationId.load(std::memory_order_acquire)` al inicio del callback retorna inmediatamente silencio `0.0f` y solicita cierre sin tocar *ring buffers* ni el handle del dispositivo USB.
2. **Detención del stream (`API-09.stop()`):** El hilo de control invoca `stop()` sobre el backend; `stop()` garantiza que no habrá **nuevas** invocaciones del callback de esa generación y espera a que toda invocación en vuelo haya terminado antes de retornar.
3. **Quiescencia completa, descarte e invalidación de handle (`API-09.closeAndInvalidate(oldGenerationId)`):** El hilo de control invoca `closeAndInvalidate()`, que verifica quiescencia total (cero invocaciones activas), cierra el stream, descarta los *ring buffers* pendientes e invalida el handle USB. Tras su retorno, el backend **prohíbe** cualquier invocación posterior de esa generación. En desconexión USB, se registran además las **tres marcas de tiempo monotónicas** (`t_disconnect_hw` / `t_os_event`, `t_engine_safe_stopped`, `Δ ≤ 50 ms`) exigidas en `AC-09`.
4. **Destrucción del callback (solo tras quiescencia):** Únicamente después del retorno de `closeAndInvalidate()`, `AudioEngine` puede destruir o reasignar el objeto `AudioCallback`.

- **Recuperación de error fatal interno (`ERR-11`):** Ante `FATAL_AUDIO_ERR` con USB aún conectada, el motor aplica la misma secuencia segura de cierre/quiescencia y entra en `SAFE_STOPPED_AUDIO_ERROR`; al confirmar el usuario (`USER_CONFIRM_AUDIO_RECOVERY`), el coordinador destruye y recrea la instancia de `IAudioDeviceBackend` sobre el mismo dispositivo USB autorizado, reinicia `Solo` y recarga la canción vía `LOADING` → `READY` **sin exigir desconexión física del cable** (`VER-ERR-11`).

### 9.3 Telemetría estructurada no bloqueante y garantía *offline* (`RNF-11`, `RNF-15`)
- **Telemetría RT-safe:** El hilo RT escribe eventos ligeros de tamaño fijo (64 bytes: tipo de evento, marca monotónica `CLOCK_MONOTONIC`, conteo acumulado de *xruns* incluidos recuperados, picos/GR, `isCertifiedUnit`) en un *SPSC Ring Buffer* en memoria; un hilo de baja prioridad vuelca periódicamente a un log rotativo local en `filesDir/logs/` exportable manualmente por el usuario.
- **Verificación *offline* en build:** El script de compilación Gradle incorpora una tarea de validación sobre el **manifiesto final fusionado (*merged manifest*)** que falla el build *release* si aparece `android.permission.INTERNET` o `android.permission.ACCESS_NETWORK_STATE` (`CTRL-D05`, `RNF-11`).

---

## 10. Registro de decisiones de arquitectura (`ADR`)

| ID | Decisión arquitectónica | Alternativas evaluadas | Justificación técnica | Estado |
| :--- | :--- | :--- | :--- | :---: |
| **ADR-01** | **Motor DSP y streaming en C++17/20 vía JNI con callback *lock-free*** | Motor 100% Kotlin/JVM con `AudioTrack` | Elimina pausas de *Garbage Collector* y está diseñado para habilitar latencia `≤ 12 ms` y `0 xruns` en hardware Helio G88. La latencia es conforme solo tras medición física `AC-11`; los *xruns* solo tras las corridas `AC-08`. | Aprobada en diseño |
| **ADR-02** | **Downmix mono único en ingesta + *Ring Buffers* SPSC desde eMMC** | Downmix en tiempo real o carga completa en RAM | Reduce 50% el ancho de banda eMMC y acota la huella en RAM a `~2.3 MB` de buffers de streaming para 6 stems. | Aprobada en diseño |
| **ADR-03** | **Puerto `IAudioDeviceBackend` con `OboeBackend` para `UMC22` y backend condicionado `OD-01` para `UMC404HD`** | Comprometerse a Oboe/AAudio para 4 canales sin prueba física | Protege la entrega de `UMC22` y evita congelar una arquitectura no viable para `UMC404HD` antes del *spike* en Redmi 10 real. | **Activa — sujeta a `OD-01`** |
| **ADR-04** | **`DigitalTapSink` pre-USB como punto normativo de verificación (`OD-12`)** | Medición analógica externa con umbral fijo | Alineado con `OD-12`: permite verificar de forma determinista y reproducible `≤ -96 dBFS` (`RNF-09`) y `-6 dBFS` (`AC-07`) sin sesgos de diafonía de hardware externo. | Aprobada en diseño |
| **ADR-05** | **Room/SQLite + almacenamiento privado con journal `persistence_ops` y recuperación al arranque (`allowBackup="false"`)** | Afirmar una transacción ACID única entre SQLite y el sistema de archivos, o guardar stems en almacenamiento compartido | Room y FS son persistencias independientes; la prevención de canciones parciales y archivos huérfanos queda condicionada a la cobertura de la matriz exhaustiva de recuperación (§7.3.3) y a las pruebas de interrupción forzada (§7.3.4) sobre los escenarios definidos. Ante estados ambiguos o contradictorios se aplica cuarentena/aislamiento en lugar de borrado por inferencia. Conserva integridad tras borrado externo (`RF-06`) y privacidad local (`RNF-16`). | Aprobada en diseño |
| **ADR-06** | **Invalidación de handles USB mediante `generationId` atómico** | *Mutex* compartido entre callback RT y `BroadcastReceiver` USB | Evita *priority inversion*, *deadlocks* y *use-after-free* en desconexiones abruptas (`ERR-01`, `R-10`). | Aprobada en diseño |
| **ADR-07** | **Cadena de build 100% *offline* con verificación automatizada de *merged manifest*** | Revisión manual de `AndroidManifest.xml` fuente | Previene inyección silenciosa de permisos de red desde dependencias transitivas (`RNF-11`, `R-12`). | Aprobada en diseño |

---

## 11. Matriz de trazabilidad arquitectónica

| Componente / Subsistema (`03` v1.9) | Requisitos SRS (`02` v2.13) | Controles de Seguridad y Riesgos (`04` v1.8) | Charter (`01` v1.12) |
| :--- | :--- | :--- | :--- |
| **`:core-data` (`WavParser` PCM+Extensible+límites+`dwChannelMask`, `MonoDownmixer`, Room v1 `WAL`+`synchronous=FULL`+`FK ON` por conexión + `REAL NULL` `-∞` + CAS `configVersion` + journal `persistence_ops` + `fsyncDir` + `quarantine_entries`)** | `DAT-01..06`, `RF-01..07`, `RF-12`, `RF-24`, `RF-28`, `ERR-05`, `ERR-06`, `RNF-12`, `RNF-16` | `CTRL-P01`, `CTRL-P02`, `CTRL-D03`, `THR-02`, `THR-04..06`, `THR-11`, `R-05`, `R-09` | `OD-06`, `OD-07`, `AC-01`, `AC-02` |
| **`:core-domain` (`TransportStateMachine`, Validador 3 entidades, Cola serial por canción)** | `RF-08..18`, `RF-20..28`, `ERR-01..03`, `ERR-11` | `CTRL-P04`, `CTRL-P08`, `CTRL-R01`, `CTRL-R02`, `CTRL-R04`, `THR-07`, `R-08` | `OD-02`, `OD-08`, `AC-03`, `AC-05` |
| **`:native-audio-engine` (`StemDiskStreamer`, Triple-Buffer *lock-free* 3 slots `is_always_lock_free`, Hilo RT *lock-free*)** | `RF-15`, `ERR-07`, `ERR-08`, `RNF-01..08`, `RNF-10` | `CTRL-P03`, `CTRL-D01`, `CTRL-D06`, `THR-15`, `THR-17`, `R-02`, `R-05` | `OD-10`, `OD-11`, `AC-08`, `AC-11` |
| **`:native-audio-engine` (`RoutingMatrix`, `OutputProtectionChain`, `DigitalTapSink`)** | `RF-21..34`, `RNF-09` | `CTRL-P04`, `CTRL-P05`, `CTRL-D04`, `THR-12`, `THR-18`, `R-07`, `R-08` | `OD-02..05`, `OD-12`, `AC-04`, `AC-05`, `AC-07` |
| **`:native-audio-engine` + `:core-audio-bridge` (`IAudioDeviceBackend`, `UsbHardwareCoordinator`, `generationId`)** | `RF-29`, `RF-30`, `RF-35`, `RF-37`, `ERR-01..03`, `ERR-09`, `ERR-11`, `INT-02`, `INT-03` | `CTRL-P06`, `CTRL-D02`, `CTRL-R01`, `CTRL-R02`, `THR-01`, `THR-03`, `THR-14`, `THR-18`, `R-01`, `R-04`, `R-10` | `OD-01`, `AC-06`, `AC-09`, `R-01`, `R-04` |
| **`:core-audio-bridge` (`AudioSessionForegroundService` `targetSdk 35`, `TelemetryLogger`)** | `RF-36`, `RF-37`, `ERR-04`, `ERR-09`, `RNF-13`, `RNF-15` | `CTRL-P07`, `CTRL-D01`, `CTRL-R03`, `THR-09`, `THR-10`, `THR-16`, `R-03`, `R-06`, `R-11` | `OD-09`, `AC-06`, `AC-08`, `R-03`, `R-06` |
| **`:feature-stage-mixer` + `:feature-hardware-setup` + `:app` (Build *offline*)** | `RF-18`, `RF-19`, `RF-35`, `RNF-06`, `RNF-11`, `RNF-14`, `INT-01` | `CTRL-P08`, `CTRL-P09`, `CTRL-D05`, `THR-07`, `THR-08`, `THR-13`, `R-06`, `R-12` | `AC-03`, `AC-05`, `AC-10` |

---

## 12. Control de aprobación e historial de cambios

### 12.1 Registro de aprobación formal

| Versión | Estado | Rol aprobador | Aprobador (Nombre / ID) | Fecha de aprobación | ID de decisión / Acta | Commit Git |
| :---: | :--- | :--- | :--- | :---: | :--- | :--- |
| `1.9` | **Aprobada — Línea base congelada** | Product Owner / Líder de Arquitectura | Fernan Fortich (Product Owner — `BTL-MP-001`) | 2026-12-13 | `DEC-BL-BTL-MP-001-20261213` | `a18c765` · tag `docs-baseline-v1.0` |

### 12.2 Historial de cambios

| Versión | Fecha | Autor | Descripción |
| :---: | :---: | :--- | :--- |
| `1.5` | 2026-12-12 | Equipo de Ingeniería / Arquitectura | Versión base previa al QA documental general. |
| `1.6` | 2026-12-13 | Equipo de Ingeniería / Arquitectura | Correcciones del QA general (`QA-01`, `QA-03`, `QA-04`, `QA-05`, `QA-06`, `QA-07`, `QA-08`, `QA-09`, `QA-11`, `QA-13`, `QA-14`): protocolo de reclamación Triple-Buffer de 3 slots con `exchange(acq_rel)`; secuencia normativa única de 4 pasos de invalidación `generationId` USB; esquema físico Room v1 completo; separación Stem vs. Entrada Lógica; `minSdk 30`/`targetSdk 35`/`compileSdk 35`, manifiesto FGS, orden `FGS → AudioFocus → Stream` y tabla `AudioFocus`; aceptación de `WAVE_FORMAT_EXTENSIBLE` PCM en `WavParser`; criterios nativos isócronos (`usbdevfs`) para Candidato B de `OD-01`; armonización de journal y registro auditable de aprobación. |
| `1.7` | 2026-12-13 | Equipo de Ingeniería / Arquitectura | Cierre de `QA-09` y hallazgos `N-01`..`N-04`, `N-06`..`N-09`: sustitución de la afirmación *wait-free* por garantía ***lock-free*** con `static_assert(is_always_lock_free)` y prueba exacta *reads-from*/*synchronizes-with* + inicialización previa a `API-09.start()` (§3.1); eliminación de todas las filas de §7.3.3 que promovían `PENDING`/`ROLLBACK_REQUIRED` a `COMMITTED`; codificación uniforme `REAL NULL` = `-∞` → `0.0f` para `source_gain_db`, `send_gain_db` e `input_gain_db` (eliminando `-144.0`, §7.2.2); contrato durable completo de cuarentena (`filesDir/quarantine/<quarantine_id>/`, `manifest.json`, `persistence_ops.state = QUARANTINED`, tabla `quarantine_entries`, descubrimiento en arranque y purga explícita, §7.3.5); validaciones normativas WAV (`18 + cbSize ≤ fmtChunkSize`, `dataChunkSize > 0`, `dataChunkSize % BlockAlign == 0`, §7.3.1); resumen §7.1 completado; elemento raíz `<manifest xmlns:android=... xmlns:tools=...>` en §8.1. |
| `1.8` | 2026-12-13 | Equipo de Ingeniería / Arquitectura | Resolución de `N-10`, `N-11` y `N-12`: protocolo POSIX de durabilidad `fsyncDir(srcParent/dstParent)` tras cada renombre y eliminación + `PRAGMA synchronous = FULL` en Room + pruebas de corte de energía y reinicio abrupto en Redmi 10 eMMC (§7.2, §7.3, §7.3.1, §7.3.2, §7.3.4, §7.3.5); purga recuperable de cuarentena en 3 pasos (`OPEN` → `PURGING` → `PURGED`), estado terminal `persistence_ops.state = QUARANTINE_RESOLVED` al cerrarse la última entrada hermana de `tx_id`, bandera `artifactsMissing` en Fase B sin auto-purga y política de retención ampliada (§7.2, §7.3.3, §7.3.5); lista blanca estricta de `dwChannelMask` en `WAVE_FORMAT_EXTENSIBLE` compatible con mono (`{0x00000000, 0x00000004}`) y estéreo `L/R` (`{0x00000000, 0x00000003}`) (§7.3.1). Sincronización con `01` v1.11, `02` v2.12 y `04` v1.7. |
| `1.9` | 2026-12-13 | Equipo de Ingeniería / Arquitectura | Cierre de `N-13` y completitud de `N-10`: se fija normativamente `journal_mode = WAL` + `synchronous = FULL (2)` + `foreign_keys = ON (1)` para todas las conexiones actuales y futuras del pool Room/SQLite (prohibiendo depender solo de `RoomDatabase.Callback.onOpen`, `JournalMode.AUTOMATIC` o el valor `NORMAL` por defecto de Android en WAL), especificando `SupportSQLiteOpenHelper.Factory` (`SQLiteDatabase.OpenParams.Builder` + `onConfigure` `setForeignKeyConstraintsEnabled(true)`) o decorador `SQLiteDriver.open()` por conexión, chequeo *fail-fast* de apertura y verificación obligatoria en conexiones reales `TST-API-13-SQLITE-DURABILITY` (§7.2, §7.3, §7.3.4). Sincronización con `01` v1.12, `02` v2.13 y `04` v1.8. |
