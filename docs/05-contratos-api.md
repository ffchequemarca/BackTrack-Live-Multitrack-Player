# Contratos de API e Interfaces Internas

| Campo | Valor |
| :--- | :--- |
| **Project ID** | `BTL-MP-001` |
| **Proyecto** | BackTrack Live Multitrack Player *(nombre provisional)* |
| **Documento** | `05-contratos-api.md` — Contratos de API e Interfaces Internas |
| **Versión** | `1.20` |
| **Estado de revisión** | Verificado por QA (`QA-01`..`QA-14` y `N-01`..`N-13` cerrados; `AC-D05-14` cumplido) |
| **Motivo de esta versión** | Cierre de `N-13` y completitud de `N-10`: se fija normativamente `journal_mode = WAL` + `synchronous = FULL (2)` + `foreign_keys = ON (1)` efectivos en **todas las conexiones actuales y futuras** del pool Room/SQLite (prohibiendo depender solo de `RoomDatabase.Callback.onOpen`, `JournalMode.AUTOMATIC` o `NORMAL` en WAL) vía `SupportSQLiteOpenHelper.Factory` (`OpenParams` + `onConfigure`) o `SQLiteDriver` por conexión, con chequeo *fail-fast* de apertura y nueva prueba obligatoria `TST-API-13-SQLITE-DURABILITY` en §12.2–§12.5; sincronización documental y aprobación formal de línea base (`DEC-BL-BTL-MP-001-20261213`) |
| **Estado de aprobación** | **Aprobada formalmente — Línea base congelada** (`DEC-BL-BTL-MP-001-20261213`, `2026-12-13`, ver §12.6) |
| **Documentos base** | `01-vision-y-alcance.md` (`v1.12` — Línea base congelada) · `02-srs.md` (`v2.13` — Línea base congelada) · `03-arquitectura.md` (`v1.9` — Línea base congelada) · `04-riesgos-amenazas.md` (`v1.8` — Línea base congelada) |
| **Requisito rector** | `INT-04` — Contratos internos de software (App ↔ Motor C++) |
| **Estado de viabilidad** | `OD-01` abierto — los contratos de 4 salidas (`UMC404HD`) se formalizan como abstracción condicionada; este documento no declara certificada esa implementación |
| **Fecha** | 13 de diciembre de 2026 |
| **Plataforma objetivo** | Android nativo (`minSdk 30`, `targetSdk 35`, `compileSdk 35`, Kotlin + C++17/20 vía JNI/NDK, 100% *offline*) |
| **Hardware de referencia** | Xiaomi Redmi 10 (MediaTek Helio G88, ARM64-v8a, 4 GB RAM, eMMC) + Behringer UMC22 / UMC404HD |
| **Responsable** | Equipo de Ingeniería / Arquitectura de Software y Audio |

---

## 1. Control documental y gobernanza

### 1.1 Identificación y propósito de gobernanza
Este documento formaliza los **contratos internos verificables** de **BackTrack Live Multitrack Player (v1.0 MVP)**. Traduce la arquitectura (`03` v1.9) a operaciones, estructuras de datos, respuestas y reglas de concurrencia que los componentes pueden implementar, integrar y probar de forma independiente.

El Documento 05 **no** es una API REST ni una API pública para terceros. BackTrack Live es una aplicación Android nativa, 100% *offline*. Los contratos aquí definidos corresponden a `INT-04` del SRS v2.13: interfaces internas entre Kotlin/JVM, dominio, persistencia local, servicios Android y el motor de audio C++ mediante JNI.

### 1.2 Documentos de referencia y líneas base

| Documento | Versión | Rol respecto de este contrato |
| :--- | :---: | :--- |
| `01-vision-y-alcance.md` | `1.12` | Documento rector de alcance, no-objetivos, distinción Stem vs. Entrada Lógica y criterios `AC-01`…`AC-11`. |
| `02-srs.md` | `2.13` | Requisitos normativos `DAT`, `RF`, `ERR`, `RNF`, `INT`. |
| `03-arquitectura.md` | `1.9` | Módulos, hilos, Triple-Buffer *lock-free* de 3 slots (`is_always_lock_free`), esquema físico Room v1 (`journal_mode = WAL` + `synchronous = FULL` + `foreign_keys = ON` efectivos por conexión, `REAL NULL` `-∞`, `quarantine_entries` `OPEN`/`PURGING`/`PURGED`, `QUARANTINE_RESOLVED`), journal `persistence_ops`, `fsyncDir` POSIX, `IAudioDeviceBackend`, manifiesto `targetSdk 35` y máquina de estados. |
| `04-riesgos-amenazas.md` | `1.8` | Controles `CTRL-*`, límites `TB-*`, vectores `VC-*` y riesgos `R-01`…`R-12`. |

Cualquier cambio que altere un contrato aquí definido y contradiga una línea base congelada **DEBE** elevarse como solicitud formal de cambio. Este documento **no** reabre `OD-01`, `OD-02`…`OD-12` ni los ADR `ADR-01`…`ADR-07`.

### 1.3 Historial de cambios

| Versión | Fecha | Autor | Descripción |
| :---: | :---: | :--- | :--- |
| `1.0` | 2026-12-12 | Equipo de Ingeniería | Versión inicial candidata. Inventario `API-01`…`API-14`, fichas de contrato, catálogo de errores, telemetría, verificación y matriz de trazabilidad. QA #32: aprobación condicionada (0 P0, 3 P1, 3 P2). |
| `1.1` | 2026-12-12 | Equipo de Ingeniería | Correcciones de QA #32: transiciones de `PAUSED` y matriz de errores de sesión (`P1-01`); operaciones y contrapresión de `API-11` (`P1-02`); ciclo de vida del callback de `API-09` (`P1-03`); diagrama USB, `API-ERR-USB-ENUM` y propietario único de `API-04` (`P2-01`…`P2-03`). QA #33: aprobación condicionada (0 P0, 3 P1, 2 P2). |
| `1.2` | 2026-12-12 | Equipo de Ingeniería | Correcciones de QA #33: ciclo de vida seguro del callback (`P1-04`); drenador único y colas secundarias de telemetría (`P1-05`); frontera JNI en el mapa de relaciones (`P1-06`); nombre único `startCertificationCapture` (`P2-04`); `API-ERR-STALE-RUN` (`P2-05`). QA #34: aprobación condicionada (0 P0, 1 P1, 1 P2). |
| `1.3` | 2026-12-12 | Equipo de Ingeniería | Correcciones de QA #34: atribución de eventos y contadores a `runId` mediante `eventSeq`/`runEpoch` en producción (`P1-07`); secuencia de cierre sin invocación activa tras el retorno de `stop()` (`P2-06`). QA #35: aprobación condicionada (0 P0, 1 P1, 0 P2). |
| `1.4` | 2026-12-12 | Equipo de Ingeniería | Corrección de QA #35: frontera atómica de inicio y cierre de corrida en el productor RT (`P1-08`), con orden normativo de `eventSeq` y `appliedRunEpoch`. QA #36: aprobación condicionada (0 P0, 2 P1, 0 P2). |
| `1.5` | 2026-12-12 | Equipo de Ingeniería | Correcciones de QA #36: `producerStopped` y orden `release`/`acquire` de la frontera (`P1-08`); `runXrunCount` autoritativo del productor RT y dictamen solo tras incorporar la ventana hasta `seqClose` (`P1-09`). QA #37: aprobación condicionada (0 P0, 2 P1, 4 P2). |
| `1.6` | 2026-12-12 | Equipo de Ingeniería | Correcciones de QA #37: publicación de frontera por control en `producerStopped` con orden `release`/`acquire` y `API-09.start()` bloqueado hasta esa lectura (`P1-08`); propiedad y reinicio atómico de contadores de corrida (`P1-10`); cardinalidad de importación de 1 a 6 archivos incluyendo Click (`P2-07`); `runEpoch` único y no reutilizable (`P2-08`); distinción de overflow de *xrun* y de evento no *xrun* (`P2-09`); precarga automática tras `SONG_END` con `Play` manual (`P2-10`). Pendiente de QA #38 integral (`AC-D05-14`) y de aprobación del Product Owner. |
| `1.7` | 2026-12-12 | Equipo de Ingeniería | Cambio controlado `CR-D06-01`, aprobado para esta versión. `SongConfiguration` incorpora `isClickMuted` (booleano, default `false`), independiente de `isSourceMuted` y de `mixSends[].isMuted`. `applyDefaults` lo deja en `false`; `save()` lo persiste de forma atómica; `load()` lo restaura. Al cargar la canción o reabrir la app, el dominio aplica `API-06.setMute` con destino Click según el valor cargado. Estado: Candidato a revisión QA. No se declara línea base congelada ni aprobación del Product Owner en esta entrega. QA #43: P1 de persistencia de Mute Click cerrado; P1 de validación pura de Click FOH y P2 de Mute Monitor Send abiertos. |
| `1.8` | 2026-12-12 | Equipo de Ingeniería | Correcciones de QA #43. `API-07.validate()` queda formalizada como operación pura: evalúa la autorización propuesta dentro del `RoutingSnapshot` candidato, no modifica el snapshot vigente ni la autorización efectiva y no publica. La autorización efectiva solo cambia después de `ValidationOk`. `publish()` recibe exclusivamente el mismo candidato validado. `SetMonitorSendMute` queda como transacción de dominio con autoridad única, orden de preparación, aplicación y publicación, tratamiento de fallos parciales, restauración del último estado confirmado y persistencia sin divergencia entre Room y el snapshot del motor. Estado: Candidato a revisión QA. No se declara línea base congelada ni aprobación del Product Owner en esta entrega. QA #44: no aprobado (0 P0, 1 P1, 1 P2). Permanecen abiertos la atomicidad de Click FOH y la consistencia RT de Mute Monitor Send. La persistencia de Mute Click permanece cerrada. |
| `1.9` | 2026-12-13 | Equipo de Ingeniería | Correcciones de QA #44. `validate()` devuelve `ValidationReceipt` ligado al contenido del candidato mediante `validationId`, `sessionGeneration` y `contentFingerprint`. `publish()` y `commitClickFohEnable()` rechazan un candidato alterado, reconstruido o con comprobante ajeno. La habilitación de Click a FOH deja de autorizar antes de publicar: snapshot validado y autorización efectiva `true` entran en vigor con un único `release` del índice de slot, y el callback RT lee ambos del mismo slot. `SetMonitorSendMute` aplica el Mute canónico solo al publicar el snapshot; `API-06.setMute` con destino envío Monitor se rechaza y no es un segundo escritor RT. Estado: Candidato a revisión QA. No se declara línea base congelada ni aprobación del Product Owner en esta entrega. QA #45: no aprobado (0 P0, 1 P1, 0 P2). Permanece abierto que `publish()` no restringe expresamente la habilitación de Click FOH. |
| `1.10` | 2026-12-13 | Equipo de Ingeniería | Corrección de QA #45. `publish(snapshot, receipt)` comprueba identidad y, en una publicación ordinaria, conserva la autorización efectiva vigente. Si esa autorización es `false` y el candidato propone `true`, `publish()` rechaza con `API-ERR-CLICK-FOH-BLOCKED` y no cambia el slot ni la autorización efectiva. Solo `commitClickFohEnable()` puede pasar la autorización efectiva de `false` a `true`. `setClickExternalOutput(false)` produce la publicación de desactivación: candidato validado y autorización efectiva `false` en un único slot. Estado: Candidato a revisión QA. No se declara línea base congelada ni aprobación del Product Owner en esta entrega. QA #46: la desactivación descrita en esta versión valida un candidato con las rutas vigentes y autorización propuesta `false`, y ese candidato es incompatible con el rechazo contractual de `validate()`. |
| `1.11` | 2026-12-13 | Equipo de Ingeniería | Corrección posterior a QA #46. La desactivación de Click FOH construye un candidato sin envíos de Click a FOH y con autorización propuesta `false`. `validate()` evalúa ese candidato sin excepción: si conserva un envío de Click a FOH con autorización propuesta `false`, rechaza con `API-ERR-CLICK-FOH-BLOCKED`. El mismo caso de uso publica ese candidato validado y la autorización efectiva `false` en un único slot. `setClickExternalOutput(false)` produce esa publicación y no escribe una bandera RT separada. `publish()` ordinario conserva la autorización efectiva vigente y no realiza la transición de `true` a `false`. `save()` ocurre después de la publicación. Un fallo de `save()` no restaura la autorización efectiva `true`. Estado: Candidato a revisión QA. No se declara línea base congelada ni aprobación del Product Owner en esta entrega. Revisión integral conjunta: no aprobado. Permanecen abiertos la operación ejecutable de desactivación, las transiciones de autorización al cambiar de canción y la cobertura incompleta de `contentFingerprint`. |
| `1.12` | 2026-12-13 | Equipo de Ingeniería | Corrección de la revisión integral conjunta. `API-07.commitClickFohDisable(candidate, receipt)` es la única vía para pasar la autorización efectiva de `true` a `false`: comprueba identidad y `contentFingerprint`, y publica el snapshot validado sin rutas Click a FOH y la autorización efectiva `false` en un único slot. `API-06.setClickExternalOutput(false)` es una fachada de dominio: no publica por sí sola, no escribe una bandera RT y delega ese commit. La carga de canción aplica la matriz de autorización efectiva vigente frente a la autorización persistida de la canción nueva. `contentFingerprint` serializa todos los campos publicados del `RoutingSnapshot`. Estado: Candidato a revisión QA. No se declara línea base congelada ni aprobación del Product Owner en esta entrega. QA #48: favorable, con una observación P2 pendiente. Permanece abierta la ambigüedad entre la pureza declarada de `validate()` y la generación monotónica de `validationId`. |
| `1.13` | 2026-12-13 | Equipo de Ingeniería | Corrección de QA #48. La pureza de `API-07.validate()` queda definida como ausencia de efectos sobre el snapshot vigente, la autorización efectiva y el motor RT. `validate()` no publica. Solo una validación aceptada emite `validationId`, tomado de un contador monotónico del plano de control de `API-07`. Ese contador no forma parte del slot RT y su avance no publica ni cambia snapshot, autorización efectiva ni bloques de audio. Un rechazo no emite comprobante y no consume identificador. La asignación es atómica: dos validaciones concurrentes aceptadas reciben identificadores distintos. El comprobante queda ligado a `validationId`, `sessionGeneration` y `contentFingerprint`. Estado: Candidato a revisión QA. No se declara línea base congelada ni aprobación del Product Owner en esta entrega. QA #49: favorable, con una observación P2 pendiente. Permanece abierta la política de vigencia de `ValidationReceipt` ante validaciones concurrentes. |
| `1.14` | 2026-12-13 | Equipo de Ingeniería | Corrección de QA #49. Dentro de la misma `sessionGeneration`, solo el último `validationId` aceptado puede consumirse. Un comprobante cuyo identificador no sea ese último valor es obsoleto, aunque todavía no se haya publicado ninguna operación. `publish()`, `commitClickFohEnable()` y `commitClickFohDisable()` se serializan en el plano de control de `API-07`. Esa serialización no toca el slot RT. Un comprobante obsoleto, cruzado, ajeno o de otra sesión se rechaza con `API-ERR-VALIDATION-IDENTITY` y no cambia la autorización efectiva ni el slot RT. El caso de uso dueño de la operación obsoleta reconstruye el candidato desde el último estado confirmado y vuelve a validar. No reutiliza el comprobante obsoleto ni el candidato anterior. Estado: Candidato a revisión QA. No se declara línea base congelada ni aprobación del Product Owner en esta entrega. QA #50: no aprobado técnicamente (0 P0, 1 P1, 0 P2). Permanece abierta la condición de carrera entre la emisión de `validationId` en `validate()` y la comprobación/consumo del último `ValidationReceipt` en `publish()`, `commitClickFohEnable()` y `commitClickFohDisable()`. |
| `1.15` | 2026-12-13 | Equipo de Ingeniería | Corrección de QA #50. Se define un punto de linealización atómico en el plano de control de `API-07` (estrictamente fuera del callback RT) que coordina la emisión de `validationId` y el avance de `latestAcceptedValidationId` al finalizar una validación aceptada con la sección crítica atómica de `publish()`, `commitClickFohEnable()` y `commitClickFohDisable()` (comprobación de `sessionGeneration`, `contentFingerprint`, último `validationId` aceptado y estado no consumido; marcado como consumido; escritura del slot inactivo; y publicación con un único `release`). La evaluación pura del candidato y el cálculo de `contentFingerprint` en `validate()` pueden ejecutarse en paralelo sin retener ese punto de linealización. Un `ValidationReceipt` se consume de forma atómica al completarse la publicación del slot y es de uso único no reutilizable: volver a presentarlo se rechaza con `API-ERR-VALIDATION-IDENTITY` sin alterar el slot RT ni la autorización efectiva. Se añade la prueba dedicada de concurrencia `TST-API-07-RECEIPT-RACE`. Estado: Candidato a revisión QA. No se declara línea base congelada ni aprobación del Product Owner en esta entrega. QA #51 revisó la entrega anterior Documento 05 v1.14 y Documento 06 v1.11: no aprobado (0 P0, 1 P1, 1 P2). Permanece abierta la atomicidad entre la comprobación del comprobante y su consumo, y el estado del comprobante si falla la escritura del slot. |
| `1.16` | 2026-12-13 | Equipo de Ingeniería | Corrección de QA #51. El `ValidationReceipt` se consume solo cuando la publicación del slot termina con `release` exitoso. Marcar el comprobante antes de esa publicación no lo consume. Si fallan la comprobación, la escritura del slot o el commit, el slot RT y la autorización efectiva no cambian y el comprobante no queda consumido. Si una validación posterior ya avanzó `latestAcceptedValidationId`, ese comprobante queda obsoleto y no puede reutilizarse. La emisión de un `validationId` nuevo y la sección crítica de publicación siguen el mismo punto de linealización del plano de control. Se añade `TST-API-07-RECEIPT-ATOMIC-CONSUME`. Estado: Candidato a revisión QA. No se declara línea base congelada ni aprobación del Product Owner en esta entrega. |
| `1.17` | 2026-12-13 | Equipo de Ingeniería | Resolución integral del QA documental general (`QA-01`..`QA-14`). `QA-01`: reemplazo del doble búfer de 2 slots por protocolo Triple-Buffer de 3 slots (`exchange(acq_rel)`). `QA-02`: frontera única de publicación de `RoutingSnapshot` en `API-07` con delegación obligatoria de `API-06`/`API-08` y `isClickMuted` como única excepción atómica disjunta. `QA-03`: cola serial FIFO por canción + CAS `configVersion`. `QA-04`: secuencia normativa única de 4 pasos para invalidación USB. `QA-05..09`, `QA-13`, `QA-14`: alineación de esquema Room v1, Stem vs. Entrada Lógica, `targetSdk 35`/FGS/AudioFocus, `WAVE_FORMAT_EXTENSIBLE` PCM y sincronización documental. |
| `1.18` | 2026-12-13 | Equipo de Ingeniería | Cierre de `QA-09` y hallazgos `N-01`..`N-09`. `N-01`/`N-09`: sustitución de toda afirmación *wait-free* por garantía ***lock-free*** con `static_assert(is_always_lock_free)` y prueba exacta *reads-from* + inicialización previa a `API-09.start()`. `N-02`/`QA-09`: alineación estricta de `API-13` con el punto de commit SQLite (ningún estado `PENDING`/`ROLLBACK_REQUIRED` se promueve a `COMMITTED`). `N-03`: representación uniforme exacta `REAL NULL` = `-∞` → `0.0f` para fuente, envío y entrada lógica (`TST-API-05-GAIN-SILENCE`). `N-04`: contrato durable de cuarentena (`filesDir/quarantine/`, `persistence_ops.state = QUARANTINED`, tabla `quarantine_entries`, operaciones `listOpenQuarantines`/`exportQuarantineDiagnostics`/`purgeQuarantineEntry` y `TST-API-13-QUARANTINE-DURABLE`). `N-05`: sustitución exhaustiva de referencias residuales a `release`/`slot inactivo` en `API-07`, errores y pruebas por `sharedReady.exchange(writerSlot \| NEW_BIT, memory_order_acq_rel)` y `writerSlot` privado. `N-06`: comprobaciones normativas de límites `RIFF`, `18 + cbSize ≤ fmtChunkSize`, `dwChannelMask`, `dataChunkSize > 0` y `dataChunkSize % BlockAlign == 0` en `API-02` y `TST-API-02-IMPORT-WAV-FORMAT`. Sincronización con `01` v1.10, `02` v2.11, `03` v1.7, `04` v1.6, `06` v1.14 y `07` v1.1. Estado: Candidato a revisión QA, pendiente de aprobación formal del Product Owner. |
| `1.19` | 2026-12-13 | Equipo de Ingeniería | Resolución de `N-10`, `N-11` y `N-12`. `N-10`: barreras POSIX `fsyncDir` sobre directorios padre origen/destino tras cada renombre/eliminación + `PRAGMA synchronous = FULL` en `API-13` y cobertura de corte de energía / reinicio abrupto en Redmi 10 eMMC en `TST-API-13-KILL`. `N-11`: purga recuperable en 3 pasos (`OPEN` → `PURGING` → `PURGED`), transición atómica de `persistence_ops.state` a `QUARANTINE_RESOLVED` solo cuando el conteo de entradas hermanas activas del mismo `tx_id` llega a `0`, bandera `artifactsMissing` en Fase B sin auto-purga y cobertura de interrupciones durante purga en `TST-API-13-QUARANTINE-DURABLE`. `N-12`: lista blanca estricta de `dwChannelMask` en `WAVE_FORMAT_EXTENSIBLE` compatible con mono (`{0x00000000, 0x00000004}`) y estéreo `L/R` (`{0x00000000, 0x00000003}`) con casos negativos en `API-02` y `TST-API-02-IMPORT-WAV-FORMAT`. Sincronización con `01` v1.11, `02` v2.12, `03` v1.8, `04` v1.7, `06` v1.15 y `07` v1.2. Estado: Candidato a revisión QA, pendiente de aprobación formal del Product Owner. |
| `1.20` | 2026-12-13 | Equipo de Ingeniería | Cierre de `N-13` y completitud de `N-10`: configuración normativa obligatoria de SQLite/Room en `journal_mode = WAL` + `synchronous = FULL (2)` + `foreign_keys = ON (1)` efectivos en todas las conexiones actuales y futuras del pool (prohibiendo depender solo de `RoomDatabase.Callback.onOpen`, `JournalMode.AUTOMATIC` o `NORMAL` en WAL) vía `SupportSQLiteOpenHelper.Factory` (`OpenParams` + `onConfigure`) o `SQLiteDriver` por conexión; chequeo *fail-fast* de apertura y nueva prueba obligatoria `TST-API-13-SQLITE-DURABILITY` (§6.2, §6.3, §12.2–§12.5). Sincronización con `01` v1.12, `02` v2.13, `03` v1.9, `04` v1.8, `06` v1.16 y `07` v1.3. Estado: Candidato a revisión QA, pendiente de aprobación formal del Product Owner. |

### 1.4 Convenciones normativas
Se utilizan las mismas palabras clave del SRS v2.13:
- **DEBE:** Obligatorio para aceptación de la versión 1.0.
- **DEBERÍA:** Recomendación fuerte; su omisión exige justificación documentada.
- **PUEDE:** Comportamiento opcional permitido dentro del alcance.

Los identificadores `API-01`…`API-14` nombran **contratos lógicos**. Los nombres de clases e implementaciones **DEBEN** corresponder a los componentes ya aprobados en Arquitectura §1–§2. Este inventario **no** autoriza módulos, servicios de red ni capas adicionales.

### 1.5 Criterio de ficha uniforme
Cada contrato de las secciones 5 a 10 **DEBE** documentar: ID, nombre, propósito, proveedor, consumidor, operaciones, entradas, salidas, errores, concurrencia, ciclo de vida, trazabilidad y verificación.

---

## 2. Introducción y alcance

### 2.1 Propósito
El objetivo de este documento es definir contratos explícitos entre componentes de software para que puedan desarrollarse, integrarse y probarse de manera independiente, sin introducir decisiones que contradigan las líneas base aprobadas.

El documento responde cinco preguntas:
1. ¿Qué componente ofrece una interfaz?
2. ¿Qué componente puede consumirla?
3. ¿Qué operaciones y estructuras de datos intercambian?
4. ¿Qué comportamiento es obligatorio ante éxito, error, cancelación o concurrencia?
5. ¿Cómo se demuestra que la implementación cumple el contrato?

### 2.2 Interfaces incluidas
Este documento formaliza:
- Contratos de dominio y aplicación: transporte, biblioteca, setlists permanentes y temporales, configuración de mezcla y ruteo.
- Contratos de persistencia local: Room, WAV privados, preferencias de hardware, journal `persistence_ops` e importación/eliminación/recuperación.
- Contratos del motor de audio: reproducción, stems, ganancias, Mute, Solo, matriz de ruteo, buses FOH y Monitor, Click, protección de salidas y captura.
- Contrato JNI: frontera Kotlin ↔ C++ (`AudioEngineBridge`).
- Contratos USB y Android OS: enumeración, autorización, `IAudioDeviceBackend`, `UsbHardwareCoordinator` y `AudioSessionForegroundService`.
- Telemetría local, catálogo de errores y matriz de verificación.

### 2.3 Interfaces excluidas
Quedan fuera de este documento:
- Diseño visual, navegación y *wireframes* de pantallas (`INT-01`), que se formalizan en `06-wireframes-ui-ux.md`. El presente documento solo fija las operaciones de dominio que la UI **PUEDE** invocar y las reglas de bloqueo de Modo Escenario (`RF-19`) que esas invocaciones **DEBEN** respetar.
- Interfaz hardware USB Audio como especificación eléctrica o de clase (`INT-02` permanece en Arquitectura y Riesgos). Aquí se formaliza únicamente el contrato software que encapsula esa interfaz.
- API HTTP/REST, servicios en la nube, sincronización, cuentas, control remoto, MIDI, OSC, DMX o cualquier comunicación de red.
- Certificación de 4 salidas independientes de `UMC404HD`. El contrato `IAudioDeviceBackend` permanece válido para 2 y 4 salidas; la implementación de 4 salidas **no** se declara certificada mientras `OD-01` esté abierto.
- Implementación concreta del *spike* `OD-01` (Candidato A vs. Candidato B). El contrato exige el mismo puerto abstracto; la elección del backend ganador queda para el acta de cierre de `OD-01`.

### 2.4 Límites entre contratos internos y externos
| Frontera | Tipo | Tratamiento en este documento |
| :--- | :--- | :--- |
| UI ↔ Dominio | Interna | Consumo autorizado de `API-01`…`API-08` y consultas de `API-11` vía casos de uso. |
| Dominio ↔ Persistencia | Interna | `API-02`, `API-03`, `API-05`, `API-13`. |
| Dominio / Bridge ↔ Motor C++ | Interna | `API-06` (contrato funcional) y `API-14` (frontera JNI). |
| Motor C++ ↔ Dispositivo USB | Interna de software / externa de hardware | `API-09` encapsula `INT-02`. |
| App ↔ Android OS | Interna de software / externa de plataforma | `API-10` y `API-12` encapsulan `INT-03`. |
| App ↔ Almacenamiento | Interna / SAF de solo lectura | `INT-05` se realiza mediante `API-02` y `API-13`. |
| App ↔ Terceros / red | Excluida | No existe contrato de red. El paquete *release* **DEBE** permanecer sin `INTERNET` ni `ACCESS_NETWORK_STATE` (`RNF-11`). |

### 2.5 Ausencia de servicios REST, nube o red
Ningún contrato de este documento **PUEDE** exigir conectividad, *endpoints* remotos, colas de mensajes de red ni SDKs de telemetría externa. La telemetría de `API-11` es estrictamente local y exportable de forma manual (`RNF-15`, `RNF-16`).

---

## 3. Principios de diseño de interfaces

### 3.1 Separación Kotlin/JVM y C++
1. El plano de control (UI, dominio, persistencia, USB, *Foreground Service*) **DEBE** residir en Kotlin/JVM.
2. El plano de audio en tiempo real **DEBE** residir en C++17/20.
3. La presentación **NUNCA DEBE** invocar APIs nativas ni Room de forma directa (Arquitectura §1.3).
4. `:core-domain` **DEBE** permanecer testeable en JVM y desconocer Room, SAF y JNI.

### 3.2 Comunicación mediante JNI
1. Toda invocación del plano de control hacia el motor nativo **DEBE** atravesar `API-14` (`AudioEngineBridge`).
2. `API-06` define el contrato funcional de control del motor. `API-14` define la frontera JNI. Un contrato **NO DEBE** duplicar la responsabilidad del otro.
3. El callback RT **NUNCA DEBE** llamar a la JVM.

### 3.3 Operaciones asíncronas
1. Importación, eliminación, precarga, enumeración USB y recuperación **DEBEN** ser asíncronas respecto del hilo principal.
2. Cada precarga **DEBE** identificarse con un `loadRequestId` monotónico.
3. Un callback tardío (`LOAD_OK`, `LOAD_FAIL`, evento USB o confirmación de motor) cuyo identificador de generación o de carga ya no coincida con el vigente **DEBE** descartarse de forma determinista.
4. Las operaciones de mezcla en vivo que modifican campos de `RoutingSnapshot` (ganancia de fuente, ganancia de envío, `isSourceMuted`, `mixSends[].isMuted`, `Solo`, entrada física y autorización efectiva de Click a FOH) **DEBEN** publicarse al motor exclusivamente a través de la frontera única de `API-07` sobre el Triple-Buffer *lock-free* de 3 slots, sin esperar confirmación bloqueante en el hilo UI. La única excepción normativa fuera de `RoutingSnapshot` es **`isClickMuted` (Mute Click)**, publicada mediante bandera atómica disjunta `std::atomic<bool>` (`release`/`acquire`, `is_always_lock_free`) por `API-06.setMute(CLICK)`.

### 3.4 Seguridad de concurrencia
1. Los cuatro dominios de hilo de Arquitectura §3.1 son normativos: UI/Main, Control & Ingesta Worker, Disk Streaming I/O y callback RT.
2. Ninguna abstracción **PUEDE** permitir que una operación de UI o persistencia bloquee el procesamiento de audio.
3. La invalidación de handles USB **DEBE** usar `generationId` atómico (`ADR-06`, `ERR-01`) siguiendo estrictamente la secuencia única de §3.6 y `API-09`.
4. **Frontera de publicación y reclamación de memoria RT (`QA-01`, `QA-02`, `N-01`, `N-09`):** Todos los campos pertenecientes a `RoutingSnapshot` (ruteo 1:1, ganancias de fuente/envío, `isSourceMuted`, `mixSends[].isMuted`, `Solo`, configuración de entrada física y autorización efectiva de Click a FOH) **DEBEN** llegar al hilo RT exclusivamente mediante el **Triple-Buffer *lock-free* de 3 slots** publicado por `API-07` (`sharedReady.exchange(writerSlot | NEW_BIT, memory_order_acq_rel)` con `static_assert(std::atomic<uint32_t>::is_always_lock_free)`, impidiendo reutilizar el slot que el callback RT aún lee y estableciendo sincronización mediante relaciones exactas *reads-from* más inicialización previa a `API-09.start()`, Arquitectura §3.1; **no** se promete *wait-free*). El callback RT **DEBE** adquirir su slot una sola vez al inicio de cada bloque y leer snapshot y autorización efectiva de ese mismo slot. La **única excepción** fuera del snapshot es **`isClickMuted` (Mute Click)**, que viaja por una variable atómica disjunta `std::atomic<bool> clickMuted` (`release`/`acquire`, `static_assert(is_always_lock_free)`, leída una vez por bloque RT), sin interacción con el Triple-Buffer, `ValidationReceipt` ni `contentFingerprint`.

### 3.5 Prohibición de operaciones bloqueantes en el callback RT
El callback RT **NUNCA DEBE**:
- Realizar E/S de disco o de sistema de archivos.
- Adquirir `std::mutex` u otro *lock* bloqueante.
- Asignar o liberar memoria dinámica (`malloc`/`new`).
- Lanzar o capturar excepciones.
- Escribir logs a disco.
- Invocar JNI hacia la JVM.
- Consultar Room, DataStore o cualquier repositorio.

### 3.6 Gestión explícita del ciclo de vida de recursos
1. Toda carga de canción **DEBE** liberar primero los buffers de la canción saliente antes de abrir la siguiente (`RF-15`).
2. Toda desconexión USB o cierre de sesión (`API-06.closeSession()`) **DEBE** seguir estrictamente la secuencia única de 4 pasos: **(a) incrementar atómicamente `activeGenerationId` (`release`) mientras el callback sigue vivo** → **(b) `API-09.stop()`** (sin nuevas invocaciones; las invocaciones en vuelo terminan antes del retorno) → **(c) `API-09.closeAndInvalidate(oldGen)`** hasta quiescencia completa (cero invocaciones activas; cierre del stream e invalidación del handle) → **(d) destruir `AudioCallback` solo después del retorno de `closeAndInvalidate()`**. Tras ese retorno no hay invocaciones posteriores.
3. El *Foreground Service* **DEBE** iniciarse en primer plano y detenerse de forma explícita al cerrar la sesión de audio.
4. El setlist temporal, el estado Solo, la posición de transporte y el Modo Escenario **DEBEN** descartarse o reiniciarse según la política de volatilidad del SRS §2.2.

### 3.7 Doble verificación de invariantes
Las reglas de exclusividad 1:1, bloqueo de Click a FOH, techo `-6 dBFS` y no-fallback al altavoz interno **DEBEN** validarse en dominio y, cuando aplique al procesamiento, también dentro del motor nativo.

### 3.8 Confirmación de éxito persistente
Una operación de importación, eliminación o guardado de configuración **NO DEBE** reportarse como exitosa a la UI antes de confirmar el resultado persistente exigido por el journal o por la transacción Room correspondiente.

### 3.9 Decisiones que este documento no reabre
Android nativo; Kotlin + C++17/20 vía JNI; 100% *offline*; hasta 6 stems WAV mono; UMC22 de 2 salidas; UMC404HD condicionada a `OD-01`; exclusividad física 1:1; Click bloqueado a FOH por defecto; Solo volátil; Auto-Trim solo atenuador; Peak Limiter `-6 dBFS` Sample Peak; 1 entrada física mono hacia Monitor; sin *gapless* ni *crossfade*; Room + sistema de archivos con journal; sin API REST, nube, sincronización ni control remoto.

---

## 4. Inventario y mapa de interfaces

### 4.1 Distinción de tipos de interfaz

| Tipo | Definición | Ejemplos |
| :--- | :--- | :--- |
| **Interfaz lógica** | Contrato funcional que un consumidor autorizado invoca. | `ITransportController`, `IAudioEngineController` |
| **Interfaz de implementación** | Realización concreta en un módulo aprobado. | `TransportStateMachine`, repositorios Room, `AudioEngine` |
| **Adaptador / frontera** | Traduce entre planos o plataformas sin poseer la regla de negocio. | `AudioEngineBridge` (`API-14`), `IAudioDeviceBackend` (`API-09`) |

`INativeAudioBridge` **no** sustituye a `IAudioEngineController`. El primero es la frontera JNI; el segundo es el contrato funcional de control del motor.

### 4.2 Inventario `API-01`…`API-14`

| ID | Interfaz / contrato | Tipo | Proveedor (módulo / componente) | Consumidores autorizados | Dirección | Responsabilidad |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **API-01** | `ITransportController` | Lógica | `:core-domain` / `TransportStateMachine` | `:feature-stage-mixer`, `:feature-setlist` vía casos de uso; orquestador de sesión | UI/casos de uso → dominio; dominio → motor | Comandos y estados del transporte. |
| **API-02** | `ILibraryRepository` | Lógica | Puerto en `:core-domain`; implementación en `:core-data` | Casos de uso de biblioteca; `:feature-library` vía dominio | Dominio ↔ persistencia | Acceso a canciones y biblioteca. |
| **API-03** | `ISetlistRepository` | Lógica | Puerto en `:core-domain`; implementación en `:core-data` | Casos de uso de setlists; `:feature-setlist` vía dominio | Dominio ↔ persistencia | Setlists permanentes. |
| **API-04** | `ITemporarySetlistSession` | Lógica | `:core-domain` (estado volátil en RAM) | `:feature-setlist`, `:feature-stage-mixer` vía casos de uso | UI → sesión en memoria | Gestión volátil del setlist temporal. |
| **API-05** | `ISongConfigurationRepository` | Lógica | Puerto en `:core-domain`; implementación en `:core-data` | Editor de ruteo/mezcla; carga de canción | Dominio ↔ persistencia | Configuración persistente de cada canción. |
| **API-06** | `IAudioEngineController` | Lógica | `:core-audio-bridge` sobre `AudioEngine` | `API-01`, orquestador de sesión | Dominio → motor | Control funcional del motor de audio. |
| **API-07** | `IAudioRoutingController` | Lógica | Validador de dominio + aplicación de `RoutingSnapshot` en motor | Editor de ruteo; carga de canción | Dominio → motor | Asignación de canales, buses y salidas. |
| **API-08** | `IAudioInputController` | Lógica | `:core-audio-bridge` + captura nativa | Sesión de audio; mezclador de Monitor | Dominio → motor | Captura de una entrada física mono. |
| **API-09** | `IAudioDeviceBackend` | Adaptador nativo | `:native-audio-engine` (`OboeBackend`; backend 4 salidas condicionado a `OD-01`) | `AudioEngine` exclusivamente | Motor ↔ dispositivo USB | Abstracción del dispositivo de audio USB. |
| **API-10** | `IUsbHardwareCoordinator` | Lógica / servicio Android | `:core-audio-bridge` / `UsbHardwareCoordinator` | `API-12`, `API-01`, `API-06` | Android OS ↔ app | Autorización, conexión, desconexión y recuperación USB. |
| **API-11** | `IAudioTelemetryProvider` | Lógica | `:core-audio-bridge` / `TelemetryLogger` | UI de medidores; harness de certificación; exportación manual | Motor → telemetría → UI/logs | Métricas, eventos y diagnósticos del motor. |
| **API-12** | `IAudioSessionLifecycle` | Lógica / servicio Android | `:core-audio-bridge` / `AudioSessionForegroundService` | `:app`, sesión en vivo | Android OS ↔ sesión | Integración del servicio de audio con Android. |
| **API-13** | `IAudioPersistenceJournal` | Lógica | `:core-data` / journal `persistence_ops` | Casos de uso de importación/eliminación; recuperación al arranque | Dominio ↔ Room+FS | Coordinación y recuperación de operaciones Room + FS. |
| **API-14** | `INativeAudioBridge` | Frontera JNI | `:core-audio-bridge` / `AudioEngineBridge` | `API-06`, `API-07`, `API-08`, `API-11` | Kotlin ↔ C++ | Frontera de comunicación Kotlin ↔ C++ mediante JNI. |

### 4.3 Mapa de relaciones
El diagrama siguiente es un mapa de responsabilidades y dependencias. No sustituye el diagrama de módulos de Arquitectura §1.2 ni modifica la arquitectura aprobada.

```mermaid
flowchart TB
    UI["UI / Features Kotlin"] --> DOM["core-domain\nAPI-01 API-04"]
    DOM --> DATA["core-data\nAPI-02 API-03 API-05 API-13"]
    DOM --> BR["core-audio-bridge\nAPI-06 API-07 API-08 API-10 API-11 API-12"]
    DATA --> JRN["persistence_ops + FS privado"]
    BR --> USB["API-10 UsbHardwareCoordinator"]
    BR --> FG["AudioSessionForegroundService"]
    USB -->|"deviceId / generationId"| ENGCTL["API-06 AudioEngineController"]
    ENGCTL --> JNI["API-14 AudioEngineBridge / JNI"]
    JNI --> ENG["native-audio-engine"]
    ENG --> BE["API-09 IAudioDeviceBackend"]
    ENG -->|"SPSC telemetria"| JNI
    JNI -->|"nativePollTelemetry"| DRAIN["Drenador unico TelemetryLogger"]
    DRAIN --> TEL["API-11 colas UI / harness / logs"]
```

Reglas del mapa:
1. `UsbHardwareCoordinator` **no** habla con el motor C++ ni con `IAudioDeviceBackend`.
2. Toda orden Kotlin hacia el motor **DEBE** atravesar `API-06` y `API-14`.
3. Solo `AudioEngine` consume `API-09`.

### 4.4 Flujo de control y flujo RT

```mermaid
flowchart LR
    subgraph control [Plano de control Kotlin]
        F["Features"] --> UC["Casos de uso"]
        UC --> T["API-01 Transporte"]
        UC --> P["API-02/03/05/13 Persistencia"]
        UC --> U["API-10 USB"]
        T --> E["API-06 Motor"]
        U -->|"deviceId / generationId"| E
        E --> N["API-14 JNI"]
    end
    subgraph rt [Plano RT C++]
        N --> C["Callback RT"]
        C --> B["API-09 Backend USB"]
        C --> M["SPSC telemetria"]
    end
    M --> N
    N -->|"nativePollTelemetry"| D["Drenador unico TelemetryLogger"]
    D --> UIm["API-11 UI"]
    D --> H["API-11 harness"]
    D --> L["API-11 logs"]
```

### 4.5 Requisitos SRS asociados al inventario

| Contrato | Requisitos SRS principales | Controles `04` |
| :--- | :--- | :--- |
| **API-01** | `RF-13`…`RF-19`, `ERR-01`…`ERR-03`, `ERR-06`, `ERR-07`, `ERR-11`, `RNF-02`, `RNF-03` | `CTRL-P08`, `CTRL-R01`, `CTRL-R02`, `CTRL-R04` |
| **API-02** | `DAT-01`…`DAT-03`, `RF-01`…`RF-07`, `RF-12`, `ERR-05`, `ERR-06`, `INT-05` | `CTRL-P01`, `CTRL-P02`, `CTRL-D03` |
| **API-03** | `DAT-05`, `RF-08`, `RF-10`, `RF-12` | `CTRL-P02` |
| **API-04** | `DAT-06`, `RF-09`…`RF-11` | — |
| **API-05** | `DAT-02`, `DAT-04`, `RF-20`…`RF-28`, `RNF-12` | `CTRL-P04` |
| **API-06** | `RF-13`…`RF-15`, `RF-31`…`RF-34`, `RNF-02`…`RNF-05`, `ERR-07`, `ERR-08`, `ERR-11` | `CTRL-P03`, `CTRL-P05` |
| **API-07** | `RF-20`…`RF-28`, `RNF-09`, `DAT-04` | `CTRL-P04`, `CTRL-D04` |
| **API-08** | `RF-29`, `RF-30`, `ERR-04`, `RNF-01` | `CTRL-R03` |
| **API-09** | `RF-35`, `ERR-01`…`ERR-03`, `ERR-09`, `ERR-10`, `INT-02` | `CTRL-P06` |
| **API-10** | `RF-35`, `RF-37`, `ERR-01`…`ERR-03`, `ERR-10`, `INT-02`, `INT-03` | `CTRL-P06`, `CTRL-D02`, `CTRL-R01` |
| **API-11** | `RF-34`, `ERR-08`, `RNF-06`, `RNF-08`, `RNF-15` | `CTRL-D01`, `CTRL-D02` |
| **API-12** | `RF-19`, `RF-36`, `RF-37`, `ERR-04`, `ERR-09`, `INT-03`, `RNF-13` | `CTRL-P07`, `CTRL-R03` |
| **API-13** | `RF-05`, `RF-12`, `RNF-12`, `ERR-05` | `CTRL-P02`, `THR-04` |
| **API-14** | `INT-04`, `RNF-06`, `ERR-01`, `ERR-08` | `CTRL-P03`, `CTRL-P06`, `THR-18` |

### 4.6 Consumidores prohibidos
- La UI **NO DEBE** consumir `API-09` ni `API-14`.
- El callback RT **NO DEBE** consumir repositorios, telemetría en disco ni APIs Android.
- `API-04` **NO DEBE** escribir en `API-03` ni alterar canciones de `API-02`.
- `API-14` **NO DEBE** exponer operaciones de persistencia.

---

## 5. Contratos de dominio y aplicación

Los contratos de esta sección se ejecutan en el plano de control. Ninguna de sus operaciones de persistencia o de E/S **PUEDE** invocarse desde el callback RT.

### 5.1 Tipos y estructuras compartidas de dominio

| Tipo | Campos / valores | Restricciones |
| :--- | :--- | :--- |
| `SongId` / `StemId` / `SetlistId` / `TxId` | UUID | Identificador persistente. |
| `SampleRateHz` | `44100` \| `48000` | Única por canción (`RF-03`). |
| `GainDb` | `NegativeInfinity` (`-∞`) \| `Finite(db ≤ +6.0)` | Representación uniforme para fuente, envío y entrada lógica (`N-03`): `NegativeInfinity` se persiste como `REAL NULL` en Room, se serializa como `"NEG_INF"` en `contentFingerprint` y produce exactamente `0.0f` en DSP; `Finite(db)` (`0.0 dB` = `1.0f`) rechaza `NaN`, `±Infinity` y valores `> +6.0 dB` (`API-ERR-GAIN-RANGE`). Prohibido aproximar `-∞` como `-144 dB`. |
| `TransportState` | `IDLE`, `LOADING`, `READY`, `PLAYING`, `PAUSED`, `SONG_ERROR`, `SAFE_STOPPED_USB_ERROR`, `SAFE_STOPPED_AUDIO_ERROR` | Máquina de estados SRS §3.3. |
| `TransportCommand` | `SELECT_SONG`, `PLAY`, `PAUSE`, `STOP`, `NEXT`, `PREV`, `CANCEL_LOAD`, `RETRY`, `USER_CONFIRM_RESTORE`, `USER_CONFIRM_AUDIO_RECOVERY` | Sujeto a la tabla de transiciones. |
| `BusType` | `FOH_1`, `FOH_2`, `FOH_3`, `MONITOR` | `FOH_2` y `FOH_3` solo aplican a topología 4 salidas, condicionada a `OD-01`. |
| `PhysicalOutputIndex` | `UNASSIGNED (-1)` o `0 .. N-1` | `N = 2` en UMC22; `N = 4` en UMC404HD si `OD-01` cierra viable. |
| `RoutingSnapshot` | Asignación 1:1, envíos, Mute, Solo volátil, Click, entrada y `allowClickToExternalOutput` | Tras validar, el candidato es inmutable. La autorización dentro del snapshot es la propuesta de ese candidato. La autorización efectiva es el valor almacenado en el mismo slot publicado que el snapshot. El motor solo observa ambos al leer ese slot. |
| `ValidationReceipt` | `validationId`, `sessionGeneration`, `contentFingerprint`, autorización propuesta y capacidades usadas | Comprobante de una validación aceptada. `validationId` lo emite `validate()` en el punto de linealización del plano de control y queda ligado a ese identificador, a `sessionGeneration` y a `contentFingerprint`. Solo el último `validationId` aceptado de la sesión puede consumirse y es de uso único: se consume solo cuando la publicación del `writerSlot` en el Triple-Buffer termina con `sharedReady.exchange(writerSlot \| NEW_BIT, memory_order_acq_rel)` exitoso, y después no puede reutilizarse aunque no haya ocurrido una nueva validación. Un comprobante obsoleto, ya consumido, de otra validación, de otra sesión, cruzado o de un candidato alterado **no** autoriza publicar. |
| `SessionGeneration` | Entero de la sesión de motor vigente | Alineado con el `generationId` de la sesión abierta. Cerrar o reemplazar la sesión invalida los comprobantes anteriores. |
| `LoadRequestId` | Entero monotónico | Identifica una precarga. |
| `StageModeState` | `inactive` \| `active` | Volátil; inicia `inactive` en arranque en frío. |
| `Result<T>` | `Success(T)` \| `Failure(ApiError)` | Toda operación de dominio **DEBE** devolver resultado explícito. |

### 5.2 API-01 — `ITransportController`

| Campo | Contenido |
| :--- | :--- |
| **ID** | `API-01` |
| **Nombre** | `ITransportController` |
| **Propósito** | Recibir comandos de transporte, aplicar la máquina de estados normativa y confirmar transiciones efectivas. |
| **Proveedor** | `:core-domain` / `TransportStateMachine` |
| **Consumidor** | Casos de uso invocados por `:feature-stage-mixer` y `:feature-setlist`; orquestador de sesión. La UI **no** habla con el motor. |
| **Concurrencia** | Invocable desde el hilo de control / *main* para comandos. Las confirmaciones del motor llegan por el worker de control. El callback RT **no** invoca esta interfaz. |
| **Ciclo de vida** | Se crea con la sesión de la app. Al arranque en frío el estado **DEBE** ser `IDLE` en `00:00`, sin auto-reproducción. Al cerrar el proceso se descarta el estado volátil. |
| **Trazabilidad** | `RF-13`…`RF-19`, `ERR-01`…`ERR-03`, `ERR-06`, `ERR-07`, `ERR-11`, `RNF-02`, `RNF-03`, `AC-03`, `AC-09`, `AC-11` |
| **Verificación** | `TST-API-01-*` (sección 12) |

#### Operaciones

| Operación | Entradas | Salida de éxito | Errores / rechazo |
| :--- | :--- | :--- | :--- |
| `getState()` | — | `TransportSnapshot { state, songId?, positionFrames, loadRequestId, usbGenerationId }` | — |
| `selectSong(songId, loadRequestId?)` | `SongId` existente; `loadRequestId` lo asigna el controlador | Transición a `LOADING` con nuevo `loadRequestId` | `API-ERR-SONG-NOT-FOUND`; en `PLAYING` → `API-ERR-INVALID-TRANSITION`; USB inválido → permanece o entra en `SAFE_STOPPED_USB_ERROR` |
| `play()` | Estado `READY` o `PAUSED`; canción precargada | Transición a `PLAYING` tras publicar la orden al motor | `API-ERR-INVALID-TRANSITION`; `API-ERR-USB-NOT-READY`; `API-ERR-SAMPLE-RATE` |
| `pause()` | Estado `PLAYING` | `PAUSED` conservando `positionFrames` | `API-ERR-INVALID-TRANSITION` |
| `stop()` | Estado `PLAYING` o `PAUSED` | `READY` en `00:00` **solo después** de `onEngineStopped()` | `API-ERR-INVALID-TRANSITION` |
| `next()` / `previous()` | Estado `READY`, `PAUSED` o `SONG_ERROR`; hay adyacente | `LOADING` de la canción adyacente | En límite → `API-ERR-SETLIST-BOUND` sin cambiar de canción; en `PLAYING` → `API-ERR-INVALID-TRANSITION` |
| `cancelLoad()` | Estado `LOADING` | `IDLE` tras liberar recursos parciales | Fuera de `LOADING` → `API-ERR-INVALID-TRANSITION` |
| `onSongEnded()` | Estado `PLAYING` y fin natural | Si hay siguiente: libera la saliente y precarga automáticamente la siguiente vía `LOADING` → `READY`; el paso a `PLAYING` permanece manual. Si es última: permanece en `READY` en `00:00` | Fallo de precarga → `SONG_ERROR` |
| `onLoadCompleted(loadRequestId, result)` | Callback de precarga | `READY` si `loadRequestId` vigente y `LOAD_OK` | `loadRequestId` obsoleto → descarte silencioso; `LOAD_FAIL` vigente → `SONG_ERROR` |
| `retryLoad()` | Estado `SONG_ERROR` y canción previamente seleccionada | `LOADING` con nuevo `loadRequestId` | Fuera de `SONG_ERROR` → `API-ERR-INVALID-TRANSITION` |
| `onEngineStopped()` | Confirmación de `API-06.stop()` | Si el estado vigente espera `STOP`, transiciona a `READY` en `00:00` | Confirmación de una generación o carga obsoleta → descarte |
| `onUsbDisconnected()` | Evento de `API-10` | Destino según la matriz §5.2.1. En `LOADING`, `READY`, `PLAYING`, `PAUSED`, `SONG_ERROR` o `SAFE_STOPPED_AUDIO_ERROR` → `SAFE_STOPPED_USB_ERROR`. En `IDLE` el transporte permanece `IDLE` y el dispositivo queda invalidado. | — |
| `onFatalAudioError(diagnostic)` | Evento de `API-06` | Destino según la matriz §5.2.1. En `LOADING`, `READY`, `PLAYING`, `PAUSED` o `SONG_ERROR` → `SAFE_STOPPED_AUDIO_ERROR`. | En `IDLE` o en un estado seguro ya alcanzado → descarte; no hay auto-reproducción |
| `confirmUsbRestore()` | `SAFE_STOPPED_USB_ERROR` + interfaz reenumerada | `LOADING` si hay canción compatible; `IDLE` si no hay canción o hay incompatibilidad | Sin confirmación del usuario **no** hay restauración ni auto-reproducción |
| `confirmAudioRecovery()` | `SAFE_STOPPED_AUDIO_ERROR` | Reinicializa motor y, si aplica, `LOADING` | Fallo de reinicio → permanece en `SAFE_STOPPED_AUDIO_ERROR` |
| `setStageMode(active)` | Booleano | Actualiza `StageModeState` | — |

#### Tabla de transiciones válidas

| Estado origen | Comando / evento | Estado destino | Condición |
| :--- | :--- | :--- | :--- |
| `IDLE` | `SELECT_SONG` | `LOADING` | USB válida y canción existente |
| `IDLE` | `USB_DISCONNECT` | `IDLE` | El transporte no cambia; el dispositivo queda invalidado y no hay fallback interno |
| `IDLE` | `FATAL_AUDIO_ERR` | `IDLE` | Evento descartado si no hay sesión de motor activa |
| `LOADING` | `LOAD_OK` vigente | `READY` | Integridad de stems y *pre-roll* completo |
| `LOADING` | `LOAD_FAIL` vigente (`ERR-06` / `ERR-07`) | `SONG_ERROR` | Limpieza de buffers parciales |
| `LOADING` | `CANCEL_LOAD` | `IDLE` | Recursos parciales liberados |
| `LOADING` | `SELECT_SONG` | `LOADING` | Cancela la carga previa, libera recursos e inicia otra |
| `LOADING` | `USB_DISCONNECT` | `SAFE_STOPPED_USB_ERROR` | Cancela precarga, libera buffers e invalida dispositivo |
| `LOADING` | `FATAL_AUDIO_ERR` | `SAFE_STOPPED_AUDIO_ERROR` | Cancela precarga y detiene el motor |
| `READY` | `PLAY` | `PLAYING` | Canción precargada |
| `READY` | `NEXT` / `PREV` / `SELECT_SONG` | `LOADING` | Hay canción destino válida |
| `READY` | `USB_DISCONNECT` | `SAFE_STOPPED_USB_ERROR` | Invalida dispositivo; conserva canción seleccionada |
| `READY` | `FATAL_AUDIO_ERR` | `SAFE_STOPPED_AUDIO_ERROR` | Detiene el motor; USB puede seguir conectada |
| `PLAYING` | `PAUSE` | `PAUSED` | — |
| `PLAYING` | `STOP` | `READY` | Solo tras confirmación de detención del motor |
| `PLAYING` | `SONG_END` con siguiente | `LOADING` y, tras `LOAD_OK`, `READY` | Precarga automática de la siguiente; `PLAYING` solo por `Play` manual; sin auto-reproducción ni *gapless* |
| `PLAYING` | `SONG_END` última | `READY` | `00:00`; sin auto-reproducción |
| `PLAYING` | `NEXT` / `PREV` / `SELECT_SONG` | **Permanece `PLAYING`** | Rechazo obligatorio (`RF-18`) |
| `PLAYING` | `USB_DISCONNECT` | `SAFE_STOPPED_USB_ERROR` | ≤ 50 ms desde notificación del SO (`ERR-01`) |
| `PLAYING` | `FATAL_AUDIO_ERR` | `SAFE_STOPPED_AUDIO_ERROR` | USB puede seguir conectada (`ERR-11`) |
| `PAUSED` | `PLAY` | `PLAYING` | — |
| `PAUSED` | `STOP` | `READY` | Confirmación de motor y `00:00` |
| `PAUSED` | `NEXT` / `PREV` / `SELECT_SONG` | `LOADING` | — |
| `PAUSED` | `USB_DISCONNECT` | `SAFE_STOPPED_USB_ERROR` | Aplica aunque la reproducción esté pausada (`ERR-01`, `ERR-03`) |
| `PAUSED` | `FATAL_AUDIO_ERR` | `SAFE_STOPPED_AUDIO_ERROR` | Aplica aunque la reproducción esté pausada (`ERR-11`) |
| `SONG_ERROR` | `SELECT_SONG` / `NEXT` / `PREV` / `RETRY` | `LOADING` | Otra canción o reintento de la misma canción |
| `SONG_ERROR` | `USB_DISCONNECT` | `SAFE_STOPPED_USB_ERROR` | — |
| `SONG_ERROR` | `FATAL_AUDIO_ERR` | `SAFE_STOPPED_AUDIO_ERROR` | Error fatal con USB conectada (`ERR-11`) |
| `SAFE_STOPPED_USB_ERROR` | `USB_RECONNECT` + `USER_CONFIRM_RESTORE` + compatible | `LOADING` | Nunca entra directo a `READY` ni auto-reproduce |
| `SAFE_STOPPED_USB_ERROR` | Reconexión incompatible o sin canción previa | `IDLE` | `ERR-02` |
| `SAFE_STOPPED_AUDIO_ERROR` | `USER_CONFIRM_AUDIO_RECOVERY` exitoso | `LOADING` o `IDLE` | Sin exigir desconexión física USB |
| `SAFE_STOPPED_AUDIO_ERROR` | Reinicio fallido | Permanece | Diagnóstico visible |
| `SAFE_STOPPED_AUDIO_ERROR` | `USB_DISCONNECT` | `SAFE_STOPPED_USB_ERROR` | — |

#### Comportamientos obligatorios
1. `Stop` **DEBE** silenciar todas las salidas activas en `≤ 20 ms` (`RNF-03`) y posicionar el puntero interno en `00:00`. La UI **DEBE** actualizar el contador a `00:00` únicamente después de la confirmación de detención efectiva del motor (`RF-14`).
2. `Play` con canción en `READY` **DEBE** producir el primer audio en `≤ 50 ms` (`RNF-02`). El instante de medición es la orden `play()` y el evento `firstAudibleBlock` de `API-11`.
3. `NEXT` y `PREV` en los límites del setlist **DEBEN** permanecer en la canción actual (`RF-17`).
4. Tras `SONG_END` con siguiente canción, el sistema **DEBE** liberar la saliente y precargar automáticamente la siguiente hasta `READY` en `00:00`. El paso a `PLAYING` **DEBE** ser manual (`Play`). **NO DEBE** existir *crossfade*, *gapless* ni auto-reproducción (`RF-15`). La última canción **DEBE** permanecer en `READY` en `00:00`.
5. Una respuesta `LOAD_OK` / `LOAD_FAIL` con `loadRequestId` distinto del vigente **DEBE** descartarse.
6. Con Modo Escenario activo, `next()`, `previous()` y `selectSong()` **DEBEN** rechazarse durante `PLAYING` con la misma regla de `RF-18`; la edición de biblioteca, setlists y ruteo **DEBE** rechazarse con `API-ERR-STAGE-LOCKED`. `play()`, `pause()`, `stop()`, mezcla de Monitor y Mute de Click **DEBEN** permanecer invocables (`RF-19`).

#### 5.2.1 Matriz de errores de sesión
Durante una sesión, `USB_DISCONNECT` y `FATAL_AUDIO_ERR` **DEBEN** resolverse así, con independencia de que la reproducción esté activa o pausada:

| Estado origen | `USB_DISCONNECT` | `FATAL_AUDIO_ERR` |
| :--- | :--- | :--- |
| `IDLE` | Permanece `IDLE`; dispositivo invalidado | Permanece `IDLE`; evento descartado |
| `LOADING` | `SAFE_STOPPED_USB_ERROR`; cancela precarga | `SAFE_STOPPED_AUDIO_ERROR`; cancela precarga |
| `READY` | `SAFE_STOPPED_USB_ERROR` | `SAFE_STOPPED_AUDIO_ERROR` |
| `PLAYING` | `SAFE_STOPPED_USB_ERROR` | `SAFE_STOPPED_AUDIO_ERROR` |
| `PAUSED` | `SAFE_STOPPED_USB_ERROR` | `SAFE_STOPPED_AUDIO_ERROR` |
| `SONG_ERROR` | `SAFE_STOPPED_USB_ERROR` | `SAFE_STOPPED_AUDIO_ERROR` |
| `SAFE_STOPPED_AUDIO_ERROR` | `SAFE_STOPPED_USB_ERROR` | Permanece; diagnóstico actualizado |
| `SAFE_STOPPED_USB_ERROR` | Permanece | No aplica: el dispositivo ya está invalidado |

Ninguna de estas transiciones **PUEDE** auto-reproducir ni desviar audio al altavoz interno.

### 5.3 API-02 — `ILibraryRepository`

| Campo | Contenido |
| :--- | :--- |
| **ID** | `API-02` |
| **Nombre** | `ILibraryRepository` |
| **Propósito** | Exponer la biblioteca persistente de canciones y orquestar importación, consulta y eliminación a través del journal. |
| **Proveedor** | Puerto en `:core-domain`; implementación en `:core-data`. |
| **Consumidor** | Casos de uso de biblioteca invocados por `:feature-library`; `API-01` y `API-04` para resolver referencias. |
| **Concurrencia** | Hilo worker de control / `Dispatchers.IO`. Prohibido en hilo principal y en callback RT. |
| **Ciclo de vida** | Disponible solo después de que `API-13.recoverOnStartup()` complete. La biblioteca **no** se expone a la UI antes de esa recuperación. |
| **Trazabilidad** | `DAT-01`…`DAT-03`, `RF-01`…`RF-07`, `RF-12`, `ERR-05`, `ERR-06`, `RNF-12`, `RNF-16`, `INT-05`, `AC-01` |
| **Verificación** | `TST-API-02-*` |

#### Operaciones

| Operación | Entradas | Salida de éxito | Errores |
| :--- | :--- | :--- | :--- |
| `listSongs()` | — | Lista de `SongSummary { songId, title, sampleRateHz, stemCount, integrity }` | Fallo de lectura → `API-ERR-PERSISTENCE` |
| `getSong(songId)` | `SongId` | `SongRecord` completo o ausencia | `API-ERR-SONG-NOT-FOUND` |
| `importSong(request)` | `title`; de 1 a 6 archivos WAV en total, Click incluido, como `WavImportSource` SAF de solo lectura | `SongId` visible **solo** tras `API-13` en `COMMITTED` y grafo Room + WAV privados íntegros | Menos de 1 o más de 6 archivos, o 6 stems más un Click adicional → `API-ERR-INVALID-ARGUMENT`; formato/cabecera/tasa → `API-ERR-WAV-REJECTED` (`ERR-05`); rollback → `API-ERR-IMPORT-ROLLED-BACK`; cuarentena → `API-ERR-RECOVERABLE-INCONSISTENCY` |
| `deleteSong(songId, acknowledgedSetlistRefs)` | Confirmación si hay referencias en setlists | Canción, WAV privados y referencias eliminados de forma atómica respecto del journal | Sin confirmación → `API-ERR-DELETE-NEEDS-CONFIRMATION`; fallo pre-commit → canción íntegra; cuarentena si la matriz lo exige |
| `verifySongIntegrity(songId)` | `SongId` | `IntegrityReport { ok, missingOrCorruptStems[] }` | Usado por `LOADING` (`RF-07`) |

#### Reglas de importación
1. Formatos y estructura admitidos (`RF-01`, `RF-02`, `N-06`, `N-12`): WAV PCM sin comprimir, `16` o `24` bit, `44.1` o `48` kHz, `1` o `2` canales, validado en aritmética entera segura de 64-bit sin signo verificando: (a) `fileSize ≥ 44`, `RIFF`/`WAVE` y `8 + riffChunkSize ≤ fileSize` (`riffEnd`); (b) recorrido de *chunks* con *padding* de alineación RIFF dentro de `riffEnd` y tope `MAX_UNKNOWN_CHUNKS = 64`; (c) **`WAVE_FORMAT_PCM` (`AudioFormat == 1`)** con `fmtChunkSize ≥ 16` (y `18 + cbSize ≤ fmtChunkSize` si `fmtChunkSize ≥ 18`), o **`WAVE_FORMAT_EXTENSIBLE` (`AudioFormat == 0xFFFE`)** con `fmtChunkSize ≥ 40`, `cbSize ≥ 22`, **`18 + cbSize ≤ fmtChunkSize`**, `SubFormat == KSDATAFORMAT_SUBTYPE_PCM` (`{00000001-0000-0010-8000-00AA00389B71}`), `ValidBitsPerSample == BitsPerSample ∈ {16, 24}` y **lista blanca estricta de `dwChannelMask` (`N-12`)**: `{0x00000000, 0x00000004 (SPEAKER_FRONT_CENTER)}` para `NumChannels == 1` y `{0x00000000, 0x00000003 (SPEAKER_FRONT_LEFT | SPEAKER_FRONT_RIGHT)}` para `NumChannels == 2` (rechazando cualquier otra máscara de altavoces o bit reservado/desconocido); (d) `BlockAlign == NumChannels * (BitsPerSample / 8)` y `ByteRate == SampleRate * BlockAlign`; y (e) *chunk* `data` dentro de `riffEnd` cumpliendo **`dataChunkSize > 0`** y **`dataChunkSize % BlockAlign == 0`**. Cualquier incumplimiento **DEBE** rechazarse con `API-ERR-WAV-REJECTED` (`ERR-05`).
2. La validación de cabecera y límites **DEBE** ocurrir antes de aceptar el archivo (`RF-02`, `CTRL-P01`).
3. Todo estéreo **DEBE** convertirse una sola vez a mono con $Mono = 0.5(L + R)$ en `float32`/`float64`, redondeo al entero más cercano y *clamping* (`RF-04`), escribiendo siempre el archivo en almacenamiento privado como WAV PCM mono canónico **`AudioFormat == 1`**.
4. El archivo externo **DEBE** abrirse en solo lectura y permanecer inalterado (`RF-04`, `RF-06`).
5. El éxito **NO DEBE** publicarse si el journal `API-13` no alcanzó el punto de commit (`COMMITTED`). Todo fallo previo al commit revierte íntegramente el estado original (ningún estado `PENDING`/`ROLLBACK_REQUIRED` puede promoverse a `COMMITTED`); todo fallo posterior al commit (`COMMITTED`) se completa hacia adelante en `recoverOnStartup()`; toda contradicción se preserva en cuarentena durable (`filesDir/quarantine/` + `quarantine_entries`) sin borrado por inferencia.
6. `importSong` acepta de 1 a 6 archivos WAV en total. Ese máximo incluye el Click. Seis stems más un Click adicional **DEBEN** rechazarse (`RF-01`, `DAT-03`, `OD-10`).

### 5.4 API-03 — `ISetlistRepository`

| Campo | Contenido |
| :--- | :--- |
| **ID** | `API-03` |
| **Nombre** | `ISetlistRepository` |
| **Propósito** | Persistir setlists permanentes y sus referencias ordenadas a canciones. |
| **Proveedor** | Puerto en `:core-domain`; implementación en `:core-data`. |
| **Consumidor** | Casos de uso de `:feature-setlist`; `API-01` para resolver `NEXT`/`PREV` cuando la sesión activa es un setlist permanente. |
| **Concurrencia** | Worker de control. Escrituras atómicas en transacción Room. |
| **Ciclo de vida** | Persistente. Sobrevive al cierre de la app. |
| **Trazabilidad** | `DAT-05`, `RF-08`, `RF-10`, `RF-12`, `AC-03` |
| **Verificación** | `TST-API-03-*` |

#### Operaciones

| Operación | Entradas | Salida | Errores |
| :--- | :--- | :--- | :--- |
| `listSetlists()` | — | `SetlistSummary[]` | `API-ERR-PERSISTENCE` |
| `getSetlist(setlistId)` | `SetlistId` | Lista ordenada de `SongId` | `API-ERR-SETLIST-NOT-FOUND` |
| `createSetlist(name)` | Nombre no vacío | `SetlistId` | `API-ERR-INVALID-ARGUMENT` |
| `renameSetlist(setlistId, name)` | Nombre no vacío | Confirmación persistente | `API-ERR-SETLIST-NOT-FOUND` |
| `deleteSetlist(setlistId)` | `SetlistId` | Setlist y `setlist_items` eliminados; canciones de biblioteca intactas | `API-ERR-SETLIST-NOT-FOUND` |
| `addSong(setlistId, songId, position?)` | Canción existente | Lista reordenada persistida | `API-ERR-SONG-NOT-FOUND` |
| `removeSong(setlistId, songId)` | Referencia existente | Lista compactada | `API-ERR-SONG-NOT-FOUND` |
| `reorder(setlistId, orderedSongIds)` | Permutación de las referencias actuales | `position` secuencial atómica | Permutación inválida → `API-ERR-INVALID-ARGUMENT` |

Al cargar una canción desde un setlist permanente, la configuración **DEBE** leerse de `API-05` en el momento de la carga (`RF-10`).

### 5.5 API-04 — `ITemporarySetlistSession`

| Campo | Contenido |
| :--- | :--- |
| **ID** | `API-04` |
| **Nombre** | `ITemporarySetlistSession` |
| **Propósito** | Mantener un setlist temporal volátil que referencia dinámicamente canciones de la biblioteca. |
| **Proveedor** | `:core-domain`. El estado del setlist temporal reside únicamente en RAM de dominio. |
| **Consumidor** | `:feature-setlist` y `:feature-stage-mixer` vía casos de uso; `API-01` cuando la sesión activa es temporal. Esos módulos **no** son propietarios del estado. |
| **Concurrencia** | Hilo de control. Sin E/S de persistencia. |
| **Ciclo de vida** | Se crea al iniciar la sesión temporal. **DEBE** descartarse por completo al cerrar el proceso. |
| **Trazabilidad** | `DAT-06`, `RF-09`, `RF-10`, `RF-11`, `OD-08`, `AC-03` |
| **Verificación** | `TST-API-04-*` |

#### Operaciones

| Operación | Entradas | Salida | Errores |
| :--- | :--- | :--- | :--- |
| `start(songIds)` | Canciones existentes en biblioteca | Sesión activa | `API-ERR-SONG-NOT-FOUND` |
| `add(songId)` / `remove(songId)` / `reorder(orderedSongIds)` | Referencias válidas | Lista en memoria actualizada | `API-ERR-SONG-NOT-FOUND` / `API-ERR-INVALID-ARGUMENT` |
| `snapshot()` | — | Lista ordenada vigente | — |
| `discard()` | — | Sesión vacía | — |
| `convertToPermanent()` | — | **No existe en v1.0** | Cualquier invocación **DEBE** rechazarse con `API-ERR-UNSUPPORTED-IN-V1` |

Reglas:
1. Agregar, quitar o reordenar **NO DEBE** alterar `API-02` ni `API-03`.
2. Al cargar una canción, la configuración vigente **DEBE** leerse de `API-05` (`RF-10`).
3. Tras reinicio, `snapshot()` **DEBE** estar vacío.

### 5.6 API-05 — `ISongConfigurationRepository`

| Campo | Contenido |
| :--- | :--- |
| **ID** | `API-05` |
| **Nombre** | `ISongConfigurationRepository` |
| **Propósito** | Persistir y restaurar de forma atómica la configuración de mezcla, ruteo y entrada de cada canción. |
| **Proveedor** | Puerto en `:core-domain`; implementación en `:core-data`. |
| **Consumidor** | Editor de ruteo/mezcla; `API-01`/`API-06` al cargar canción; `API-07` al validar un snapshot persistible. |
| **Concurrencia** | Worker de control. **Cola serial FIFO por canción (`songId`)** en el plano de control + **control optimista de versión (`configVersion`, CAS)** dentro de la transacción atómica Room (`RF-28`, `QA-03`), impidiendo *lost updates* entre guardados concurrentes. |
| **Ciclo de vida** | Persistente. Se restaura al reabrir la app o al volver a seleccionar la canción. |
| **Trazabilidad** | `DAT-02`, `DAT-03`, `DAT-04`, `RF-20`…`RF-28`, `RNF-12`, `AC-02` |
| **Verificación** | `TST-API-05-*` |

#### Estructura `SongConfiguration`
| Campo | Persistente | Tabla / columna Room (`03` v1.6) | Notas |
| :--- | :---: | :--- | :--- |
| `songId`, `title`, `sampleRateHz`, `durationFrames` | Sí | `songs.{song_id, title, sample_rate, duration_frames}` | `DAT-02` |
| `configVersion` | Sí | `songs.config_version` | Entero monotónico (`≥ 1`), incrementado atómicamente en cada `save()` confirmado para CAS optimista (`QA-03`). |
| Stems: `stemId`, `name`, `relativeWavPath`, `isClickTrack`, `sourceGainDb`, `isSourceMuted` | Sí | `stems.*` | Máximo 6 (máx. 1 Click). Solo **no** se persiste. |
| `busRoutes[]`: `busType`, `physicalOutputIndex?`, `busMasterGainDb` | Sí | `bus_routes.*` | FOH puede ser `UNASSIGNED`. `UNIQUE` parcial de salida física cuando no es nula. |
| `mixSends[]`: `stemId`, `busType`, `sendGainDb`, `isMuted` | Sí | `mix_sends.*` (con `song_id` en PK y FKs compuestas) | `isMuted` de envío Monitor = `isMonitorMuted`. |
| `allowClickToExternalOutput` | Sí | `songs.allow_click_to_external_output` | Default `false`. |
| `isClickMuted` | Sí | `songs.is_click_muted` | Default `false`. Independiente de `isSourceMuted` y de `mixSends[].isMuted`. No reutiliza esos campos. |
| `selectedPhysicalInputIndex?`, `inputGainDb`, `inputMuted` | Sí | `songs.{selected_physical_input_index, input_gain_db, input_muted}` | Canal de Entrada Lógica (1 entrada mono exclusiva de Monitor, `DAT-04`, `RF-29`, `RF-30`). |
| `soloMask[busType]` | **No** | *Solo RAM* | Volátil de sesión. |

#### Operaciones

| Operación | Entradas | Salida | Errores |
| :--- | :--- | :--- | :--- |
| `load(songId)` | `SongId` | `SongConfiguration` completo (incluidos `configVersion`, `isClickMuted` y campos de entrada) | `API-ERR-SONG-NOT-FOUND` |
| `save(configuration, expectedVersion)` | `SongConfiguration` validado por `API-07` (incluido `isClickMuted`) + `expectedVersion: Long` | `Success(newConfigVersion)` **después** del *commit* Room (`config_version = expectedVersion + 1`) | Versión desactualizada (`currentVersion != expectedVersion`) → **`API-ERR-VERSION-CONFLICT`** (sin escritura parcial); colisión 1:1 → `API-ERR-ROUTING-COLLISION`; Click a FOH no autorizado → `API-ERR-CLICK-FOH-BLOCKED`; ganancia fuera de rango → `API-ERR-GAIN-RANGE` |
| `applyDefaults(songId)` | Canción nueva | `configVersion = 1`; Click solo a Monitor; `allowClickToExternalOutput = false`; `isClickMuted = false`; entrada en `NULL`/`0 dB`/`false` | — |

#### Política de serialización por canción y prevención de *lost updates* (`QA-03`)
La atomicidad de una transacción Room individual no evita *lost updates* cuando dos cambios independientes de una misma canción (p. ej., arrastre de fader y pulsación simultánea de Mute Click o Mute Monitor Send, o guardado de ruteo `UI-07`) construyen `SongConfiguration` desde estados confirmados distintos. Por tanto:
1. **Cola serial FIFO por canción (`songId`):** Todo caso de uso que muta configuración persistente de una canción (ganancias de fuente/envío/entrada, `isSourceMuted`, `SetMonitorSendMute`, `inputMuted`, `isClickMuted`, `commitClickFohEnable`/`Disable` y guardado de `UI-07`) **DEBE** encolarse en un único coordinador serial por `songId` en el hilo de control.
2. **Lectura del último estado confirmado en cabecera de cola:** Al entrar en ejecución, el caso de uso toma la última configuración confirmada y su `configVersion` vigente, aplica **únicamente su delta de campos modificados**, publica al motor (vía `API-07` o `API-06.setMute(CLICK)` según propiedad) e invoca `save(configuration, expectedVersion)`.
3. **Coalescencia de arrastre de faders:** Durante un arrastre continuo, las actualizaciones RT se publican de inmediato (coalesciendo pasos intermedios pendientes del mismo fader en la cola), y la persistencia al soltar (o por punto de control) construye siempre el guardado aplicando el valor final del fader **sobre el último estado confirmado y su `configVersion` vigente**, nunca sobre una instantánea capturada al inicio del arrastre.
4. **Resolución ante `API-ERR-VERSION-CONFLICT` (defensa en profundidad):** Si `save(configuration, expectedVersion)` detecta `currentVersion != expectedVersion`, aborta la transacción SQLite y devuelve `API-ERR-VERSION-CONFLICT`. El caso de uso **DEBE** recargar el último `SongConfiguration` confirmado con su `configVersion` nuevo, re-aplicar **exclusivamente su delta** (preservando cualquier cambio más reciente de otros campos), re-validar/re-publicar si procede y reintentar `save()` con la versión actualizada. Queda prohibido reescribir a ciegas un objeto obsoleto.

`save()` **NO DEBE** persistir Solo. Un cambio de configuración **DEBE** restaurarse exactamente tras reinicio (`RF-28`, `AC-02`). `isClickMuted` **DEBE** persistirse en el mismo guardado atómico de la canción y **DEBE** devolverse por `load()`. Al cargar la canción o reabrir la app, el dominio **DEBE** restaurar Mute Click aplicando `API-06.setMute` con destino Click según el valor cargado. Esa restauración **NO DEBE** leer `isSourceMuted` ni `mixSends[].isMuted` del envío Monitor. El runtime de Mute Click permanece en `API-06.setMute`; la persistencia y la restauración pasan solo por `API-05`. Esa restauración de Mute Click **NO DEBE** formar parte de `contentFingerprint`, porque Mute Click se aplica fuera del `RoutingSnapshot`.

Al cargar una canción, reiniciar o precargar la siguiente, el candidato **DEBE** construirse con la configuración persistida de la canción nueva. **NO DEBE** reutilizar el snapshot de la canción anterior. `allowClickToExternalOutput` y el snapshot **DEBEN** publicarse en el mismo slot, según la autorización efectiva vigente y la autorización persistida de la canción nueva:
1. Autorización efectiva `false` y canción nueva `false`: validar el candidato de la canción nueva, sin rutas Click a FOH, y publicar con `publish(snapshot, receipt)` conservando la autorización efectiva `false`.
2. Autorización efectiva `false` y canción nueva `true`: validar el candidato y ejecutar `API-07.commitClickFohEnable(candidate, receipt)`.
3. Autorización efectiva `true` y canción nueva `false`: retirar las rutas Click a FOH, proponer autorización `false`, validar y ejecutar `API-07.commitClickFohDisable(candidate, receipt)`.
4. Autorización efectiva `true` y canción nueva `true`: validar el candidato de la canción nueva y publicar con `publish(snapshot, receipt)` conservando la autorización efectiva `true`. Esa publicación **NO DEBE** ejecutar una nueva habilitación ni `commitClickFohEnable()`.

La carga **NO DEBE** llamar a `setClickExternalOutput(true)`. Un cambio de canción durante una desactivación pendiente **NO DEBE** publicar el candidato obsoleto de esa desactivación. Si la carga de audio falla después de publicar la autorización de la canción nueva, el dominio **DEBE** restaurar el snapshot y la autorización de la canción anterior con esta misma matriz y **NO DEBE** declarar cargada la canción nueva.

### 5.7 Validación de reglas de negocio
El dominio **DEBE** rechazar, antes de persistir o publicar al motor:
1. Dos buses con el mismo `physicalOutputIndex` no nulo (`RF-21`).
2. Envío de Click a un bus FOH mientras la autorización propuesta dentro del `RoutingSnapshot` evaluado es `false` (`RF-26`). `validate()` **NO DEBE** leer ni modificar la autorización efectiva del motor para decidir ese rechazo. La desactivación **NO DEBE** exceptuar esta regla: el candidato se valida solo después de retirar esos envíos.
3. Enrutamiento de la entrada física a un bus FOH (`RF-30`).
4. Ganancias fuera de `-∞`…`+6 dB` (`RF-24`).
5. Más de 6 archivos WAV en total, Click incluido, o tasas distintas dentro de la misma canción (`RF-01`, `RF-03`).
6. Topología UMC22 con más de 1 bus FOH asignado a salida física.
7. Topología UMC404HD con más de 3 buses FOH: el contrato **PUEDE** expresar hasta 3 FOH + Monitor, pero esa topología **no** se declara certificada mientras `OD-01` esté abierto.

Con Modo Escenario activo, `save()` de ruteo y las ediciones de biblioteca/setlists **DEBEN** rechazarse con `API-ERR-STAGE-LOCKED`. El `save()` de mezcla que incluye `isClickMuted` permanece permitido.

---

## 6. Contratos de persistencia local

### 6.1 Ámbitos de estado
Los contratos de persistencia **DEBEN** respetar los tres ámbitos de Arquitectura §7.1:
1. Configuración persistente: Room + `filesDir/stems/`.
2. Estado volátil: Solo, setlist temporal, posición, precarga, Modo Escenario.
3. Preferencias de hardware: DataStore privado, revalidadas contra la interfaz USB antes de `LOADING`/`READY`.

### 6.2 Realización de repositorios
`API-02`, `API-03`, `API-05` y `API-13` se implementan sobre el **modelo físico completo Room v1 (`journal_mode = WAL` + `synchronous = FULL (2)` + `foreign_keys = ON (1)` efectivos en todas las conexiones actuales y futuras del pool, `N-13`)** de Arquitectura v1.9 §7.2: `songs` (incluyendo explícitamente `is_click_muted`, `selected_physical_input_index`, `input_gain_db REAL NULL`, `input_muted` y `config_version`), `stems` (con `source_gain_db REAL NULL`, `UNIQUE(song_id, stem_id)` e índice parcial de 1 Click por canción), `bus_routes`, `mix_sends` (con `send_gain_db REAL NULL`, `song_id` en PK y claves foráneas compuestas hacia `stems(song_id, stem_id)` y `bus_routes(song_id, bus_type)`), `setlists`, `setlist_items`, `persistence_ops` (con estados `QUARANTINED` y terminal `QUARANTINE_RESOLVED`) y `quarantine_entries` (`OPEN`/`PURGING`/`PURGED`, `updated_at`, índice `(tx_id, status)`). Queda **prohibido** confiar en `PRAGMA synchronous = FULL` o `PRAGMA foreign_keys = ON` aplicados únicamente en `RoomDatabase.Callback.onOpen`, así como dejar `JournalMode.AUTOMATIC` o `NORMAL` en WAL; la configuración **DEBE** fijarse mediante `RoomDatabase.Builder.setJournalMode(WRITE_AHEAD_LOGGING)` + `SupportSQLiteOpenHelper.Factory` (`SQLiteDatabase.OpenParams.Builder` con `WAL`/`FULL` + `onConfigure` `setForeignKeyConstraintsEnabled(true)`) o mediante decorador `SQLiteDriver.open()` por conexión, con chequeo *fail-fast* de apertura (`verifyDatabaseDurabilityConfig()`). En las tres columnas de ganancia, `NULL` es la única codificación canónica de `-∞` (`0.0f` exacto, `N-03`). Todos los campos persistentes de `SongConfiguration` residen dentro de ese grafo Room único, sin almacenes paralelos y bajo política estricta de migraciones explícitas (sin `fallbackToDestructiveMigration()` en producción). La eliminación en cascada Room **no** borra por sí sola `filesDir/stems/<song_id>/`; ese borrado **DEBE** coordinarse con `API-13` respetando las barreras POSIX `fsyncDir` (§7.3).

### 6.3 API-13 — `IAudioPersistenceJournal`

| Campo | Contenido |
| :--- | :--- |
| **ID** | `API-13` |
| **Nombre** | `IAudioPersistenceJournal` |
| **Propósito** | Coordinar operaciones Room + sistema de archivos y recuperar consistencia al arranque. |
| **Proveedor** | `:core-data` / journal `persistence_ops`. |
| **Consumidor** | Implementaciones de `API-02`; servicio de recuperación al iniciar la app. |
| **Concurrencia** | Worker de control. Recuperación al arranque **antes** de exponer la biblioteca. |
| **Ciclo de vida** | El journal es persistente. Las entradas cerradas se archivan según retención; no se borran datos válidos por inferencia. |
| **Trazabilidad** | `RF-05`, `RF-12`, `RNF-12`, `ERR-05`, `ERR-06`, `ADR-05`, `CTRL-P02` |
| **Verificación** | `TST-API-13-*` y matriz de interrupción forzada de Arquitectura §7.3.4 |

#### Operaciones

| Operación | Entradas | Salida | Errores |
| :--- | :--- | :--- | :--- |
| `beginImport(songId)` | `SongId` nuevo | `txId` con estado `PENDING` **antes** de publicar la canción | `API-ERR-PERSISTENCE` |
| `writeImportTemp(txId, artifacts)` | WAV mono y metadatos de trabajo | `filesDir/tmp/<tx_id>/` + `.tx_id` + `fsync(file)` + `fsyncDir(tmp/<tx_id>)` + `fsyncDir(tmp)` (`N-10`) | Espacio insuficiente → `markRollbackRequired` |
| `publishImportFiles(txId, songId)` | Directorio temporal íntegro | *rename* atómico a `filesDir/stems/<song_id>/` + **`fsyncDir(filesDir/stems)`** + **`fsyncDir(filesDir/tmp)`** antes de `commitImport` (`N-10`) | Fallo → rollback |
| `commitImport(txId, songGraph)` | Grafo Room completo | Transacción SQLite (`PRAGMA synchronous = FULL`) + journal `COMMITTED`, seguido de `unlink(.tx_id)` + `fsyncDir(stems/<song_id>)` | Fallo → `ROLLBACK_REQUIRED` |
| `beginDelete(songId)` | `SongId` | `txId` `DELETE`/`PENDING` | `API-ERR-SONG-NOT-FOUND` |
| `moveSongToTrash(txId, songId)` | Directorio de stems presente | *rename* a `filesDir/trash/<tx_id>/` + **`fsyncDir(filesDir/trash)`** + **`fsyncDir(filesDir/stems)`** antes de `commitDelete` (`N-10`) | Si falla, la canción permanece en `stems/` |
| `commitDelete(txId, songId)` | Cascada Room + journal `COMMITTED` en la misma transacción SQLite (`PRAGMA synchronous = FULL`) | Biblioteca sin la canción | Fallo pre-commit → restaurar `trash` → `stems` + `fsyncDir(stems)` + `fsyncDir(trash)` |
| `purgeTrashAfterCommit(txId)` | Journal `COMMITTED` | `trash/<tx_id>/` eliminado + **`fsyncDir(filesDir/trash)`** (`N-10`) | Si falla, la recuperación completa el borrado |
| `markRollbackRequired(txId)` | Fallo en curso | Estado `ROLLBACK_REQUIRED` | — |
| `markRolledBack(txId)` | Rollback terminado (tras `fsyncDir` de directorios afectados) | Estado `ROLLED_BACK` | — |
| `quarantineArtifacts(txId?, songId?, originOp, sourcePath, reasonCode)` | Artefacto contradictorio/ambiguo | Mueve artefactos a `filesDir/quarantine/<quarantine_id>/artifacts/`, escribe `manifest.json` atómicamente (`fsync` + *rename*), ejecuta `fsyncDir(artifacts)` → `fsyncDir(<id>)` → `fsyncDir(quarantine)` → `fsyncDir(parent(sourcePath))`, e inserta `quarantine_entries(status = 'OPEN')` + `persistence_ops.state = 'QUARANTINED'` en una transacción SQLite (`PRAGMA synchronous = FULL`) (`N-10`) | Preserva siempre los datos sin borrado destructivo (`N-04`); una misma `tx_id` puede asociar una o más entradas |
| `recoverOnStartup()` | — | Ejecuta Fases A (journal, omitiendo terminal `QUARANTINE_RESOLVED`), B (reconciliación `filesDir/quarantine/*` ↔ `quarantine_entries`: *roll-forward* de `PURGING`, redescubrimiento de directorios sin fila, `OPEN` sin directorio marcado `artifactsMissing = true` sin auto-`PURGED`) y C (huérfanos verificando ausencia en `persistence_ops` **y** `quarantine_entries(status IN ('OPEN', 'PURGING'))` + `fsyncDir`), devolviendo `RecoveryReport { completed[], rolledBack[], quarantined[], inconsistencies[] }` | **Prohibido** promover estados `PENDING`/`ROLLBACK_REQUIRED` a `COMMITTED` (`N-02`); inconsistencia recuperable **no** se reporta como éxito de biblioteca completa |
| `listOpenQuarantines()` | — | Lista de `QuarantineEntry` con `status = 'OPEN'` (incluyendo `artifactsMissing: Boolean`) | Consumida por `ObserveStartupRecovery` / caso de uso de diagnóstico de `UI-10` |
| `exportQuarantineDiagnostics(quarantineId)` | `QuarantineId` existente | Exportación local (100% *offline*) de `manifest.json` y resumen de diagnóstico | `API-ERR-PERSISTENCE` |
| `purgeQuarantineEntry(quarantineId, userConfirmed)` | `QuarantineId` + `userConfirmed = true` | **Secuencia recuperable en 3 pasos (`N-11`):** (1) tx SQLite (`synchronous = FULL`) marca `status = 'PURGING'`; (2) borrado recursivo de `filesDir/quarantine/<quarantine_id>/` + **`fsyncDir(filesDir/quarantine)`**; (3) tx SQLite atómica marca `status = 'PURGED'`, `resolved_at = now` y, si `tx_id != null` y `COUNT(hermanas en OPEN/PURGING) == 0`, transiciona `persistence_ops.state` de `QUARANTINED` → **`QUARANTINE_RESOLVED`** | `userConfirmed == false` → `API-ERR-INVALID-ARGUMENT`; idempotente en `PURGED`, reanudable en `PURGING`; **prohibida** la purga automática por tiempo o reinicio (`N-04`, `N-11`) |

#### Secuencia de importación (`RF-05`, `N-10`)
1. Apertura SAF de solo lectura.
2. Validación defensiva `WavParser` (incluyendo lista blanca `dwChannelMask`, `N-12`).
3. Downmix mono único si aplica.
4. `beginImport` → `PENDING`.
5. Escritura en `tmp/<tx_id>/` (incluyendo `.tx_id`) + `fsync(file)` + `fsyncDir(tmp/<tx_id>)` + `fsyncDir(tmp)`.
6. *rename* `tmp/<tx_id>/` → `stems/<song_id>/` + **`fsyncDir(filesDir/stems)`** + **`fsyncDir(filesDir/tmp)`** antes del commit Room.
7. *Commit* Room (`PRAGMA synchronous = FULL`) + `COMMITTED`, seguido de `unlink(.tx_id)` + `fsyncDir(stems/<song_id>)`.
8. Ante fallo previo al commit: `ROLLBACK_REQUIRED`, limpieza de temporales y de `stems/<song_id>/` (si `.tx_id` coincide) + `fsyncDir(tmp)`/`fsyncDir(stems)`, luego `ROLLED_BACK`. La canción **no** queda visible.

#### Secuencia de eliminación (`RF-12`, `N-10`)
1. Journal `PENDING` / `DELETE`.
2. *rename* `stems/<song_id>/` → `trash/<tx_id>/` + **`fsyncDir(filesDir/trash)`** + **`fsyncDir(filesDir/stems)`** antes del commit Room.
3. Transacción Room (`PRAGMA synchronous = FULL`) de cascada + `COMMITTED`.
4. Borrado de `trash/<tx_id>/` + **`fsyncDir(filesDir/trash)`** solo después de `COMMITTED`.
5. Fallo antes del *commit*: restaurar `trash` → `stems` + **`fsyncDir(filesDir/stems)`** + **`fsyncDir(filesDir/trash)`** antes de `ROLLED_BACK`.
6. Fallo después del *commit*: la recuperación completa el borrado de `trash` + **`fsyncDir(filesDir/trash)`**.

#### Recuperación al arranque
`recoverOnStartup()` **DEBE** ejecutar Fases A, B y C conforme a Arquitectura v1.9 §7.3.3 y §7.3.5: recorrer las entradas no terminales de `persistence_ops` en orden cronológico (omitiendo `QUARANTINE_RESOLVED`) aplicando exactamente las matrices `IMPORT` y `DELETE` (con la invariante estricta de que **ninguna entrada `PENDING` o `ROLLBACK_REQUIRED` puede promoverse a `COMMITTED`**), reconciliar `filesDir/quarantine/*` contra `quarantine_entries` (completando hacia adelante entradas `PURGING` interrumpidas con transición a `QUARANTINE_RESOLVED` al cerrarse la última hermana del mismo `tx_id`, redescubriendo directorios sin fila, exponiendo todas las entradas `OPEN` entre reinicios y marcando `artifactsMissing = true` sin auto-`PURGED` si faltara el directorio de una fila `OPEN`), y ejecutar la pasada de huérfanos verificando ausencia tanto en `persistence_ops` como en `quarantine_entries(status IN ('OPEN', 'PURGING'))` con `fsyncDir` tras cada limpieza.

Regla fundamental: **queda prohibido** eliminar archivos o registros válidos basándose únicamente en inferencias sobre el estado de la otra persistencia. Ante ambigüedad o contradicción, los artefactos **DEBEN** preservarse en cuarentena durable (`filesDir/quarantine/<quarantine_id>/` + `manifest.json` + `fsyncDir` + fila `quarantine_entries(status = 'OPEN')` + `persistence_ops.state = 'QUARANTINED'`), sin purga automática y resoluble únicamente mediante acción explícita confirmada del usuario (`purgeQuarantineEntry` con protocolo recuperable `OPEN` → `PURGING` → `PURGED` y cierre `QUARANTINE_RESOLVED`).

Tras el journal, la pasada de huérfanos **DEBE** aplicar Arquitectura §7.3.3:
1. `tmp/` o `trash/` sin entrada activa se eliminan (con `fsyncDir` del directorio padre) solo si no hay operación abierta ni entrada `quarantine_entries(status IN ('OPEN', 'PURGING'))` asociada.
2. `stems/<song_id>/` sin Room permanece en cuarentena si hay journal dudoso; se elimina como huérfano solo cuando no hay operación abierta ni evidencia de canción válida.
3. Canción Room sin WAV → aislamiento `SONG_ERROR` (`ERR-06`); el registro Room **no** se borra en esa pasada.

#### Resultados distinguibles
| Resultado | Significado | Visible en biblioteca |
| :--- | :--- | :--- |
| Éxito persistente | Journal `COMMITTED` y artefactos coherentes | Sí, si la canción existe |
| Rollback | Estado original íntegro | Estado previo |
| Cuarentena / inconsistencia recuperable | Artefactos preservados; no se infiere borrado | Canción ausente o en `SONG_ERROR` según la matriz |
| Fallo de validación | Rechazo previo al journal o rollback completo | Biblioteca inalterada |

### 6.4 Preferencias de hardware
La persistencia de última interfaz, tasa y buffer **DEBE** residir en DataStore privado. `API-10` **DEBE** revalidar esas preferencias contra las capacidades enumeradas antes de habilitar `LOADING`/`READY`. Una preferencia persistida **no** autoriza por sí sola a abrir el stream.

### 6.5 Almacenamiento privado
Los WAV normalizados y la base de datos **DEBEN** residir en almacenamiento interno privado. `allowBackup` permanece `false`. Ningún contrato de persistencia **PUEDE** escribir stems o la BD en almacenamiento compartido (`RNF-16`).

---

## 7. Contratos del motor de audio

El contrato funcional del motor se divide en `API-06`, `API-07` y `API-08`. La aplicación efectiva en C++ ocurre a través de `API-14`. El motor **DEBE** revalidar las invariantes de ruteo y Click aunque el dominio ya las haya validado.

### 7.1 Puntos de medición de latencia
Los límites del SRS **DEBEN** medirse con instrumentación reproducible por unidad de certificación (`AC-11`). La mera existencia de una firma de API **no** demuestra cumplimiento.

| Requisito | Orden / inicio de medición | Confirmación / fin de medición | Límite |
| :--- | :--- | :--- | :--- |
| **RNF-02** Play → primer audio | Instante de `API-01.play()` con canción en `READY` | Evento `firstAudibleBlock` de `API-11` / primer bloque no silencioso en salida | ≤ 50 ms |
| **RNF-03** Stop | Instante de `API-01.stop()` | Evento `engineStopped` + primer bloque silenciado en todas las salidas activas | ≤ 20 ms |
| **RNF-04** Fader | Instante de `API-06.setSourceGain`, `API-06.setSendGain` o `API-08.setInputGain` aceptado | Aplicación efectiva en el snapshot RT, incluyendo suavizado | ≤ 20 ms |
| **RNF-05** | Mute | Mute Source: instante en que `API-06.setMute(SOURCE)` publica vía `API-07.publish()`. Mute Click: instante de `API-06.setMute(CLICK)` aceptado (`nativeSetClickMuted`). Mute Input: instante en que `API-08.setInputMuted` publica vía `API-07.publish()`. Mute Monitor Send: instante en que `SetMonitorSendMute` acepta `API-07.publish()` del snapshot de trabajo | Primer bloque RT que observa el nuevo slot del Triple-Buffer (o la bandera atómica disjunta en el caso de Mute Click) | ≤ 15 ms |
| **RNF-06** UI | Publicación de estado/medidores | Frame visible | ≤ 33 ms |
| **RNF-01** Round-trip | Bucle físico analógico `AC-11` | Medición de instrumento | ≤ 12 ms. **No** se verifica por firma de API. |

### 7.1.1 Frontera única de publicación, propiedad por campo y distinción de fuentes (`QA-02`, `QA-06`)
Para impedir escritores paralelos que pisen valores más recientes o dejen el `ValidationReceipt` desalineado con el estado vivo del motor RT, el estado de mezcla obedece exactamente estas reglas:

1. **Separación de tipos de fuente (`QA-06`):** Los **Canales Fuente de Stem** (1..6 WAV mono) participan en la cascada de 2 etapas (`sourceGainDb` + `sendGainDb`), `isSourceMuted` (global), `mixSends[].isMuted` (`isMonitorMuted`), `isClickMuted` (solo Click) y `Solo` por bus. El **Canal de Entrada Lógica** (1 entrada física mono, `RF-29`/`RF-30`) es una entidad diferenciada con alcance exclusivo al Bus de Monitoreo: solo expone `selectedPhysicalInputIndex`, `inputGainDb` e `inputMuted` (vía `API-08`), nunca se enruta a FOH y no participa en cascada de 2 etapas ni en `Solo` de buses FOH.
2. **Propietario y publicador único de `RoutingSnapshot` (`API-07`):** **`API-07`** es el **único** componente autorizado a invocar `API-14.nativePublishSnapshot` y publicar al **Triple-Buffer *lock-free* de 3 slots** (`QA-01`, `N-01`, con `static_assert(is_always_lock_free)`). Todas las operaciones de `API-06` y `API-08` que modifican campos contenidos en `RoutingSnapshot` **DEBEN** actuar como fachadas de dominio que se encolan en la cola serial por canción (`QA-03`), construyen un candidato sobre el último estado confirmado y delegan en `API-07` (`validate()` → `publish()`). Queda prohibido publicar un snapshot paralelo por fuera de `API-07`.
3. **Única excepción normativa fuera de `RoutingSnapshot` (`isClickMuted`):** El Mute de Click (`isClickMuted`) viaja por una variable atómica disjunta (`std::atomic<bool> clickMuted`, `release`/`acquire`, vía `API-14.nativeSetClickMuted`) propiedad exclusiva de `API-06.setMute(CLICK)`. No entra en `RoutingSnapshot`, `ValidationReceipt` ni `contentFingerprint`; al tocar memoria completamente disjunta de `slots[0..2]`, nunca puede sobrescribir ni ser sobrescrito por `API-07`. Su persistencia sigue serializada por canción en `API-05.save(configuration, expectedVersion)`.

| Campo de mezcla / ruteo | Tipo de fuente | Propietario único RT | Frontera de publicación RT | En `contentFingerprint` | Persistido (`API-05`) | Regla de delegación |
| :--- | :---: | :--- | :--- | :---: | :---: | :--- |
| `busRoutes[]` (`physicalOutputIndex`) | Bus | `API-07` | `RoutingSnapshot` (Triple-Buffer 3 slots) | Sí | Sí (`bus_routes`) | Directo en `API-07` |
| `stems[].sourceGainDb` | Stem | `API-07` | `RoutingSnapshot` (Triple-Buffer 3 slots) | Sí | Sí (`stems`) | `API-06.setSourceGain()` delega en `API-07` |
| `stems[].isSourceMuted` | Stem | `API-07` | `RoutingSnapshot` (Triple-Buffer 3 slots) | Sí | Sí (`stems`) | `API-06.setMute(SOURCE)` delega en `API-07` |
| `mixSends[].sendGainDb` | Stem | `API-07` | `RoutingSnapshot` (Triple-Buffer 3 slots) | Sí | Sí (`mix_sends`) | `API-06.setSendGain()` delega en `API-07` |
| `mixSends[].isMuted` (`isMonitorMuted`) | Stem | `API-07` | `RoutingSnapshot` (Triple-Buffer 3 slots) | Sí | Sí (`mix_sends`) | Solo `SetMonitorSendMute` → `API-07` |
| `soloMask[busType]` | Stem | `API-07` | `RoutingSnapshot` (Triple-Buffer 3 slots) | Sí | **No** (volátil) | `API-06.setSolo()` delega en `API-07` |
| `allowClickToExternalOutput` + rutas Click | Click | `API-07` | `RoutingSnapshot` (mismo slot Triple-Buffer) | Sí | Sí (`songs` + `mix_sends`) | Solo `commitClickFohEnable` / `commitClickFohDisable` |
| `selectedPhysicalInputIndex`, `inputGainDb`, `inputMuted` | Entrada Lógica | `API-07` | `RoutingSnapshot` (Triple-Buffer 3 slots) | Sí | Sí (`songs`) | `API-08.selectPhysicalInput` / `setInputGain` / `setInputMuted` delegan en `API-07` |
| **`isClickMuted`** | **Click** | **`API-06`** | **Excepción única:** `std::atomic<bool>` disjunto (`nativeSetClickMuted`) | **No** | **Sí** (`songs.is_click_muted`) | Exclusivo de `API-06.setMute(CLICK)` |

### 7.2 API-06 — `IAudioEngineController`

| Campo | Contenido |
| :--- | :--- |
| **ID** | `API-06` |
| **Nombre** | `IAudioEngineController` |
| **Propósito** | Control funcional del motor: inicializar, cargar/liberar stems, transportar, mezclar, proteger salidas y detenerse de forma segura. |
| **Proveedor** | `:core-audio-bridge` sobre `AudioEngine` nativo. |
| **Consumidor** | `API-01` y el orquestador de sesión. |
| **Concurrencia** | Comandos en el worker de control. El hilo RT solo consume snapshots y banderas atómicas. |
| **Ciclo de vida** | `initialize` → `openSession` → operación → `closeSession` → `shutdown`. Tras USB disconnect, la sesión queda invalidada hasta recuperación autorizada. |
| **Trazabilidad** | `RF-13`…`RF-15`, `RF-24`, `RF-25`, `RF-31`…`RF-34`, `RNF-02`…`RNF-05`, `ERR-07`, `ERR-08`, `ERR-11` |
| **Verificación** | `TST-API-06-*` |

#### Operaciones

| Operación | Entradas | Salida | Errores / reglas |
| :--- | :--- | :--- | :--- |
| `initialize()` | — | Motor listo, buffers preasignados | Fallo → `API-ERR-ENGINE-INIT` |
| `openSession(deviceHandle, streamConfig)` | Handle autorizado de `API-10`; tasa y buffer revalidados | Stream abierto en el `deviceId` USB | Sin fallback a altavoz interno; `API-ERR-USB-OPEN` |
| `loadSong(loadRequestId, songPlaybackSpec)` | Hasta 6 rutas WAV privadas, tasa, configuración | *Pre-roll* completo y `LOAD_OK` | Integridad → `LOAD_FAIL` / `ERR-06`; memoria → `ERR-07`; `loadRequestId` cancelado → resultado descartable |
| `unloadSong()` | — | Descriptores cerrados y *ring buffers* reiniciados | **DEBE** ejecutarse antes de cargar la siguiente canción |
| `play()` | Motor en `READY` | Bandera atómica de reproducción | `API-ERR-INVALID-TRANSITION` |
| `pause()` | `PLAYING` | Pausa conservando `currentFrame` | `API-ERR-INVALID-TRANSITION` |
| `stop()` | `PLAYING` o `PAUSED` | Fade-out 2–5 ms acotado a ≤ 20 ms, salidas en silencio, `currentFrame = 0`, evento `engineStopped` | — |
| `setSourceGain(stemId, gainDb)` | Rango válido (`-∞`…`+6 dB`) | Fachada delegada a `API-07` → snapshot publicado en Triple-Buffer | **NO** escribe el Triple-Buffer por cuenta propia: construye candidato sobre último estado confirmado y delega en `API-07` (`validate` + `publish`). Fuera de rango → `API-ERR-GAIN-RANGE` |
| `setSendGain(stemId, bus, gainDb)` | Rango válido (`-∞`…`+6 dB`) | Fachada delegada a `API-07` → snapshot publicado en Triple-Buffer | **NO** escribe el Triple-Buffer por cuenta propia: delega en `API-07` (`validate` + `publish`). Fuera de rango → `API-ERR-GAIN-RANGE` |
| `setMute(target, muted)` | Fuente (`SOURCE`) o Click (`CLICK`) | `SOURCE`: delega en `API-07` (`RoutingSnapshot`). `CLICK`: publica bandera atómica disjunta `nativeSetClickMuted` (`std::atomic<bool>`, `release`/`acquire`) | Destinos permitidos: `SOURCE` (fachada hacia `API-07`, incluido en `contentFingerprint`) y `CLICK` (única excepción atómica fuera de `RoutingSnapshot`, excluida de `contentFingerprint`). Un destino de envío Monitor **DEBE** rechazarse con `API-ERR-INVALID-ARGUMENT` y **NO DEBE** cambiar ningún bloque. Mute Monitor Send entra solo por `SetMonitorSendMute` → `API-07`. |
| `setSolo(bus, stemId, enabled)` | Bus concreto (solo Canales Fuente de Stem) | Fachada delegada a `API-07` → Solo volátil confinado al bus | **NO** se persiste. Delega en `API-07` para conservar coherencia del `RoutingSnapshot` vigente. |
| `setClickExternalOutput(allowed)` | Solo `false`, más el candidato ya validado y su `ValidationReceipt` que el caso de uso obtuvo | Resultado de `API-07.commitClickFohDisable(candidate, receipt)` | Fachada de dominio de la desactivación. **NO DEBE** publicar por sí sola ni escribir una bandera RT separada. Tras `validate()`, el caso de uso entrega a esta fachada el mismo candidato validado y su comprobante, y la fachada **DEBE** delegar en `API-07.commitClickFohDisable(candidate, receipt)`. **NO DEBE** invocar `publish()` ordinario para cambiar la autorización efectiva de `true` a `false`. `allowed = true` **DEBE** rechazarse con `API-ERR-CLICK-FOH-BLOCKED`. La autorización efectiva pasa a `true` solo mediante `API-07.commitClickFohEnable()`. La autorización efectiva pasa a `false` solo mediante `API-07.commitClickFohDisable()`. |
| `closeSession()` | — | Stream detenido siguiendo la secuencia única de `API-09`: (1) invalidar `activeGenerationId` (`release`) con callback vivo → (2) `stop()` → (3) `closeAndInvalidate()` hasta quiescencia → (4) destrucción posterior del callback | El callback **no** se destruye antes del retorno de `closeAndInvalidate()` |
| `shutdown()` | — | Motor destruido | — |
| `reinitializeAfterFatal(deviceHandle)` | USB aún autorizada | Nueva instancia de backend sobre el mismo dispositivo | Fallo → permanece en error seguro |

#### Carga y liberación
1. `loadSong` **DEBE** verificar existencia e integridad de cabeceras (`RF-07`).
2. El *pre-roll* de los *ring buffers* SPSC **DEBE** completarse antes de `LOAD_OK`.
3. Tras `SONG_END` con siguiente canción, `unloadSong()` **DEBE** preceder a la precarga automática de la siguiente. Esa precarga **NO DEBE** iniciar `PLAYING` (`RF-15`).
4. Un fallo de carga **DEBE** limpiar buffers parciales y no tumbar el proceso (`ERR-07`).

#### Protección de salidas
Cada salida física activa **DEBE** aplicar Auto-Trim (solo atenuación) y Peak Limiter con techo `-6 dBFS` Sample Peak y `0 dB` de *overshoot* (`RF-31`…`RF-33`). `API-06` **DEBE** exponer picos y GR vía `API-11` (`RF-34`). El punto normativo de verificación es `DigitalTapSink` pre-USB (`OD-12`).

### 7.3 API-07 — `IAudioRoutingController`

| Campo | Contenido |
| :--- | :--- |
| **ID** | `API-07` |
| **Nombre** | `IAudioRoutingController` |
| **Propósito** | Validar y aplicar la matriz de ruteo de 3 entidades con exclusividad física 1:1. |
| **Proveedor** | Validador en `:core-domain`; aplicación del snapshot en `:native-audio-engine` / `RoutingMatrix`. |
| **Consumidor** | Editor de ruteo; `API-01` al cargar canción; `API-05` antes de persistir. |
| **Concurrencia** | Validación en dominio (hilo de control). La evaluación pura del candidato y el cálculo de `contentFingerprint` en `validate()` **PUEDEN** ejecutarse en paralelo sin retener la compuerta de linealización ni tocar el slot RT. Un único punto de linealización atómico del plano de control de `API-07` (estrictamente fuera del callback RT) coordina: (a) la emisión del siguiente `validationId` y el avance de `latestAcceptedValidationId` al cierre de una validación aceptada, y (b) la sección crítica atómica de `publish()`, `commitClickFohEnable()` y `commitClickFohDisable()` (comprobación de identidad y vigencia del comprobante, preparación/escritura del `writerSlot` privado del **Triple-Buffer *lock-free* de 3 slots** —`static_assert(is_always_lock_free)`— y publicación atómica mediante `sharedReady.exchange(writerSlot \| NEW_BIT, memory_order_acq_rel)`). Ese `exchange(acq_rel)` constituye el commit de publicación, garantiza en C++17/20 mediante relaciones *reads-from* que nunca se reutiliza el `rtSlot` activo del callback RT incluso bajo publicaciones rápidas (`QA-01`, `N-01`, `N-09`), y es el punto definitivo de consumo del comprobante. Todo fallo previo al `exchange(acq_rel)` exitoso aborta la operación sin modificar el slot publicado ni la autorización efectiva y sin consumir el comprobante. No existe fase de fallo posterior al `exchange(acq_rel)` que pueda declarar fallida una publicación ya visible para el callback RT. Solo el último `validationId` aceptado de la sesión puede consumirse, una sola vez. Publicación del snapshot hacia el motor sin bloquear el RT. |
| **Ciclo de vida** | El snapshot vigente se reemplaza al cambiar canción o al editar ruteo. Tras recuperación USB/audio, Solo se reinicia. |
| **Trazabilidad** | `RF-20`…`RF-28`, `DAT-04`, `RNF-09`, `AC-04`, `AC-05` |
| **Verificación** | `TST-API-07-*` |

#### Operaciones

| Operación | Entradas | Salida | Errores |
| :--- | :--- | :--- | :--- |
| `validate(snapshot, deviceCaps)` | `RoutingSnapshot` candidato + capacidades USB | `ValidationReceipt` | La pureza significa que no modifica el snapshot vigente, la autorización efectiva ni el motor RT, y que no publica. La evaluación pura del candidato y el cálculo de `contentFingerprint` **PUEDEN** ejecutarse en paralelo. Si acepta, entra al punto de linealización del plano de control para emitir atómicamente el siguiente `validationId` y avanzar `latestAcceptedValidationId` sin tocar el slot RT; el candidato queda inmutable y el comprobante queda ligado a `validationId`, `sessionGeneration` y `contentFingerprint`. Un rechazo no emite comprobante y no consume identificador. Colisión 1:1 → `API-ERR-ROUTING-COLLISION`; salida inexistente → `API-ERR-OUTPUT-UNAVAILABLE`; Click FOH con autorización propuesta `false` en el candidato → `API-ERR-CLICK-FOH-BLOCKED`, también si ese candidato se presenta como desactivación; entrada hacia FOH → `API-ERR-INPUT-FOH-FORBIDDEN`. No hay excepción de validación para la desactivación. |
| `assignBus(bus, physicalOutputIndex)` | Índice libre o `UNASSIGNED` | Snapshot de trabajo actualizado | Salida ocupada → rechazo o exigencia de liberación explícita |
| `releaseBus(bus)` | Bus asignado | Índice `UNASSIGNED` en el snapshot de trabajo | — |
| `setSend(stemId, bus, gainDb, muted)` | Envío válido | Snapshot de trabajo actualizado; **no** publica al RT | — |
| `publish(snapshot, receipt)` | El mismo candidato validado y su `ValidationReceipt` | Publicación atómica en Triple-Buffer *lock-free* de 3 slots | Ejecuta su sección crítica dentro del punto de linealización del plano de control compartido con la emisión de `validate()`. Comprueba `sessionGeneration`, `contentFingerprint`, que `receipt.validationId` sea `latestAcceptedValidationId` y que no haya sido consumido. Escribe en el `writerSlot` privado (disjunto del `rtSlot` activo en RT, `QA-01`) y publica con `sharedReady.exchange(writerSlot \| NEW_BIT, memory_order_acq_rel)`, recuperando el nuevo `writerSlot`. Ese `exchange(acq_rel)` exitoso constituye el commit de publicación y el punto definitivo de consumo del comprobante; no existe fase de fallo posterior al `exchange`. Todo fallo previo al `exchange` aborta sin modificar el slot publicado ni la autorización efectiva y sin consumir el comprobante, distinguiendo errores de identidad/vigencia del comprobante (`API-ERR-VALIDATION-IDENTITY`) de errores de preparación/escritura del `writerSlot`. En una publicación ordinaria, el slot nuevo conserva la autorización efectiva vigente. Si esa autorización es `false` y el candidato propone `true` → `API-ERR-CLICK-FOH-BLOCKED`: no cambia el slot publicado ni la autorización efectiva. `publish()` **NO** realiza la transición de `true` a `false`; esa transición es `commitClickFohDisable(candidate, receipt)`. Candidato alterado, reconstruido, comprobante ajeno, cruzado, obsoleto, ya consumido, de otra `sessionGeneration` o de una `validationId` que no sea la última aceptada → `API-ERR-VALIDATION-IDENTITY`. **No** se publica y la autorización efectiva no cambia. `publish()` **NO** puede pasar la autorización efectiva de `false` a `true`. |
| `commitClickFohEnable(candidate, receipt)` | Candidato validado con autorización propuesta `true` y su comprobante | Un único slot del Triple-Buffer con ese snapshot y autorización efectiva `true` | Única vía para habilitar Click a FOH. Ejecuta su sección crítica dentro del punto de linealización del plano de control compartido con `validate()`. Escribe en `writerSlot` privado y publica con `sharedReady.exchange(writerSlot \| NEW_BIT, acq_rel)`, que constituye el commit de publicación y el punto definitivo de consumo del último `validationId` aceptado (una sola vez); no existe fase de fallo posterior al `exchange`. Todo fallo previo al `exchange` aborta sin consumir el comprobante, dejando el slot publicado inalterado, la autorización efectiva en `false` y FOH en silencio: error de identidad/vigencia del comprobante → `API-ERR-VALIDATION-IDENTITY`; error de preparación/escritura del `writerSlot` → rechazo de preparación previo al `exchange` |
| `commitClickFohDisable(candidate, receipt)` | Candidato validado sin rutas Click a FOH, con autorización propuesta `false`, y su comprobante | Un único slot del Triple-Buffer con ese snapshot y autorización efectiva `false` | Única vía para pasar la autorización efectiva de `true` a `false`. Ejecuta su sección crítica dentro del punto de linealización del plano de control compartido con `validate()`. Escribe en `writerSlot` privado y publica con `sharedReady.exchange(writerSlot \| NEW_BIT, acq_rel)`, que constituye el commit de publicación y el punto definitivo de consumo del último `validationId` aceptado (una sola vez); no existe fase de fallo posterior al `exchange`. Todo fallo previo al `exchange` aborta sin consumir el comprobante, dejando el slot publicado inalterado y la autorización efectiva anterior (si era `true`, el slot anterior permanece): error de identidad/vigencia del comprobante → `API-ERR-VALIDATION-IDENTITY`; error de preparación/escritura del `writerSlot` → rechazo de preparación previo al `exchange` |
| `resetSessionSolo()` | Cambio de canción, reinicio o recuperación | `soloMask` desactivado | — |

#### Invariantes obligatorias
1. `physicalOwner[output]` tiene como máximo un bus propietario.
2. Un bus FOH con `UNASSIGNED` **no** escribe muestras en ninguna salida.
3. Ganancia total = ganancia de fuente × ganancia de envío.
4. Solo opera solo sobre el bus seleccionado.
5. Click permanece Solo-Safe en Monitor y bloqueado a FOH mientras la autorización efectiva es `false`. Durante `validate()`, el bloqueo se decide con la autorización propuesta dentro del candidato.
6. La entrada física se suma exclusivamente al Monitor.
7. Con Modo Escenario activo, `assignBus`, `releaseBus` y la edición persistente de ruteo **DEBEN** rechazarse. Los envíos de Monitor y el Mute de Click **DEBEN** permanecer operables (`RF-19`).

#### Validación pura, identidad del candidato y commit de Click a FOH
La pureza de `validate(snapshot, deviceCaps)` **DEBE** entenderse como ausencia de efectos sobre el snapshot vigente, la autorización efectiva y el motor RT:
1. Evalúa únicamente el `RoutingSnapshot` candidato recibido y `deviceCaps`.
2. **NO DEBE** modificar el snapshot vigente.
3. **NO DEBE** modificar la autorización efectiva ni publicar ningún slot.
4. **NO DEBE** hacer visible el candidato al hilo RT ni alterar ningún bloque de audio.
5. **DEBE** evaluar la autorización propuesta dentro del candidato. Un candidato con `allowClickToExternalOutput = true` y un único envío de Click al bus FOH propietario de una salida asignada **PUEDE** obtener `ValidationReceipt` aunque la autorización efectiva siga en `false`.
6. Si acepta, **DEBE** devolver `ValidationReceipt` con `validationId`, `sessionGeneration` de la sesión vigente, `contentFingerprint`, autorización propuesta y capacidades usadas. El comprobante queda ligado a esos tres primeros campos.
7. `contentFingerprint` **DEBE** ser la huella determinista de la serialización canónica de todos los campos publicados del candidato: asignación 1:1 de buses a salidas físicas; ganancia de fuente de cada stem; `isSourceMuted` de cada stem; ganancia y Mute de cada envío; Solo volátil vigente; rutas de Click y estado de Click contenido en el snapshot; entrada física seleccionada, ganancia de entrada y `inputMuted`; y `allowClickToExternalOutput` propuesto. El orden de serialización **DEBE** ser estable y **DEBE** incluir cada uno de esos campos. Mute Click (`isClickMuted`) **NO** forma parte de esta huella: su runtime es `API-06.setMute` con destino Click y se aplica fuera del `RoutingSnapshot`. Tras emitir el comprobante, el candidato **DEBE** permanecer inmutable.

`validationId` **DEBE** emitirlo `validate()` cuando la validación es aceptada. El contador monotónico y el estado `latestAcceptedValidationId` pertenecen al plano de control de `API-07`. **NO DEBEN** formar parte del slot RT. Su avance **NO DEBE** publicar ni cambiar el snapshot vigente, la autorización efectiva ni los bloques de audio.

1. Solo una validación aceptada **DEBE** asignar el siguiente `validationId`. Un rechazo **NO DEBE** emitir comprobante y **NO DEBE** consumir identificador.
2. La evaluación pura del candidato y el cálculo de `contentFingerprint` en `validate()` **PUEDEN** ejecutarse en paralelo sin retener la compuerta de linealización y sin tocar el snapshot vigente, la autorización efectiva ni el slot RT.
3. Un único **punto de linealización atómico** (compuerta/serialización compartida estrictamente en el plano de control de `API-07`, nunca tocada por el callback RT) **DEBE** coordinar:
   - *(a) Emisión en `validate()` aceptada:* asignar atómicamente el siguiente `validationId` monotónico y avanzar `latestAcceptedValidationId` a ese valor.
   - *(b) Sección crítica atómica de `publish()`, `commitClickFohEnable()` y `commitClickFohDisable()`:* (1) comprobar identidad y vigencia del comprobante (`sessionGeneration`, recálculo y verificación de `contentFingerprint`, `receipt.validationId == latestAcceptedValidationId` y no consumido), (2) preparar/escribir en el `writerSlot` privado del **Triple-Buffer *lock-free* de 3 slots** (disjunto de `rtSlot`, `QA-01`, `N-01`) y (3) publicar mediante `sharedReady.exchange(writerSlot | NEW_BIT, memory_order_acq_rel)` recuperando el nuevo `writerSlot`. Ese `exchange(acq_rel)` exitoso constituye el commit de publicación y el punto definitivo de consumo del comprobante. Todo fallo previo al `exchange(acq_rel)` aborta sin publicar ni consumir el comprobante, y no existe una fase de fallo posterior al `exchange(acq_rel)` que pueda declarar fallida una publicación ya visible para el callback RT. Marcar el comprobante como consumido antes del `exchange(acq_rel)` **NO DEBE** considerarse consumo. Ante publicaciones rápidas consecutivas mientras el callback RT procesa un bloque, control solo alterna entre `writerSlot` y `sharedReady`, nunca sobrescribe `slots[rtSlot]` y realiza coalescencia limpia (*latest-wins*) sin *data race*.
4. Dentro de la misma `sessionGeneration`, cada validación aceptada **DEBE** recibir un `validationId` estrictamente mayor que el de cualquier validación aceptada anterior de esa sesión. Dos validaciones concurrentes aceptadas **DEBEN** recibir `validationId` distintos. El identificador **NO DEBE** reutilizarse.
5. La comprobación, la publicación y el consumo de `latestAcceptedValidationId` **NO PUEDEN** intercalarse con una ejecución concurrente de `validate()` que emita un `validationId` mayor. Entre una operación A que intenta publicar con `validationId = 10` y una operación B que concluye `validate()` emitiendo `11`, solo son válidas dos linealizaciones: o A entra primero al punto de linealización, publica su `writerSlot` mediante `sharedReady.exchange(writerSlot | NEW_BIT, memory_order_acq_rel)` exitoso y consume `10` antes de que B emita `11`; o B entra primero, emite `11` (avanzando `latestAcceptedValidationId` a `11`), y cuando A entra comprueba `10 != 11` y falla con `API-ERR-VALIDATION-IDENTITY` sin modificar el slot publicado ni la autorización efectiva y sin consumir el comprobante.
6. Dentro de la misma `sessionGeneration`, solo el último `validationId` aceptado **PUEDE** consumirse. Un comprobante cuyo `validationId` no sea ese último valor es obsoleto, aunque todavía no se haya publicado ninguna operación.
7. **Consumo, frontera de commit y semántica de fallo de `ValidationReceipt` (`N-05`):** el `sharedReady.exchange(writerSlot | NEW_BIT, memory_order_acq_rel)` exitoso dentro de la compuerta de linealización constituye el commit de publicación y el punto definitivo de consumo atómico del `ValidationReceipt`. Marcar el comprobante como consumido antes de ese `exchange(acq_rel)` **NO DEBE** bastar para consumirlo, y **NO EXISTE** una fase de fallo posterior al `exchange(acq_rel)` que pueda declarar fallida una publicación ya visible para el callback RT. Una vez ejecutado el `exchange(acq_rel)`, el comprobante queda agotado y **NO PUEDE** reutilizarse en ninguna invocación posterior de `publish()`, `commitClickFohEnable()` ni `commitClickFohDisable()`, incluso si no ha ocurrido ninguna validación más reciente; volver a presentarlo **DEBE** rechazarse con `API-ERR-VALIDATION-IDENTITY` sin modificar el slot publicado ni la autorización efectiva. Todo fallo previo al `exchange(acq_rel)` aborta la operación dejando el slot publicado y la autorización efectiva inalterados y **SIN** consumir el comprobante, distinguiendo explícitamente: (a) **errores de identidad/vigencia del comprobante** (`API-ERR-VALIDATION-IDENTITY`: candidato alterado, `sessionGeneration` distinta, comprobante obsoleto o ya consumido) y (b) **errores de preparación/escritura del `writerSlot` privado** (fallo al poblar o validar precondiciones del `writerSlot` antes del `exchange(acq_rel)`). Si mientras tanto una validación posterior ya avanzó `latestAcceptedValidationId`, ese comprobante queda obsoleto y **NO DEBE** reutilizarse.
8. La serialización de esta compuerta permanece estrictamente en el plano de control de `API-07`, con **cero locks y cero bloqueos en el callback RT**.
9. El caso de uso dueño de una operación cuyo comprobante quedó obsoleto o ya fue consumido **DEBE** reconstruir el candidato desde el último estado confirmado y volver a validar. **NO DEBE** reutilizar el comprobante obsoleto o consumido ni el candidato anterior.

`publish(snapshot, receipt)`, `commitClickFohEnable(candidate, receipt)` y `commitClickFohDisable(candidate, receipt)` **DEBEN** ejecutar sus comprobaciones, escritura del `writerSlot`, publicación mediante `sharedReady.exchange(writerSlot | NEW_BIT, memory_order_acq_rel)` y consumo dentro de ese punto de linealización atómico. El consumo **DEBE** ocurrir solo después de un `exchange(acq_rel)` exitoso. **DEBEN** rechazar con `API-ERR-VALIDATION-IDENTITY`, sin publicar y sin cambiar la autorización efectiva ni el slot RT, si el candidato fue alterado después de validar, si fue reconstruido en lugar de reutilizarse, si el comprobante pertenece a otro candidato, a otra `sessionGeneration`, está cruzado con otra validación, es obsoleto, ya fue consumido o tiene una `validationId` que no es la última aceptada. La alteración de cualquier campo incluido en la huella **DEBE** producir ese rechazo. El rechazo de un comprobante obsoleto o ya consumido **NO DEBE** persistir el candidato anterior.

`publish(snapshot, receipt)` **DEBE** además respetar estas reglas de autorización efectiva:
1. En una publicación ordinaria, el slot nuevo **DEBE** conservar la autorización efectiva vigente. `allowClickToExternalOutput` del candidato es la propuesta de ese snapshot y **NO DEBE** cambiar por sí solo la autorización efectiva.
2. Si la autorización efectiva vigente es `false` y el candidato propone `true`, `publish()` **DEBE** rechazar con `API-ERR-CLICK-FOH-BLOCKED`. **NO DEBE** cambiar el índice publicado ni la autorización efectiva. Click hacia FOH permanece en silencio.
3. Si la autorización efectiva vigente es `true`, una publicación ordinaria **DEBE** conservarla en `true` dentro del nuevo slot. Esa publicación no es una habilitación.
4. Solo `commitClickFohEnable()` **PUEDE** cambiar la autorización efectiva de `false` a `true`.
5. Solo `commitClickFohDisable()` **PUEDE** cambiar la autorización efectiva de `true` a `false`. El candidato validado ya no tiene envíos de Click a FOH, propone autorización `false` y se publica con autorización efectiva `false` en el mismo slot. Esa operación no es `publish()` ordinario y no habilita Click FOH.

Un guardado ordinario de ruteo **DEBE** ejecutarse en la cola serial por canción (`QA-03`) y publicar con `publish(snapshot, receipt)` antes de `API-05.save(configuration, expectedVersion)`. Esa publicación preserva la autorización efectiva vigente y no puede habilitar Click FOH. Si `publish()` rechaza un comprobante obsoleto o ya consumido, el caso de uso **DEBE** reconstruir el candidato desde el último estado confirmado, volver a validar y **NO DEBE** persistir el candidato anterior.

Queda prohibido llamar a `API-06.setClickExternalOutput(true)`. La habilitación protegida de Click a FOH **DEBE** seguir este orden, ejecutado por un único caso de uso de dominio en la cola serial por canción:
1. Mantener la autorización efectiva del slot publicado en `false` y la ganancia de Click a FOH en silencio.
2. Construir el candidato inmutable con autorización propuesta `true` y un solo destino FOH.
3. Validar el candidato y obtener `ValidationReceipt`.
4. Ejecutar `commitClickFohEnable(candidate, receipt)`. Si el comprobante quedó obsoleto o ya fue consumido, el caso de uso reconstruye el candidato desde el último estado confirmado, vuelve a validar y no reutiliza ese comprobante ni el candidato anterior.
5. Solo después de un commit aceptado, persistir con `API-05.save(configuration, expectedVersion)`.

`commitClickFohEnable()` **DEBE**, dentro del punto de linealización atómico del plano de control:
1. Comprobar el comprobante (`sessionGeneration`, último `validationId` aceptado y estado no consumido) y recalcular `contentFingerprint`.
2. Escribir en el `writerSlot` privado del Triple-Buffer de 3 slots el `RoutingSnapshot` validado y la autorización efectiva `true` dentro de ese mismo slot.
3. Publicar ambos con un único `sharedReady.exchange(writerSlot | NEW_BIT, memory_order_acq_rel)` (recuperando el nuevo `writerSlot`).
4. Consumir el comprobante solo si ese `exchange(acq_rel)` tiene éxito.
5. Dejar que el callback RT adquiera su `rtSlot` una vez al inicio del bloque mediante `exchange(acq_rel)` (cuando `NEW_BIT == 1`) y lea snapshot y autorización efectiva de ese mismo slot.

Un bloque **DEBE** observar solo uno de estos pares: el slot anterior, con autorización efectiva `false` y el snapshot anterior; o el slot confirmado, con autorización efectiva `true` y el candidato validado. **NO DEBE** existir un bloque con autorización efectiva `true` y el snapshot anterior. Si el snapshot anterior conserva una ruta Click → FOH, esa ruta permanece en silencio porque la autorización efectiva de ese mismo slot es `false`.

Todo fallo previo al `exchange(acq_rel)` exitoso —ya sea en `validate()`, por error de identidad/vigencia del comprobante (`API-ERR-VALIDATION-IDENTITY`) o por error de preparación/escritura del `writerSlot`— aborta la operación: el slot publicado no cambia, la autorización efectiva permanece `false`, Click hacia FOH permanece en silencio, no se persiste la habilitación y el comprobante no queda consumido. Una vez ejecutado el `exchange(acq_rel)` exitoso (commit de publicación), el comprobante queda definitivamente consumido y no existe fase de fallo posterior que revierta o declare fallida esa publicación visible para RT. Si una validación posterior ya avanzó `latestAcceptedValidationId`, ese comprobante queda obsoleto y no puede reutilizarse. Si el commit tiene éxito y `API-05.save(configuration, expectedVersion)` falla por error de persistencia no recuperable por CAS, la restauración **DEBE** devolver la autorización efectiva a `false` mediante `commitClickFohDisable()`: se valida de nuevo el snapshot confirmado anterior, sin rutas Click a FOH y con autorización propuesta `false`, se obtiene un `ValidationReceipt` nuevo y se ejecuta `commitClickFohDisable(candidate, receipt)`. La UI no presenta éxito. Mientras el guardado está pendiente, la habilitación permanece en proceso y no se declara confirmada hasta `Result.Success`.

La desactivación **DEBE** ejecutarla un único caso de uso de dominio en la cola serial por canción, en este orden:
1. Construir el candidato como copia del snapshot confirmado, retirar los envíos de Click a FOH y poner la autorización propuesta en `false`. Si esas rutas ya están ausentes, el candidato usa esa misma forma.
2. Invocar `validate(candidate, deviceCaps)`. `validate()` **NO DEBE** tener una excepción para la desactivación. Un candidato que todavía tenga envío de Click a un bus FOH con autorización propuesta `false` **DEBE** rechazarse con `API-ERR-CLICK-FOH-BLOCKED`.
3. Si la validación acepta, invocar la fachada `API-06.setClickExternalOutput(false)`. Esa fachada **NO DEBE** publicar. **DEBE** delegar en `commitClickFohDisable(candidate, receipt)` con el mismo candidato validado y su comprobante. Si el comprobante quedó obsoleto o ya fue consumido, el caso de uso reconstruye el candidato desde el último estado confirmado, vuelve a validar y no reutiliza ese comprobante ni el candidato anterior.
4. `commitClickFohDisable()` **DEBE** comprobar identidad, vigencia y estado no consumido junto con `contentFingerprint`, publicar ese snapshot y la autorización efectiva `false` en un único slot del Triple-Buffer, y consumir el comprobante solo si ese `exchange(acq_rel)` tiene éxito. `publish()` ordinario **NO DEBE** realizar esa transición. El callback RT **DEBE** observar solo el slot anterior o el slot de desactivación. Ningún bloque posterior a ese commit **PUEDE** enviar Click a FOH.
5. Solo después de ese commit, persistir con `API-05.save(configuration, expectedVersion)`.

`commitClickFohDisable()` **DEBE**, dentro del punto de linealización atómico del plano de control:
1. Comprobar el comprobante (`sessionGeneration`, último `validationId` aceptado y estado no consumido) y recalcular `contentFingerprint`.
2. Escribir en el `writerSlot` privado del Triple-Buffer de 3 slots el `RoutingSnapshot` validado y la autorización efectiva `false` dentro de ese mismo slot.
3. Publicar ambos con un único `sharedReady.exchange(writerSlot | NEW_BIT, memory_order_acq_rel)` (recuperando el nuevo `writerSlot`).
4. Consumir el comprobante solo si ese `exchange(acq_rel)` tiene éxito.
5. Dejar que el callback RT adquiera su `rtSlot` una vez al inicio del bloque mediante `exchange(acq_rel)` (cuando `NEW_BIT == 1`) y lea snapshot y autorización efectiva de ese mismo slot.

Hasta el `exchange(acq_rel)` exitoso (commit de publicación), el slot anterior permanece como estado confirmado. Todo fallo previo al `exchange(acq_rel)` —ya sea en `validate()`, por error de identidad/vigencia del comprobante (`API-ERR-VALIDATION-IDENTITY`) o por error de preparación/escritura del `writerSlot`— aborta la operación: el slot publicado y la autorización efectiva no cambian, no se persiste, permanece el último estado confirmado y el comprobante no queda consumido. Una vez ejecutado el `exchange(acq_rel)` exitoso, el comprobante queda definitivamente consumido y no existe fase de fallo posterior que declare fallida esa publicación visible para RT. Si una validación posterior ya avanzó `latestAcceptedValidationId`, ese comprobante queda obsoleto y no puede reutilizarse. Si el commit tiene éxito y `API-05.save(configuration, expectedVersion)` falla, el dominio **NO DEBE** restaurar el snapshot anterior con autorización efectiva `true`. El motor permanece desactivado y el dominio reintenta `API-05.save(configuration, expectedVersion)` (aplicando merge de delta si hubo `API-ERR-VERSION-CONFLICT`). Tras un `save()` confirmado, `load()` restaura autorización `false` y no habilita Click FOH. Si el proceso termina antes de ese `save()` confirmado, la recuperación usa la última configuración `COMMITTED` y no trata una desactivación no persistida como estado guardado. Volver a habilitar Click FOH **DEBE** seguir el flujo de `commitClickFohEnable()`. Un cambio de canción durante la desactivación **NO DEBE** publicar un candidato obsoleto. La carga de la canción nueva **DEBE** aplicar la matriz de autorización de `API-05`.

#### Transacción `SetMonitorSendMute`
El único estado lógico de Mute Monitor Send es `mixSends[].isMuted` del envío Monitor, equivalente a `isMonitorMuted`. `SetMonitorSendMute` es el único escritor de ese valor. `API-06.setMute` con destino envío Monitor **NO** es un escritor RT.

Orden obligatorio de cada transacción, **serializada dentro de la cola FIFO por canción (`songId`)** en el hilo de control (`QA-03`):
1. Al llegar a cabecera de la cola de la canción, capturar el último estado canónico confirmado y su `configVersion` vigente.
2. `API-07.setSend(stemId, MONITOR, gainDb, muted)` prepara el snapshot de trabajo con el nuevo booleano y conserva la ganancia vigente. No publica y no es visible al RT.
3. `API-07.validate()` evalúa ese snapshot de trabajo y, si lo acepta, emite `ValidationReceipt`. La validación sigue sin efectos sobre el snapshot vigente, la autorización efectiva y el motor RT.
4. `API-07.publish(snapshot, receipt)` publica ese mismo snapshot en el Triple-Buffer de 3 slots. Esa publicación es la única frontera RT de Mute Monitor Send y el inicio de medición de `RNF-05` para este Mute.
5. El callback adquiere el nuevo `rtSlot` una vez al inicio del bloque (`exchange(acq_rel)`) y aplica el Mute de envío contenido en ese mismo snapshot. El primer bloque que observa el nuevo slot aplica el nuevo booleano.
6. `API-05.save(configuration, expectedVersion)` persiste atómicamente el estado canónico publicado con verificación CAS de `configVersion`. Room y el snapshot del motor **DEBEN** quedar con el mismo booleano. Ante `API-ERR-VERSION-CONFLICT` (defensa en profundidad), recarga la versión vigente, aplica solo su delta de `isMonitorMuted`, re-valida/re-publica y reintenta el guardado sin pisar otros campos.

Durante la transición, cada bloque procesado usa el Mute del snapshot publicado en ese bloque. **NO DEBE** existir un bloque cuyo Mute de envío Monitor difiera del Mute del snapshot publicado en ese bloque.

Fallos parciales:
- Si `setSend()` o la validación fallan, no se publica y no se guarda. Todos los bloques siguen el estado confirmado.
- Si `publish()` falla, el slot publicado anterior permanece. Todos los bloques siguen el Mute anterior. Si el fallo es un comprobante obsoleto o ya consumido, el caso de uso reconstruye el candidato desde el último estado confirmado, vuelve a validar y no reutiliza ese comprobante ni el candidato anterior.
- Si `publish()` tiene éxito y `save(configuration, expectedVersion)` falla por error de persistencia distinto de conflicto recuperable, se restaura validando de nuevo el snapshot confirmado anterior, obteniendo un `ValidationReceipt` nuevo y publicando ese snapshot con el mismo mecanismo de frontera única. Room y el motor no divergen. El fallo se reporta y el guardado del estado restaurado se reintenta. El audio en vivo no se bloquea.
- `API-06.setMute` con destino envío Monitor se rechaza y no cambia ningún bloque.

Un nuevo `SetMonitorSendMute` (o cualquier otra mutación de la misma canción) mientras hay una transacción pendiente **DEBE** encolarse en la cola FIFO por canción y ejecutarse solo cuando la transacción en curso quede confirmada o restaurada. La transacción siguiente usa como línea base el estado confirmado resultante y su `configVersion` actualizado. **NO DEBE** haber dos escrituras concurrentes del mismo estado canónico ni *lost updates* entre campos distintos de la misma canción.

### 7.4 API-08 — `IAudioInputController`

| Campo | Contenido |
| :--- | :--- |
| **ID** | `API-08` |
| **Nombre** | `IAudioInputController` |
| **Propósito** | Gestionar el **Canal de Entrada Lógica** (entidad diferenciada de los Canales Fuente de Stem, `QA-06`): capturar 1 entrada física mono y enviarla exclusivamente al Bus de Monitoreo. |
| **Proveedor** | `:core-audio-bridge` + captura nativa *full-duplex*. |
| **Consumidor** | Sesión de audio y mezclador de Monitor. |
| **Concurrencia** | Selección, ganancia y Mute en la cola serial por canción del hilo de control, delegando la publicación RT en la frontera única de `API-07` (`QA-02`). Consumo de frames en callback RT, no bloqueante. |
| **Ciclo de vida** | Se habilita al abrir sesión con captura. Se silencia ante pérdida de `RECORD_AUDIO` o *drift* degradado. |
| **Trazabilidad** | `RF-29`, `RF-30`, `RF-36`, `ERR-04`, `RNF-01` |
| **Verificación** | `TST-API-08-*` |

#### Operaciones

| Operación | Entradas | Salida | Errores / reglas |
| :--- | :--- | :--- | :--- |
| `listPhysicalInputs()` | Capacidades de `API-10` | Índices de entrada disponibles | Sin dispositivo → lista vacía |
| `selectPhysicalInput(index)` | Un índice válido o `null` | Canal de Entrada Lógica asociado vía `API-07` (`validate` + `publish`) | Más de una entrada simultánea → `API-ERR-UNSUPPORTED-IN-V1`. **NO** publica por fuera de `API-07`. |
| `setInputGain(gainDb)` | `-∞`…`+6 dB` | Fachada delegada a `API-07` → snapshot publicado en Triple-Buffer | Solo afecta Monitor. **NO** escribe un snapshot paralelo fuera de `API-07`. Fuera de rango → `API-ERR-GAIN-RANGE`. |
| `setInputMuted(muted)` | Booleano | Fachada delegada a `API-07` → aplicación en el primer bloque que adquiere el nuevo slot (`≤ 15 ms`) | Solo afecta Monitor. **NO** escribe un snapshot paralelo fuera de `API-07`. |
| `degradeCapture(reason)` | Falta de permiso, interrupción o *drift* | Entrada inyecta `0.0f`; FOH continúa | `ERR-04` |
| `restoreCapture()` | Permiso y *hold* de *drift* cumplidos | Re-cebado de 1 burst y suma a Monitor | Sin permiso → permanece degradada |

Reglas de captura (Arquitectura §6):
1. Capacidad del *ring buffer* SPSC = `4 × burstSize`.
2. Cebado inicial de 1 burst antes de sumar al Monitor.
3. Consumo `1:1` no bloqueante en el callback de salida.
4. *Underrun*: completar con `0.0f`.
5. *Overrun*: drenar muestras antiguas hasta 1 burst.
6. Sin SRC automático.
7. Cada corrección de discontinuidad incrementa `xrunCount`.
8. Degradación en vivo: `driftCorrectionWindowMs = 1000`, `driftDegradeCount = 3`, `driftRecoverHoldMs = 2000`. Estos valores **no** son umbrales de certificación.
9. `RNF-01` se verifica solo con `AC-11`.

---

## 8. Contrato JNI y puente de audio

### 8.1 API-14 — `INativeAudioBridge`

| Campo | Contenido |
| :--- | :--- |
| **ID** | `API-14` |
| **Nombre** | `INativeAudioBridge` |
| **Propósito** | Frontera JNI entre el plano de control Kotlin y el motor C++. |
| **Proveedor** | `:core-audio-bridge` / `AudioEngineBridge`. |
| **Consumidor** | Implementaciones de `API-06`, `API-07`, `API-08` y `API-11`. La UI **no** es consumidora. |
| **Concurrencia** | Llamadas JNI desde el hilo de control. El RT **no** entra a la JVM. Lecturas de medidores: atómicas o *ring buffer* SPSC. |
| **Ciclo de vida** | `nativeCreate` → operación → `nativeDestroy`. La invalidación de `generationId` ocurre con el callback aún válido; `nativeCloseAndInvalidate` retorna solo tras quiescencia. Tras ese retorno no hay invocaciones posteriores. |
| **Trazabilidad** | `INT-04`, `RNF-06`, `ERR-01`, `ERR-08`, `ADR-01`, `ADR-06`, `THR-18` |
| **Verificación** | `TST-API-14-*`, estrés de desconexión, ASan/UBSan en builds de verificación |

### 8.2 Operaciones expuestas
Las firmas siguientes son contractuales. Los nombres exactos de símbolos JNI **PUEDEN** variar si conservan semántica, tipos y restricciones.

| Operación JNI | Entrada | Salida | Notas |
| :--- | :--- | :--- | :--- |
| `nativeCreate()` | — | `engineHandle` | Crea el motor y preasigna buffers. |
| `nativeDestroy(engineHandle)` | Handle vigente | Liberación | Tras destroy, el handle es inválido. |
| `nativeOpenStream(engineHandle, deviceId, sampleRate, bufferFrames, channelCount, generationId)` | Dispositivo autorizado | Código de resultado | `setDeviceId` explícito. |
| `nativeCloseAndInvalidate(engineHandle, generationId)` | Generación ya invalidada atómicamente antes de `stop()` | Stream detenido y cerrado tras quiescencia | Ejecuta la secuencia única de `API-09`: (1) `activeGenerationId++` (`release`) con callback vivo → (2) `stop()` → (3) `closeAndInvalidate()` hasta quiescencia → (4) destrucción del callback solo tras el retorno. Después del retorno no hay invocaciones. |
| `nativeLoadSong(engineHandle, loadRequestId, wavPaths[], sampleRate)` | 1..6 rutas privadas; el máximo incluye el Click | Aceptación asíncrona | El resultado llega por callback de control, no por bloqueo RT. Más de 6 rutas se rechaza antes de cargar. |
| `nativeCancelLoad(engineHandle, loadRequestId)` | Carga vigente | Cancelación | Callbacks posteriores de ese id se descartan. |
| `nativeSetTransport(engineHandle, command)` | `PLAY` / `PAUSE` / `STOP` | Publicación atómica | — |
| `nativePublishSnapshot(engineHandle, routingSnapshot, effectiveClickAuthorization)` | Snapshot POD y autorización efectiva del mismo slot (invocado exclusivamente por `API-07`) | Publicación atómica vía Triple-Buffer *lock-free* de 3 slots (`static_assert(is_always_lock_free)`) | Escribe en `slots[writerSlot]` privado y ejecuta `sharedReady.exchange(writerSlot \| NEW_BIT, memory_order_acq_rel)`, recuperando el nuevo `writerSlot`. Nunca toca `slots[rtSlot]` aunque ocurran publicaciones rápidas consecutivas (`QA-01`, `N-01`, `N-09`). El callback RT adquiere el nuevo `rtSlot` una vez al inicio del bloque mediante `exchange(acq_rel)` cuando `NEW_BIT == 1` y lee snapshot y autorización efectiva de ese mismo slot. |
| `nativeSetClickMuted(engineHandle, muted)` | Booleano (`isClickMuted`, invocado exclusivamente por `API-06.setMute(CLICK)`) | Publicación en `std::atomic<bool> clickMuted` (`release`) | Única excepción atómica fuera del Triple-Buffer (`QA-02`). Leída una vez por bloque RT con `acquire`. Disjunta de `slots[0..2]` y de `contentFingerprint`. |
| `nativeReadMeters(engineHandle)` | — | Picos y GR por salida | Lectura no bloqueante. |
| `nativePollTelemetry(engineHandle, maxEvents)` | Límite de eventos | Eventos de tamaño fijo | Único consumidor JNI del SPSC RT: el drenador de `TelemetryLogger`. La UI **no** llama a esta operación. |
| `nativeGetEngineState(engineHandle)` | — | Estado, `currentFrame`, `generationId` | — |

### 8.3 Tipos intercambiados
Los tipos que cruzan JNI **DEBEN** ser valores planos o *handles* opacos:
- Enteros de ancho fijo, `float32` de ganancia lineal ya convertida o dB documentado, booleanos, UUID en forma canónica.
- `RoutingSnapshot` de tamaño acotado: propietarios físicos, ganancias, Mute, Solo, Click, entrada y autorización efectiva de Click a FOH del mismo slot.
- Eventos de telemetría de 64 bytes (Arquitectura §9.3).
- **Prohibido** cruzar JNI con objetos Room, `InputStream`, *bitmaps* o referencias al callback RT.

### 8.4 Gestión de errores
1. Un error nativo **DEBE** traducirse a `ApiError` en el plano Kotlin.
2. El RT **no** lanza excepciones hacia JNI.
3. Un `generationId` obsoleto **DEBE** producir silencio y cierre, sin tocar el dispositivo invalidado.
4. Un fallo fatal con USB conectada **DEBE** notificar `FATAL_AUDIO_ERR` a `API-01`.

### 8.5 Propiedad de memoria
1. El motor nativo posee los *ring buffers*, snapshots y el backend.
2. Kotlin posee los *handles* y **DEBE** destruirlos en `nativeDestroy`.
3. Ningún puntero nativo **PUEDE** conservarse tras `nativeCloseAndInvalidate` de esa generación.
4. Las rutas WAV entregadas a `nativeLoadSong` **DEBEN** permanecer válidas hasta `LOAD_OK`/`LOAD_FAIL` o cancelación.

### 8.6 Comunicación con el hilo RT
```mermaid
sequenceDiagram
    participant Ctrl as ControlWorker
    participant Drain as TelemetryLoggerDrain
    participant JNI as API14_Bridge
    participant RT as AudioCallback
    participant Tel as TelemetryRing
    participant Q as API11_SecondaryQueues
    Ctrl->>JNI: nativePublishSnapshot (solo API-07)
    JNI->>RT: sharedReady.exchange(writerSlot|NEW, acq_rel)
    RT->>RT: acquire + exchange(rtSlot, acq_rel) una vez por bloque
    RT->>RT: mezcla desde slots[rtSlot] + clickMuted.load(acquire)
    RT->>Tel: evento 64 bytes
    Drain->>JNI: nativePollTelemetry
    JNI->>Drain: eventos SPSC
    Drain->>Q: copia FIFO a UI / harness / logs
```

El callback RT **DEBE** limitarse a: comprobar `generationId`, leer stems y captura, mezclar, proteger, escribir al backend y publicar telemetría *lock-free*.

---

## 9. Contratos USB y Android OS

### 9.1 API-09 — `IAudioDeviceBackend`

| Campo | Contenido |
| :--- | :--- |
| **ID** | `API-09` |
| **Nombre** | `IAudioDeviceBackend` |
| **Propósito** | Abstraer el dispositivo de audio USB para que el DSP sea agnóstico al transporte. |
| **Proveedor** | `:native-audio-engine`. UMC22: `OboeBackend`. UMC404HD: Candidato A o B tras `OD-01`. |
| **Consumidor** | `AudioEngine` exclusivamente. |
| **Concurrencia** | `open`/`start`/`stop`/`closeAndInvalidate` se invocan desde el hilo de control nativo. El callback de audio se ejecuta en el hilo RT del backend. La UI **no** invoca este contrato. |
| **Ciclo de vida** | enumerate → open → start → **invalidar `activeGenerationId` (`release`) con el callback vivo** → `stop()` → `closeAndInvalidate(oldGenerationId)` hasta quiescencia → destrucción del callback. Tras el retorno de `closeAndInvalidate()`, el backend **no** invoca el callback. |
| **Trazabilidad** | `RF-35`, `ERR-01`…`ERR-03`, `ERR-09`, `ERR-10`, `INT-02`, `ADR-03` |
| **Verificación** | `TST-API-09-*`; 4 salidas solo tras acta `OD-01` |

#### Operaciones
| Operación | Contrato obligatorio |
| :--- | :--- |
| `enumerateCapabilities()` | Expone entradas, salidas, tasas 44.1/48 kHz y buffers disponibles. |
| `open(AudioStreamConfig, AudioCallback*)` | Vincula el stream al `deviceId` / descriptor USB autorizado y registra el callback vigente. |
| `start()` | Arranca el flujo y habilita invocaciones del callback de la generación abierta. **NO DEBE** invocarse mientras control publica la frontera de corrida en `producerStopped`, ni antes de que control lea esa frontera con `acquire`. |
| `stop()` | Detiene el flujo (invocado **después** de incrementar `activeGenerationId` con `release`). El backend **DEBE** garantizar que no habrá **nuevas** invocaciones de esa generación. Las invocaciones ya iniciadas (que observan la generación obsoleta y devuelven silencio inmediato) **DEBEN** terminar antes de que `stop()` retorne al hilo de control. |
| `closeAndInvalidate(generationId)` | Espera en el hilo de control la quiescencia completa: cero invocaciones activas. Luego cierra el stream, descarta buffers pendientes e invalida el handle. Tras su retorno, el backend **PROHÍBE** cualquier invocación posterior del callback de esa generación. |

#### Secuencia normativa única de cierre e invalidación (`QA-04`)
El orden siguiente es **único y obligatorio** tanto para desconexión USB (`ERR-01`/`ERR-03`, Arquitectura §9.2) como para cierre controlado de sesión (`API-06.closeSession()`). Ninguna invocación **PUEDE** alcanzar un objeto destruido:

1. **Invalidación atómica inmediata con callback vivo:** El hilo de control incrementa atómicamente `activeGenerationId` (`memory_order_release`) **antes** de invocar `stop()`, manteniendo vivo el objeto `AudioCallback` (propiedad de `AudioEngine`). Toda invocación RT en vuelo que observe `callbackGenerationId != activeGenerationId.load(acquire)` al inicio devuelve silencio `0.0f` de inmediato, no toca *ring buffers* ni el dispositivo USB y solicita cierre (`API-ERR-STALE-CALLBACK`).
2. **Detención del stream (`stop()`):** El hilo de control invoca `stop()`. El backend garantiza que no habrá **nuevas** invocaciones de esa generación y que toda invocación ya iniciada (silenciada por el paso 1) termina antes de que `stop()` retorne. Tras el retorno de `stop()`, no existe ninguna invocación activa.
3. **Quiescencia completa y cierre (`closeAndInvalidate(oldGenerationId)`):** El hilo de control invoca `closeAndInvalidate()`, confirmando cero invocaciones activas, cerrando el stream, descartando *ring buffers* e invalidando el handle USB. Tras su retorno, el backend **prohíbe** cualquier invocación posterior de esa generación.
4. **Destrucción del callback:** Solo después del retorno de `closeAndInvalidate()`, `AudioEngine` **PUEDE** destruir o reasignar el objeto `AudioCallback`.

#### Propiedad y validez del callback
1. `AudioEngine` **DEBE** poseer el objeto `AudioCallback`. El backend solo lo invoca; **no** lo destruye.
2. El callback **DEBE** permanecer válido desde un `open()` exitoso hasta que `closeAndInvalidate()` retorne. La destrucción solo **PUEDE** ocurrir después de ese retorno.
3. `AudioEngine` **NO DEBE** destruir ni reasignar el callback mientras exista una invocación activa o mientras `closeAndInvalidate()` no haya retornado.
4. La espera de finalización **DEBE** ocurrir en el hilo de control. El callback RT **NUNCA DEBE** esperar ni destruirse a sí mismo.
5. Una generación obsoleta detectada **antes** del retorno de `stop()` (con el callback vivo) produce silencio inmediato y `API-ERR-STALE-CALLBACK`. Tras el retorno de `stop()` no hay invocación activa; tras el retorno de `closeAndInvalidate()` queda prohibida toda invocación posterior.

#### Bloque entregado al callback
| Campo | Contrato |
| :--- | :--- |
| Formato | PCM `float32` intercalado o planar, según el backend, siempre documentado en `AudioStreamConfig`. |
| `numFrames` | Igual a `bufferFrames` de la configuración abierta, salvo el último bloque de cierre. |
| Salida | `outputChannelCount` canales: `2` en UMC22; `4` en UMC404HD solo si `OD-01` habilita esa topología. |
| Entrada | Un canal mono `float32` cuando la captura está abierta. Si la captura está degradada, el bloque de entrada **DEBE** ser silencio `0.0f`. |
| Parámetros | `sampleRateHz` (`44100` o `48000`), `bufferFrames`, `generationId`. |
| Memoria | Buffers de entrada y salida preasignados. El callback **no** asigna memoria. |

Reglas:
1. El backend **DEBE** permanecer vinculado al dispositivo USB autorizado.
2. Ante pérdida del dispositivo, el backend **DEBE** detener el flujo y reportar error al motor.
3. `channelCount = 4` **PUEDE** solicitarse solo cuando la topología lo requiera; el éxito de esa apertura **no** certifica UMC404HD mientras `OD-01` esté abierto.
4. Scarlett / UMC1820 **PUEDEN** reutilizar este puerto sin garantía de certificación v1.0.

### 9.2 API-10 — `IUsbHardwareCoordinator`

| Campo | Contenido |
| :--- | :--- |
| **ID** | `API-10` |
| **Nombre** | `IUsbHardwareCoordinator` |
| **Propósito** | Enumerar, autorizar, abrir, vigilar y recuperar la interfaz USB. |
| **Proveedor** | `UsbHardwareCoordinator` en `:core-audio-bridge`. |
| **Consumidor** | `API-12`, `API-01`, `API-06`, `:feature-hardware-setup` vía casos de uso. |
| **Concurrencia** | Eventos Android en hilos del sistema; el coordinador serializa el estado USB en el worker de control. Entrega `deviceId` y `generationId` a `API-06`; **no** invoca el motor C++ ni `API-09`. El RT solo observa `generationId`. |
| **Ciclo de vida** | Observa conexión durante la sesión. Al desconectar, invalida y notifica. Al reconectar, reenumera y espera confirmación manual. |
| **Trazabilidad** | `RF-35`, `RF-37`, `ERR-01`…`ERR-03`, `ERR-10`, `INT-02`, `INT-03`, `AC-06`, `AC-09` |
| **Verificación** | `TST-API-10-*` |

#### Operaciones

| Operación | Entradas | Salida | Errores |
| :--- | :--- | :--- | :--- |
| `checkUsbHostCapability()` | — | `supported` / `unsupported` | Sin OTG → sesión no habilitable |
| `observeDevices()` | — | Flujo de `UsbDeviceEvent` | — |
| `requestAuthorization(device)` | Dispositivo USB Audio | Autorización `UsbManager` | Denegada → `API-ERR-USB-UNAUTHORIZED` |
| `enumerate(device)` | Dispositivo autorizado | `DeviceCapabilities` | Fallo → `API-ERR-USB-ENUM` |
| `openAuthorizedDevice(device)` | Autorización vigente | `deviceHandle` + `generationId` | Sin permiso **no** se abre |
| `applyPreferredConfig(sampleRate, bufferFrames)` | Preferencias revalidadas | Configuración efectiva + `isCertifiedUnit` | Buffer no certificado permitido solo con advertencia (`RF-35`) |
| `onDisconnect()` | Evento SO | Entrega invalidación a `API-06`; el motor aplica la secuencia única de `API-09`: (1) incrementar `activeGenerationId` (`release`) con callback vivo → (2) `stop()` → (3) `closeAndInvalidate()` hasta quiescencia → (4) destrucción del callback. `SAFE_STOPPED_USB_ERROR` ≤ 50 ms desde notificación | `API-10` **no** cierra ni destruye el callback nativo |
| `onReconnect(device)` | Nueva enumeración | Estado `awaitingUserConfirm` | Auto-reproducción prohibida |
| `confirmRestore()` | Confirmación del usuario | Capacidades revalidadas hacia `API-01.confirmUsbRestore()` | Incompatibilidad → `IDLE` |

Detección redundante obligatoria: `ACTION_USB_DEVICE_DETACHED` + `AudioDeviceCallback.onAudioDevicesRemoved()` + `onErrorBeforeClose` de Oboe. La transición a estado seguro **DEBE** ocurrir en ≤ 50 ms desde la notificación del SO (`ERR-01`, `ERR-03`).

Al reconectar **DEBEN** conservarse niveles, ruteo lógico y Mute persistentes; **DEBEN** reiniciarse Solo y posición `00:00`; **DEBEN** revalidarse tasa, buffer y número de salidas/entradas (`ERR-02`).

### 9.3 API-12 — `IAudioSessionLifecycle`

| Campo | Contenido |
| :--- | :--- |
| **ID** | `API-12` |
| **Nombre** | `IAudioSessionLifecycle` |
| **Propósito** | Integrar la sesión de audio con el ciclo de vida Android. |
| **Proveedor** | `AudioSessionForegroundService`. |
| **Consumidor** | `:app` y la sesión en vivo. |
| **Concurrencia** | Hilo principal para arranque en primer plano; el servicio mantiene la sesión. |
| **Ciclo de vida** | `startFromForeground` → sesión activa → `stopSession`. El servicio **DEBE** iniciarse mientras la Activity es visible. |
| **Trazabilidad** | `RF-19`, `RF-36`, `RF-37`, `ERR-04`, `ERR-09`, `INT-03`, `OD-09`, `RNF-13` |
| **Verificación** | `TST-API-12-*` |

#### Operaciones

| Operación | Contrato obligatorio |
| :--- | :--- |
| `evaluatePreShowReadiness()` | Verifica por separado: USB Host/OTG (`uses-feature`), autorización USB, permisos FGS declarados en manifiesto (`FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `FOREGROUND_SERVICE_MICROPHONE` bajo `minSdk 30`/`targetSdk 35`/`compileSdk 35`), `RECORD_AUDIO`, `POST_NOTIFICATIONS` (API 33+) y guía de batería MIUI/HyperOS (`RF-37`). |
| `startFromForeground(captureEnabled)` | **Paso 1 obligatorio (antes de `requestAudioFocus`):** `ContextCompat.startForegroundService()` mientras la `Activity` está visible/interactiva (*top/resumed*), seguido de `startForeground(id, notif, mask)`. Con captura y `RECORD_AUDIO`: `MEDIA_PLAYBACK \| MICROPHONE`. |
| `degradeToPlaybackOnly()` | Si falta `RECORD_AUDIO` o Android impide `microphone`: solo `FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK`, Canal de Entrada Lógica silenciado, aviso visible, FOH continúa. |
| `requestAudioFocus()` | **Paso 2 obligatorio (solo tras FGS activo o en primer plano, cumpliendo Android 15 / API 35):** solicita `AUDIOFOCUS_GAIN` con `USAGE_MEDIA`/`CONTENT_TYPE_MUSIC`, `setAcceptsDelayedFocusGain(false)` y `setWillPauseWhenDucked(true)`. Ante `AUDIOFOCUS_REQUEST_GRANTED` habilita `PLAY`; ante `AUDIOFOCUS_REQUEST_FAILED` bloquea `PLAY` con `API-ERR-AUDIO-FOCUS`, log `audioFocusLost(REQUEST_FAILED)` y aviso visible sin desvío al altavoz interno. |
| `onAudioFocusLost(lossType)` | Ante `AUDIOFOCUS_LOSS`, `AUDIOFOCUS_LOSS_TRANSIENT` o `AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK` (sin *ducking* silencioso en FOH): detención segura inmediata (`ERR-09`), sin desvío al altavoz interno, registro en log del `lossType` y requisito de `PLAY` manual (prohibida auto-reanudación). |
| `setStageKeepScreenOn(enabled)` | *Wakelock* (`WAKE_LOCK`) / `FLAG_KEEP_SCREEN_ON` opcional en Modo Escenario. |
| `stopSession()` | Cierra servicio, abandona foco de audio y cierra sesión de audio. |

`POST_NOTIFICATIONS` denegado **NO DEBE** impedir iniciar la sesión. La UI **DEBE** informar la restricción y ofrecer acceso opcional a Ajustes.

### 9.4 Recuperación USB y error fatal
```mermaid
stateDiagram-v2
    [*] --> SessionReady
    SessionReady --> SafeUsb: USB_DISCONNECT
    SafeUsb --> AwaitingConfirm: USB_RECONNECT
    AwaitingConfirm --> Loading: USER_CONFIRM_RESTORE y compatible
    AwaitingConfirm --> Idle: incompatible
    SessionReady --> SafeAudio: FATAL_AUDIO_ERR
    SafeAudio --> Loading: USER_CONFIRM_AUDIO_RECOVERY
    SafeAudio --> SafeUsb: USB_DISCONNECT
```

`USER_CONFIRM_AUDIO_RECOVERY` **DEBE** destruir y recrear `IAudioDeviceBackend` sobre el mismo dispositivo autorizado, reiniciar Solo y recargar por `LOADING` → `READY`, sin exigir desconexión física (`ERR-11`, `VER-ERR-11`).

---

## 10. Telemetría y notificaciones de eventos

### 10.1 API-11 — `IAudioTelemetryProvider`

| Campo | Contenido |
| :--- | :--- |
| **ID** | `API-11` |
| **Nombre** | `IAudioTelemetryProvider` |
| **Propósito** | Exponer métricas, eventos y diagnósticos locales del motor. |
| **Proveedor** | `TelemetryLogger` en `:core-audio-bridge`. |
| **Consumidor** | UI de medidores (≥ 30 FPS); harness de certificación; exportación manual de logs. |
| **Concurrencia** | El callback RT es el único productor del *ring buffer* SPSC, el único que incrementa `eventSeq` y el único que incrementa `runXrunCount` y `xrunCountTotal`. Mientras el stream pueda invocar el callback, solo el RT publica `appliedRunEpoch`, `seqOpen` y `seqClose`. En `producerStopped`, control **PUEDE** publicar esa frontera con el orden de §10.1 y **NO DEBE** permitir `API-09.start()` hasta leerla con `acquire`. Control reinicia los contadores de corrida, publica `resetGeneration` y `requestedRunEpoch`, y **PUEDE** esperar; el RT **NUNCA DEBE** esperar. El único consumidor del SPSC es el drenador de `TelemetryLogger`. UI, harness y logs leen colas secundarias o snapshots atómicos; **no** consumen el SPSC RT. |
| **Ciclo de vida** | Se inicia con la sesión. Cada corrida de certificación **DEBE** tener `runId`. Al exportar, el usuario obtiene el archivo local. |
| **Trazabilidad** | `RF-34`, `ERR-08`, `RNF-06`, `RNF-08`, `RNF-15`, `AC-07`, `AC-08`, `AC-09`, `AC-11` |
| **Verificación** | `TST-API-11-*` |

#### Operaciones

| Operación | Entradas | Salida | Errores / reglas |
| :--- | :--- | :--- | :--- |
| `readMeters()` | — | `MeterSnapshot { outputs[], peakDbfs, gainReductionDb, tMono }` | Lee snapshots atómicos. **No** consume el SPSC de eventos. Si no hay snapshot nuevo, **DEBE** devolver el último publicado. |
| `pollEvents(queue, maxEvents)` | Cola secundaria `ui` \| `certification` \| `log`; `maxEvents ≥ 1` | Hasta `maxEvents` eventos en orden FIFO | Un consumidor concreto **DEBE** usar `pollEvents` o `observeEvents` sobre su cola, no ambos. |
| `observeEvents(queue)` | Cola secundaria del consumidor | Flujo local FIFO de esa cola | El drenador **no** espera al suscriptor. |
| `getCounters()` | — | `xrunCountTotal` de sesión; `drainedThroughSeq`; y, si hay corrida, `runXrunCount`, `telemetryOverflowCount`, `droppedTelemetryEvents`, `tapOverflow`, `droppedTapSamples` | Los contadores de *xrun* son los publicados por el productor RT. |
| `getActiveRun()` | — | `runId?`, `runEpoch`, `requestedRunEpoch`, `appliedRunEpoch`, `resetGeneration`, `seqOpen`, `seqClose?`, `drainedThroughSeq`, unidad de certificación, `isCertifiedUnit`, contadores de corrida | Sin corrida activa → `runId` ausente, `requestedRunEpoch = 0` y `appliedRunEpoch = 0`. Cada `runEpoch` es único en la sesión. |
| `startCertificationCapture(runId)` | `runId` único y no usado en la sesión | Reinicia contadores con el protocolo de la tabla de propiedad, publica un `runEpoch` nuevo y retorna solo tras la frontera visible con `acquire` | `runId` vacío, repetido o captura ya activa → `API-ERR-INVALID-ARGUMENT` |
| `stopCertificationCapture(runId)` | `runId` vigente | Publica `requestedRunEpoch = 0` y retorna el dictamen solo tras frontera de cierre y telemetría de la ventana incorporada | `runId` distinto del vigente → `API-ERR-STALE-RUN`; overflow de la ventana → corrida inválida |
| `exportLogs()` | — | Archivo local exportable | Fallo de E/S → `API-ERR-PERSISTENCE`. Sin envío remoto. |

#### Arquitectura de consumidores
1. Productor único del SPSC RT: callback de audio.
2. Consumidor único del SPSC RT: drenador de `TelemetryLogger`.
3. El productor RT **DEBE** estampar cada evento, en el momento de escritura, con `eventSeq` monotónico de sesión y con el `appliedRunEpoch` vigente. El drenador **DEBE** copiar ese evento, con esos campos ya fijados, a tres colas secundarias independientes: UI, harness de certificación y escritor de logs.
4. UI, harness y logs **NO DEBEN** leer el SPSC RT.
5. `pollEvents` y `observeEvents` son modos alternativos de lectura de una cola secundaria. **No** son consumidores rivales del ring RT. Un mismo consumidor **NO DEBE** usar ambos modos a la vez sobre la misma cola.
6. La entrega de cada cola secundaria es FIFO por secuencia. Un hueco de secuencia en una cola **DEBE** interpretarse como descarte de esa cola.

#### Contrapresión y relación `runId`
1. El callback RT **NUNCA DEBE** esperar a que un consumidor lea medidores o eventos.
2. Si el drenador no alcanza a vaciar el SPSC, el productor RT **DEBE** continuar. Antes de intentar escribir el SPSC, el RT **DEBE** incrementar `xrunCountTotal` y, si el *xrun* pertenece a la ventana, `runXrunCount`. Si el SPSC está lleno, incrementa `telemetryOverflowCount` de la corrida solo cuando el evento pertenece a esa ventana, descarta el evento del ring y **no** bloquea. Ese overflow impide `PASS`. Un overflow anterior al inicio no invalida la corrida nueva.
3. Si una cola secundaria se llena, se descarta el evento más antiguo de **esa** cola y se incrementa `droppedTelemetryEvents`. El RT no se bloquea. El contador de corrida y el dictamen `PASS` se afectan solo si el evento descartado pertenece a la ventana de esa corrida.
4. Contadores de **sesión**, acumulados y **no** reiniciados por corrida: `xrunCountTotal`.
5. Contadores de **corrida**, reiniciados en `startCertificationCapture(runId)`: `runXrunCount`, `tapOverflow`, `droppedTapSamples`, `telemetryOverflowCount`, `droppedTelemetryEvents`.
6. La pertenencia a una corrida se decide en el instante de producción, nunca en el instante de lectura o drenaje.
7. Cada evento del SPSC lleva `eventSeq` y `runEpoch` fijados al escribirse. El `runEpoch` estampado **DEBE** ser el `appliedRunEpoch` vigente. `runEpoch = 0` significa ausencia de corrida activa. Cada corrida usa un `runEpoch` distinto, no reutilizable en la sesión, asociado a un solo `runId`. El registro permanece de tamaño fijo de 64 bytes (Arquitectura §9.3).
8. `eventSeq` lo incrementa solo el productor RT y **DEBE** permanecer monotónico durante toda la sesión. Iniciar o cerrar una corrida **NO DEBE** reiniciarlo.
9. Para cada evento, el productor RT **DEBE** ejecutar este orden: cargar `requestedRunEpoch` con `acquire`; si cambió respecto de `appliedRunEpoch`, publicar primero `seqOpen` o `seqClose` con `release`, igual al último `eventSeq` ya producido, y después publicar `appliedRunEpoch` con `release`; asignar el siguiente `eventSeq`; estampar el evento; escribirlo en el SPSC.
10. Un evento concurrente con la transición queda en un solo lado: época anterior y `eventSeq ≤ seqOpen` o `seqClose`, o época nueva y `eventSeq` estrictamente mayor. Ningún evento **PUEDE** llevar una combinación de época y secuencia que cruce la frontera.
11. Mientras el stream pueda invocar el callback, el único escritor de `seqOpen`, `seqClose` y `appliedRunEpoch` es el productor RT. Control **NO DEBE** fijar esa frontera si el productor puede avanzar `eventSeq`.
12. Control **PUEDE** fijar la frontera solo mientras `producerStopped` sigue vigente: `API-09.stop()` ya retornó, no hay invocación activa y el backend no puede iniciar una nueva hasta un `start()` posterior. La ausencia momentánea de callback **no** es `producerStopped`.
13. En esa ruta, control **DEBE** publicar primero `seqOpen` o `seqClose` con `release`, igual al último `eventSeq` producido, y después `appliedRunEpoch` con `release`.
14. Control lee esos valores con `acquire`, en el mismo orden: primero `appliedRunEpoch`, después `seqOpen` o `seqClose`.
15. `API-09.start()` **NO DEBE** invocarse hasta que esa publicación haya terminado y control haya leído la frontera con `acquire`.
16. `startCertificationCapture(runId)` **DEBE** aplicar el protocolo de reinicio de contadores, publicar un `requestedRunEpoch` nuevo con `release` y retornar solo tras la lectura `acquire` de la frontera del productor, o tras completar la publicación de control en `producerStopped` y leerla con `acquire`. El primer evento de la corrida cumple `eventSeq > seqOpen` y `runEpoch` nuevo.
17. Mientras la corrida está abierta, un evento le pertenece solo si su `runEpoch` coincide con el de esa corrida **y** `eventSeq > seqOpen`. Tras el cierre, la pertenencia exige además `eventSeq ≤ seqClose`.
18. Los eventos pendientes en el SPSC antes del inicio conservan su `runEpoch` y `eventSeq` de producción. Pueden alimentar `xrunCountTotal`, UI y logs. **NO DEBEN** incrementar `runXrunCount` ni alterar el dictamen `PASS`/`FAIL` de la corrida nueva.
19. `runXrunCount` y `xrunCountTotal` los mantiene el productor RT en el instante del *xrun*. El drenador **no** es la fuente del dictamen.
20. `stopCertificationCapture(runId)` **DEBE** publicar `requestedRunEpoch = 0` con `release` y emitir el dictamen solo cuando la frontera de cierre está publicada (`seqClose` y `appliedRunEpoch = 0`, leídos con `acquire`) y el drenador publicó `drainedThroughSeq` con `release` tal que `drainedThroughSeq >= seqClose`, o los eventos no drenados de esa ventana quedaron contabilizados por overflow y ya están en los contadores RT. Control lee `drainedThroughSeq` con `acquire`. Tras esa condición, control lee `runXrunCount` con `acquire`. La espera ocurre en control o en el drenador, nunca en el RT. Si el cierre ocurre en `producerStopped`, control publica la frontera con el orden de la regla 13 antes de dictaminar.
21. Un evento producido antes del cierre, aunque se drene después, ya está en `runXrunCount` y **DEBE** afectar el dictamen. Un evento con `eventSeq > seqClose` no entra. Un evento posterior al cierre tiene `runEpoch = 0`.
22. Una corrida con `tapOverflow == true`, `droppedTapSamples > 0` u overflow de la cola de certificación o del SPSC ocurrido durante su ventana **NO DEBE** emitir `PASS` de `RNF-09`, `AC-07` ni `AC-08`. Overflow o descarte de eventos anteriores a `seqOpen` **no** contamina esa corrida.
23. Overflow al publicar un evento `xrun`: el *xrun* ya está en `runXrunCount` y `xrunCountTotal`; `telemetryOverflowCount` incrementa e impide `PASS`. Overflow de un evento que no es *xrun*: incrementa `telemetryOverflowCount` e impide `PASS`, pero **NO DEBE** incrementar `runXrunCount`.
24. `xrunCountTotal` de sesión **DEBE** seguir acumulando aunque una cola secundaria descarte eventos; un evento de UI perdido **no** borra el conteo de sesión.
25. El callback RT **NO DEBE** bloquearse, adquirir mutex ni llamar a la JVM para aplicar la frontera de corrida ni para publicar contadores.
26. Cada corrida recibe un `runEpoch` distinto, monotónico y no reutilizable durante la sesión. `runEpoch = 0` queda reservado a ausencia de corrida. Cada época se asocia de forma inequívoca a un solo `runId`. Eventos pendientes de una época anterior **NO DEBEN** atribuirse a una corrida posterior.

#### Propiedad y reinicio de contadores

| Contador | Incrementa | Reinicia | Lee |
| :--- | :--- | :--- | :--- |
| `xrunCountTotal` | Solo el productor RT | Nadie, durante la sesión | Control |
| `runXrunCount` | Solo el productor RT, tras observar la época aplicada | Solo control | Control |
| `telemetryOverflowCount` | Solo el productor RT, tras observar la época aplicada | Solo control | Control |
| `tapOverflow` | Solo el productor RT, tras observar la época aplicada | Solo control | Control |
| `droppedTapSamples` | Solo el productor RT, tras observar la época aplicada | Solo control | Control |
| `droppedTelemetryEvents` | Solo el drenador de la cola correspondiente, para eventos de la época vigente | Solo control | Control |

Protocolo de reinicio de `startCertificationCapture(runId)`:
1. La corrida anterior **DEBE** estar cerrada.
2. Control pone a cero los contadores de corrida con `release`.
3. Control publica `resetGeneration` con `release`.
4. Solo después publica `requestedRunEpoch` con `release`.
5. El productor o el drenador incrementan un contador de corrida solo después de observar, con `acquire`, la época aplicada de esa corrida. También observan `resetGeneration` con `acquire` antes de ese incremento.
6. Un incremento concurrente con el inicio no se pierde: pertenece a la corrida anterior ya cerrada, o ocurre después del reinicio visible.
7. Contadores y eventos con `eventSeq ≤ seqOpen` no entran en la corrida nueva.

### 10.2 Eventos obligatorios

Todo evento **DEBE** incluir, además de los campos específicos: `eventSeq`, `runEpoch` igual al `appliedRunEpoch` del instante de producción y, si esa época corresponde a una corrida, el `runId` asociado de forma inequívoca a esa época. Un `runEpoch` de corrida no se reutiliza en la sesión.

| Evento | Campos mínimos | Uso |
| :--- | :--- | :--- |
| `transportStateChanged` | `state`, `songId?`, `positionFrames`, `tMono` | UI y logs |
| `firstAudibleBlock` | `tMono`, `loadRequestId` | Medición `RNF-02` |
| `engineStopped` | `tMono`, `currentFrame = 0` | Medición `RNF-03` y confirmación visual `00:00` |
| `usbDisconnected` | `tOsEvent`, `generationId` | `AC-09` |
| `engineSafeStopped` | `tEngineSafeStopped`, `state` | `Δ ≤ 50 ms` respecto de `tOsEvent` |
| `usbReconnected` | capacidades, `awaitingUserConfirm` | `ERR-02` |
| `xrun` | `cause`, `recovered`, `xrunCountTotal`, `runXrunCount?`, `delta?` | `ERR-08`; incluye recuperados |
| `sustainedDrift` | `delta`, `cause` | Arquitectura §6 |
| `peakAndGr` | pico y GR por salida activa | `RF-34`, `RNF-06` |
| `fatalAudioError` | diagnóstico | `ERR-11` |
| `captureDegraded` / `captureRestored` | `reason` | `ERR-04` |
| `audioFocusLost` | tipo de pérdida | `ERR-09` |

### 10.3 Identificación de corrida y marcas temporales
1. Toda marca **DEBE** usar reloj monotónico.
2. `AC-09` **DEBE** poder reconstruir tres instantes separados: desconexión física (cuando el harness la registre), notificación del SO y entrada del motor en estado seguro.
3. `startCertificationCapture(runId)` del harness de `DigitalTapSink` **DEBE** aplicar el protocolo de reinicio, publicar un `runEpoch` nuevo y no reutilizable, y retornar solo después de leer con `acquire` la frontera publicada por el productor o por control en `producerStopped`. Si control escribió la frontera, `API-09.start()` **NO DEBE** invocarse hasta que esa publicación haya terminado y control haya leído la frontera con `acquire`. Si el RT no puede escribir una muestra durante la ventana de la corrida, **no** bloquea: marca overflow de esa corrida. Una corrida con overflow o muestras descartadas de su propia ventana **no** puede emitir `PASS` de `RNF-09` ni `AC-07`. El nombre contractual único de esta operación es `startCertificationCapture(runId)`.
4. `stopCertificationCapture(runId)` **DEBE** publicar `requestedRunEpoch = 0`, esperar la frontera de cierre y la incorporación de la telemetría de la ventana (`drainedThroughSeq >= seqClose`, u overflow ya reflejado en los contadores RT), y dictaminar solo con `runXrunCount` y contadores de la ventana `seqOpen < eventSeq ≤ seqClose`. Eventos pendientes producidos antes de `seqOpen` **NO DEBEN** incorporarse al dictamen, aunque se drenen después del inicio. Un *xrun* producido antes del cierre y drenado después **DEBE** afectar el dictamen. Un *xrun* forzado durante la transición de inicio o de cierre **DEBE** contabilizarse una sola vez y en un solo lado de la frontera.
5. El log **DEBE** registrar la unidad de certificación activa: modelo, build, interfaz, tasa, buffer e `isCertifiedUnit`.
6. Durante `RNF-07`, CPU máxima, RAM máxima y temperatura **DEBEN** poder registrarse como métricas observacionales (`RNF-08`).

### 10.4 Contadores
`xrunCountTotal` **DEBE** incrementarse en el productor RT ante todo *underrun*, *overrun*, discontinuidad o *drift* recuperado, aunque el SPSC no pueda aceptar el evento. Una discontinuidad recuperada sigue siendo *xrun* para `AC-08`. `runXrunCount` **DEBE** incrementarse en el mismo productor, y solo para los *xruns* cuyo evento pertenece al `runId` vigente según el `appliedRunEpoch` estampado y la ventana `seqOpen < eventSeq ≤ seqClose`. El drenador **no** recalcula ese contador para el dictamen. El reinicio de contadores de corrida sigue la tabla de propiedad y el protocolo de §10.1; un incremento concurrente con el inicio no se pierde ni contamina la corrida nueva. Un *xrun* producido en la frontera de inicio o de cierre se atribuye una sola vez, al lado que fijó el productor RT o control en `producerStopped`. Un *xrun* producido antes del inicio, aunque se drene durante la corrida, incrementa `xrunCountTotal` y **no** incrementa `runXrunCount`. Un *xrun* producido antes del cierre permanece en `runXrunCount` aunque se drene después. Overflow de un evento que no es *xrun* incrementa `telemetryOverflowCount` y no incrementa `runXrunCount`. `stopCertificationCapture` **DEBE** leer `runXrunCount` con `acquire` solo después de la frontera de cierre y de `drainedThroughSeq >= seqClose`, o del overflow ya contabilizado. `AC-08` **DEBE** dictaminar exclusivamente con ese `runXrunCount`; `xrunCountTotal` permanece como acumulado de sesión y no se reinicia. `eventSeq` permanece monotónico a través de ambas transiciones.

### 10.5 Exportación
Los logs **DEBEN** ser exportables y legibles para verificación. La exportación es una acción local del usuario. Ningún contrato **PUEDE** enviar telemetría a un servicio remoto.

---

## 11. Manejo de errores y recuperación

### 11.1 Política general
Ante un evento que comprometa audio, permisos o ruteo, el sistema **DEBE** entrar en un estado seguro, silencioso y predecible. La recuperación **DEBE** exigir confirmación explícita cuando el SRS lo requiera. La auto-reproducción está prohibida al salir de cualquier estado de error.

### 11.2 Catálogo de errores de contrato

| Código | Severidad | Condición | Respuesta obligatoria | SRS |
| :--- | :---: | :--- | :--- | :--- |
| `API-ERR-INVALID-TRANSITION` | Media | Comando no permitido en el estado actual | Rechazo; estado inalterado | `RF-13`, `RF-18` |
| `API-ERR-SETLIST-BOUND` | Baja | `NEXT` en última o `PREV` en primera | Permanecer en la canción actual | `RF-17` |
| `API-ERR-STAGE-LOCKED` | Media | Edición bloqueada por Modo Escenario | Rechazo; transporte principal sigue disponible | `RF-19` |
| `API-ERR-SONG-NOT-FOUND` | Media | Identificador inexistente | Rechazo | `DAT-01` |
| `API-ERR-SETLIST-NOT-FOUND` | Media | Setlist inexistente | Rechazo | `DAT-05` |
| `API-ERR-INVALID-ARGUMENT` | Baja | Parámetro fuera de contrato | Rechazo | — |
| `API-ERR-GAIN-RANGE` | Media | Ganancia fuera de `-∞`…`+6 dB` | Rechazo | `RF-24` |
| `API-ERR-WAV-REJECTED` | Media | Cabecera, códec, bits, tasa o archivo dañado | Rollback; biblioteca intacta | `ERR-05` |
| `API-ERR-IMPORT-ROLLED-BACK` | Media | Fallo de copia, espacio o conversión | Estado original; sin canción parcial | `RF-05` |
| `API-ERR-DELETE-NEEDS-CONFIRMATION` | Media | Eliminación con referencias en setlists sin acuse | No eliminar | `RF-12` |
| `API-ERR-RECOVERABLE-INCONSISTENCY` | Alta | Matriz de recuperación exige cuarentena | Aislar; no borrar por inferencia | `RNF-12` |
| `API-ERR-PERSISTENCE` | Alta | Fallo de Room/FS | No reportar éxito | `RNF-12` |
| `API-ERR-VERSION-CONFLICT` | Media | `API-05.save(configuration, expectedVersion)` encuentra `currentVersion != expectedVersion` en `songs.config_version` (`QA-03`) | Rechazo atómico sin escritura parcial; el caso de uso recarga el último `SongConfiguration` confirmado, re-aplica solo su delta, re-valida/re-publica si procede y reintenta con el nuevo `expectedVersion` | `RF-28`, `RNF-12` |
| `API-ERR-SONG-INTEGRITY` | Alta | WAV privado faltante o corrupto | `SONG_ERROR`; resto del setlist usable | `ERR-06` |
| `API-ERR-OUT-OF-MEMORY` | Alta | Presión de memoria en precarga | Limpiar parciales; sin *crash* | `ERR-07` |
| `API-ERR-STALE-CALLBACK` | Baja | `loadRequestId` o `generationId` obsoleto | Descarte determinista | Arquitectura §9.1–§9.2 |
| `API-ERR-STALE-RUN` | Baja | `runId` distinto del vigente en `stopCertificationCapture` | Rechazo; la corrida vigente no se cierra | `RNF-15`, `AC-08` |
| `API-ERR-ROUTING-COLLISION` | Alta | Dos buses reclaman la misma salida | Rechazo en dominio y motor | `RF-21` |
| `API-ERR-OUTPUT-UNAVAILABLE` | Media | Índice fuera de las salidas enumeradas | Rechazo | `RF-22`, `RF-35` |
| `API-ERR-CLICK-FOH-BLOCKED` | Alta | Envío de Click a FOH con autorización propuesta `false`, incluido un candidato de desactivación que conserve esas rutas; `setClickExternalOutput(true)`; o `publish()` con autorización efectiva `false` y candidato que propone `true` | Rechazo; Click permanece en Monitor mientras la autorización efectiva siga `false`; el slot publicado y la autorización efectiva no cambian | `RF-26`, `RF-27` |
| `API-ERR-VALIDATION-IDENTITY` | Alta | Candidato alterado, incluido cualquier campo de `contentFingerprint`, o reconstruido; o `ValidationReceipt` ajeno, cruzado, obsoleto, ya consumido, de otra sesión o de una `validationId` que no es la última aceptada. Aplica a `publish()`, `commitClickFohEnable()` y `commitClickFohDisable()` | Rechazo; no se publica; la autorización efectiva y el slot RT no cambian; el comprobante no queda consumido si la publicación no terminó con `sharedReady.exchange(writerSlot \| NEW_BIT, memory_order_acq_rel)` exitoso; el caso de uso reconstruye desde el último estado confirmado y vuelve a validar sin reutilizar el comprobante obsoleto o consumido | `RF-26`, `RF-27`, `INT-04` |
| `API-ERR-INPUT-FOH-FORBIDDEN` | Alta | Intento de enviar entrada física a FOH | Rechazo | `RF-30` |
| `API-ERR-USB-UNAUTHORIZED` | Alta | Sin permiso `UsbManager` | No abrir dispositivo | `RF-37` |
| `API-ERR-USB-ENUM` | Alta | Fallo al enumerar capacidades del dispositivo autorizado | No abrir stream; sesión no habilitable hasta una enumeración válida | `RF-35`, `RF-37` |
| `API-ERR-USB-NOT-READY` | Alta | USB ausente o no revalidada | No pasar a `PLAYING` | `RF-35` |
| `API-ERR-USB-OPEN` | Alta | Fallo al abrir stream | Estado seguro; sin fallback interno | `ERR-01` |
| `API-ERR-USB-DISCONNECTED` | Crítica | Desconexión o pérdida de alimentación | `SAFE_STOPPED_USB_ERROR` ≤ 50 ms | `ERR-01`, `ERR-03` |
| `API-ERR-USB-INCOMPATIBLE` | Alta | Canales o tasa insuficientes tras reconexión | `IDLE` + aviso | `ERR-02` |
| `API-ERR-SAMPLE-RATE` | Alta | Tasa de canción incompatible con la interfaz | Reconfigurar si es soportada; si no, bloquear `PLAY` | `ERR-10` |
| `API-ERR-CAPTURE-DEGRADED` | Media | Pérdida de `RECORD_AUDIO` o captura | Silenciar entrada; FOH continúa | `ERR-04` |
| `API-ERR-AUDIO-FOCUS` | Alta | Pérdida forzosa de foco / hardware | Detención segura; sin altavoz interno | `ERR-09` |
| `API-ERR-ENGINE-INIT` | Alta | Fallo al crear el motor | Sesión no inicia | `ERR-11` |
| `API-ERR-AUDIO-FATAL` | Crítica | Error irrecuperable con USB conectada | `SAFE_STOPPED_AUDIO_ERROR` | `ERR-11` |
| `API-ERR-UNSUPPORTED-IN-V1` | Baja | Conversión temporal→permanente, >1 entrada, gapless, etc. | Rechazo | SRS §6 |
| `API-ERR-XRUN` | Media | Underrun/overrun/discontinuidad | Contar, loguear, aviso de buffer | `ERR-08` |

### 11.3 Política de reintento
1. Importación y eliminación **no** se reintentan de forma automática sobre un journal ambiguo; primero se ejecuta recuperación o se declara inconsistencia recuperable.
2. `LOAD_FAIL` por integridad **PUEDE** reintentarse solo mediante nueva selección explícita (`SONG_ERROR` → `LOADING`).
3. La reconexión USB **no** reintenta reproducción: exige `USER_CONFIRM_RESTORE`.
4. El error fatal de audio **no** reintenta solo: exige `USER_CONFIRM_AUDIO_RECOVERY`.
5. Un *xrun* **no** dispara reintento de transporte; se registra y se informa.

### 11.4 Cancelación
1. `cancelLoad()` y un nuevo `SELECT_SONG` durante `LOADING` **DEBEN** cancelar la precarga en vuelo, cerrar descriptores y reiniciar buffers parciales.
2. `USB_DISCONNECT` y `FATAL_AUDIO_ERR` **DEBEN** cancelar cualquier precarga en curso.
3. Una cancelación **DEBE** invalidar el `loadRequestId` vigente.

### 11.5 Estado seguro
| Estado | Audio | Dispositivo | Contexto conservado |
| :--- | :--- | :--- | :--- |
| `SAFE_STOPPED_USB_ERROR` | Silencio; sin encolado | Invalidado; sin reutilizar handles | Canción seleccionada previa, si existía |
| `SAFE_STOPPED_AUDIO_ERROR` | Silencio | USB puede seguir conectada | Canción previa + diagnóstico |
| `SONG_ERROR` | Esa canción no reproduce | USB puede seguir válida | Resto del setlist seleccionable |
| Captura degradada | FOH y stems continúan | USB válida | Entrada en silencio |

En ningún estado seguro el audio **PUEDE** desviarse al altavoz interno ni a otro dispositivo.

### 11.6 Recuperación de recursos y consistencia
1. Tras error de carga: liberar buffers parciales.
2. Tras USB (secuencia única `QA-04`): (1) invalidar `activeGenerationId` (`release`) con el callback aún vivo → (2) `stop()` sin nuevas invocaciones y esperando terminación de invocaciones en vuelo → (3) `closeAndInvalidate()` hasta quiescencia, descartar rings e invalidar handle → (4) destrucción del callback solo después del retorno.
3. Tras error fatal: liberar el stream defectuoso; recrear backend solo tras confirmación.
4. Tras fallo de persistencia: aplicar journal y matriz; nunca publicar éxito anticipado.
5. Solo se reinicia al cambiar canción, reiniciar app o recuperar USB/audio.

---

## 12. Verificación y trazabilidad

### 12.1 Estrategia de pruebas de conformidad
Las pruebas de esta sección demuestran cumplimiento de contrato. No sustituyen las certificaciones de producto `AC-01`…`AC-11`, que permanecen en el SRS y en Arquitectura.

| Familia | Objetivo | Ejemplos |
| :--- | :--- | :--- |
| Unitarias de contrato | Firmas, rangos, transiciones, validadores | `TST-API-01-STATE`, `TST-API-07-EXCLUSIVE` |
| Integración | Dominio + persistencia; dominio + bridge simulado | `TST-API-02-IMPORT`, `TST-API-13-RECOVER` |
| Concurrencia | `loadRequestId`, `generationId`, Triple-Buffer 3 slots bajo publicaciones rápidas, frontera única `API-07`, serialización/CAS `API-05`, identidad de validación, `validationId` concurrente, vigencia del último comprobante, publicación en orden inverso, linealización atómica emisión/consumo de comprobante, intercalación entre comprobación y publicación, no reutilización de comprobante consumido, fallo de escritura del slot sin consumo, commit de habilitación y desactivación de Click FOH, carga de canción y descarte tardío | `TST-API-14-GEN`, `TST-API-14-SNAPSHOT-RECLAMATION`, `TST-API-07-SINGLE-BOUNDARY`, `TST-API-05-CONCURRENT-SAVE`, `TST-API-01-STALE-LOAD`, `TST-API-09-CALLBACK-LIFECYCLE`, `TST-API-07-VALIDATE-PURE`, `TST-API-07-RECEIPT-ORDER`, `TST-API-07-RECEIPT-RACE`, `TST-API-07-RECEIPT-ATOMIC-CONSUME`, `TST-API-07-CLICK-IDENTITY`, `TST-API-07-CLICK-COMMIT-RT`, `TST-API-07-CLICK-DISABLE`, `TST-API-05-CLICK-LOAD`, `TST-API-07-MONITOR-MUTE` |
| Fallos | USB, integridad, memoria, foco, captura, fatal | `TST-API-10-DISCONNECT`, `TST-API-06-OOM` |
| RT-safety | Ausencia de bloqueo, allocation y JNI en callback | `TST-API-14-RT-SAFE` |
| Latencia de contrato | Puntos de medición de §7.1 | `TST-API-06-LATENCY-POINTS` |

### 12.2 Catálogo mínimo de pruebas

| ID | Contrato | Escenario | Resultado exigido |
| :--- | :--- | :--- | :--- |
| `TST-API-01-STATE` | API-01 | Recorrer transiciones válidas, incluido `RETRY` desde `SONG_ERROR` | Destinos de §5.2 |
| `TST-API-01-PLAYING-LOCK` | API-01 | `NEXT`/`PREV`/`SELECT_SONG` en `PLAYING` | Rechazo; permanece `PLAYING` |
| `TST-API-01-STOP-CONFIRM` | API-01 | `STOP` desde `PLAYING` | UI `00:00` solo tras `engineStopped` |
| `TST-API-01-STALE-LOAD` | API-01 | `LOAD_OK` de `loadRequestId` cancelado | Descarte; sin transición |
| `TST-API-01-BOUNDS` | API-01 | `NEXT` en última / `PREV` en primera | Permanencia; `API-ERR-SETLIST-BOUND` |
| `TST-API-01-SONG-END` | API-01 / API-06 | Fin de canción intermedia y última | Con siguiente: libera saliente y precarga automática `LOADING` → `READY`; `PLAYING` solo tras `Play` manual; sin auto-reproducción ni *gapless*. Última: permanece en `READY` en `00:00` |
| `TST-API-01-STAGE` | API-01 | Modo Escenario activo | Ediciones bloqueadas; Play/Pause/Stop y Mute de Click operativos |
| `TST-API-01-PAUSE-USB` | API-01 / API-10 | Desconexión USB en `PAUSED` | `SAFE_STOPPED_USB_ERROR`; sin auto-reproducción; sin altavoz interno |
| `TST-API-01-PAUSE-FATAL` | API-01 / API-06 | Error fatal en `PAUSED` | `SAFE_STOPPED_AUDIO_ERROR`; USB puede seguir conectada |
| `TST-API-02-IMPORT-OK` | API-02 / API-13 | Hasta 6 archivos WAV válidos en total, Click incluido; mono y estéreo | Canción visible solo tras `COMMITTED`; original externo intacto |
| `TST-API-02-IMPORT-CARD` | API-02 | 0 archivos; 6 stems más un Click adicional; más de 6 archivos | Rechazo `API-ERR-INVALID-ARGUMENT`; biblioteca intacta |
| `TST-API-02-IMPORT-NEG` | API-02 | WAV truncado, códec o tasa distinta | `ERR-05`; biblioteca intacta |
| `TST-API-02-IMPORT-WAV-FORMAT` | API-02 | Importar 16/24-bit mono/estéreo en `AudioFormat == 1` (`WAVE_FORMAT_PCM`) y en `AudioFormat == 0xFFFE` (`WAVE_FORMAT_EXTENSIBLE` con `KSDATAFORMAT_SUBTYPE_PCM`, `ValidBitsPerSample == BitsPerSample`, `18 + cbSize ≤ fmtChunkSize` y `dwChannelMask` en lista blanca: `{0x00000000, 0x00000004}` mono y `{0x00000000, 0x00000003}` estéreo `L/R`); rechazar IEEE Float (`3` y `KSDATAFORMAT_SUBTYPE_IEEE_FLOAT`), `ValidBitsPerSample != BitsPerSample`, `18 + cbSize > fmtChunkSize`, `8 + riffChunkSize > fileSize`, `dataChunkSize == 0`, `dataChunkSize % BlockAlign != 0`, >`MAX_UNKNOWN_CHUNKS`, >2 canales, *chunks* truncados y **máscaras `dwChannelMask` incompatibles o con bits desconocidos/reservados** (`0x00000001` mono FL, `0x00000008` mono LFE, `0x00000009` FL\|LFE, `0x00000005` FL\|FC, `0x00000030` BL\|BR, `0x00000600` SL\|SR, `0x80000003` bit reservado) (`QA-08`, `N-06`, `N-12`) | Ambos formatos PCM válidos con máscaras permitidas se aceptan y se almacenan en privado como WAV mono canónico `AudioFormat == 1` (downmix `0.5*(L+R)` para estéreo); todos los casos no PCM, fuera de límites estructurales o con `dwChannelMask` incompatible se rechazan con `API-ERR-WAV-REJECTED` sin alterar biblioteca |
| `TST-API-02-DOWNMIX` | API-02 | L=R, oposición de fase, 0 dBFS | `0.5(L+R)`, *clamping*, sin *wrap-around* |
| `TST-API-03-CRUD` | API-03 | Crear, renombrar, reordenar, eliminar | Persistencia atómica; biblioteca intacta |
| `TST-API-04-VOLATILE` | API-04 | Editar temporal y reiniciar proceso | Temporal descartado; permanentes intactos |
| `TST-API-04-NO-CONVERT` | API-04 | Invocar conversión a permanente | `API-ERR-UNSUPPORTED-IN-V1` |
| `TST-API-05-ROUNDTRIP` | API-05 | Guardar mezcla/ruteo, reiniciar, recargar | Restauración exacta, incluido `isClickMuted`, `configVersion`, `selectedPhysicalInputIndex`, `inputGainDb`, `inputMuted`; Solo no persistido |
| `TST-API-05-GAIN-SILENCE` | API-05 / API-07 / API-14 | Persistir `-∞` (`GainDb.NegativeInfinity`), `0.0 dB` y `+6.0 dB` en `sourceGainDb`, `sendGainDb` e `inputGainDb`; rechazar `NaN`, `±Infinity` y `> +6.0 dB` (`N-03`) | `-∞` se persiste exclusivamente como `REAL NULL` en las tres tablas, se serializa como `"NEG_INF"` en `contentFingerprint` y produce exactamente `0.0f` en C++ (cero amplitud residual); `0.0 dB` → `1.0f`; inválidos → `API-ERR-GAIN-RANGE` |
| `TST-API-05-CONCURRENT-SAVE` | API-05 / API-06 / API-07 | Arrastre concurrente de fader con pulsación de Mute Click, `SetMonitorSendMute` y guardado de ruteo `UI-07` sobre la misma canción; inyección deliberada de `save(config, staleVersion)` (`QA-03`) | La cola serial por canción serializa todas las mutaciones; `save()` con `expectedVersion` obsoleta devuelve `API-ERR-VERSION-CONFLICT` sin escritura parcial; el reintento con merge de delta preserva todos los campos más recientes con cero *lost updates* |
| `TST-API-05-CLICK-MUTE` | API-05 / API-06 | Guardar Mute Click en `true` con Mute Source y Mute Monitor Send en `false`; cerrar sesión o proceso; reiniciar; `load()`. Caso inverso: Mute Click `false` con Mute Source o Mute Monitor Send en `true`. Canción nueva | `load()` recupera `isClickMuted = true` y aplica `API-06.setMute` destino Click. Mute Source y Mute Monitor Send conservan sus propios valores. El caso inverso restaura cada Mute sin mezclar estados. Canción nueva: `isClickMuted = false` |
| `TST-API-05-CLICK-LOAD` | API-05 / API-07 / API-01 | Autorización efectiva `false` y canción nueva `false`; `false` y canción nueva `true`; `true` y canción nueva `false`; `true` y canción nueva `true`. Cambiar de canción durante una desactivación pendiente. Fallar la carga de audio después de publicar la autorización de la canción nueva. Reiniciar y restaurar configuraciones persistidas | El candidato se construye con la configuración de la canción nueva. `false`→`false`: `publish()` conserva autorización efectiva `false`. `false`→`true`: `commitClickFohEnable()`. `true`→`false`: rutas Click a FOH retiradas y `commitClickFohDisable()`. `true`→`true`: `publish()` conserva autorización efectiva `true` y no ejecuta una nueva habilitación. Desactivación pendiente: no se publica el candidato obsoleto. Fallo de carga: se restaura la canción anterior con la misma matriz y la canción nueva no queda declarada cargada. Reinicio: se restaura la autorización persistida confirmada. |
| `TST-API-07-EXCLUSIVE` | API-07 | Asignar dos buses a la misma salida | Rechazo |
| `TST-API-07-CLICK-DEFAULT` | API-07 | Canción nueva | Click solo a Monitor |
| `TST-API-07-CLICK-ENABLE` | API-07 | `allowClickToExternalOutput = true` mediante `commitClickFohEnable` | Envío al FOH propietario; 1:1 intacta; snapshot y autorización efectiva `true` visibles en el mismo slot |
| `TST-API-07-VALIDATE-PURE` | API-07 / API-06 | Validar un candidato con autorización propuesta `true`, un solo destino FOH y autorización efectiva todavía `false`. Ejecutar validaciones concurrentes aceptadas. Rechazar una validación. Presentar a `publish()`, `commitClickFohEnable()` y `commitClickFohDisable()` un comprobante cruzado de otra validación concurrente y un comprobante cuyo `validationId` ya no es el último aceptado | `ValidationReceipt` o rechazo según el candidato. El snapshot vigente, la autorización efectiva y el slot RT no cambian. `validate()` no publica. Cada validación aceptada recibe un `validationId` único y monotónico. Un rechazo no emite comprobante y no consume identificador. Un comprobante cruzado u obsoleto produce `API-ERR-VALIDATION-IDENTITY` y no modifica el slot RT. |
| `TST-API-07-RECEIPT-ORDER` | API-07 | Dos operaciones válidas concurrentes validan candidatos distintos y obtienen `validationId` distintos. Intentan publicar en orden inverso: primero el `validationId` anterior y después el último aceptado. La operación rechazada reconstruye desde el último estado confirmado y vuelve a validar antes de un nuevo intento | La operación del `validationId` anterior produce `API-ERR-VALIDATION-IDENTITY` y no modifica el slot RT. La operación del último `validationId` puede publicar si sigue siendo el último y la identidad coincide. La operación rechazada no reutiliza el comprobante obsoleto ni el candidato anterior. `publish()`, `commitClickFohEnable()` y `commitClickFohDisable()` se ejecutan de forma serializada en el plano de control. |
| `TST-API-07-RECEIPT-RACE` | API-07 | (a) Carrera directa entre `validate()` aceptando un candidato nuevo en el instante exacto en que `publish()`, `commitClickFohEnable()` o `commitClickFohDisable()` comprueba y consume un comprobante anterior (p. ej., operación A con `validationId = 10` frente a operación B que emite `11`); (b) re-presentación de un `ValidationReceipt` ya consumido en una segunda invocación de `publish()`, `commitClickFohEnable()` o `commitClickFohDisable()` sin ninguna validación intermedia; (c) ejecución simultánea del callback RT durante la contención del punto de linealización | Linealización estricta sin intercalación: o A publica `10` con `sharedReady.exchange(writerSlot \| NEW_BIT, memory_order_acq_rel)` exitoso y consume el comprobante antes de que B emita `11`, o B avanza `latestAcceptedValidationId` a `11` antes de que A entre en la comprobación y A falla con `API-ERR-VALIDATION-IDENTITY` sin publicar, sin alterar la autorización efectiva y sin consumir el comprobante; nunca se publica `10` después de emitirse `11`. Re-presentar un comprobante ya consumido produce `API-ERR-VALIDATION-IDENTITY` sin modificar el slot RT ni la autorización efectiva. El callback RT no sufre bloqueos ni contención de locks. |
| `TST-API-07-RECEIPT-ATOMIC-CONSUME` | API-07 | Forzar la intercalación: la operación A comprueba `validationId = 10` y, antes de publicar, la operación B acepta y emite `11`. Repetir el intento en `publish()`, `commitClickFohEnable()` y `commitClickFohDisable()`. Forzar fallo de escritura del `writerSlot` o de commit después de la comprobación. Re-presentar un comprobante ya consumido | Solo son válidos dos órdenes lineales: o A publica `10` con `sharedReady.exchange(writerSlot \| NEW_BIT, memory_order_acq_rel)` exitoso antes de que B emita `11`, o B emite `11` y A se rechaza con `API-ERR-VALIDATION-IDENTITY` sin publicar. Nunca se publica `10` después de emitirse `11`. Si fallan la escritura del `writerSlot` o el commit, el slot RT y la autorización efectiva no cambian y el comprobante no queda consumido; si B ya emitió `11`, ese comprobante queda obsoleto y no se reutiliza. Re-presentar un comprobante consumido se rechaza. El callback RT no adquiere la compuerta de linealización. |
| `TST-API-07-CLICK-IDENTITY` | API-07 | Alterar, después de validar, cada campo de `contentFingerprint`: asignación 1:1, ganancia de fuente, `isSourceMuted`, ganancia de envío, Mute de envío, Solo, rutas o estado de Click, entrada física, ganancia de entrada, `inputMuted` y autorización propuesta. Usar un comprobante de otro candidato, de otra `sessionGeneration`, cruzado o cuyo `validationId` ya no es el último aceptado. Reconstruir el candidato. Repetir el rechazo en `publish()`, `commitClickFohEnable()` y `commitClickFohDisable()` | `API-ERR-VALIDATION-IDENTITY`. Ningún caso publica ni cambia la autorización efectiva. Alterar Mute Click fuera del snapshot no forma parte de esta huella. |
| `TST-API-07-CLICK-PUBLISH` | API-07 / API-06 | Tras `ValidationReceipt`, intentar `setClickExternalOutput(true)` y luego `commitClickFohEnable` | `setClickExternalOutput(true)` se rechaza. El commit publica snapshot validado y autorización efectiva `true` en un único índice de slot. Fallo de validación, identidad, escritura del slot, commit o guardado deja o restaura FOH en silencio y autorización efectiva `false`. |
| `TST-API-07-PUBLISH-NO-ENABLE` | API-07 | Autorización efectiva vigente `false`. Candidato validado con `allowClickToExternalOutput = true` y `ValidationReceipt` válido. Invocar `publish(snapshot, receipt)` | `API-ERR-CLICK-FOH-BLOCKED`. El índice del slot publicado no cambia. La autorización efectiva permanece `false`. FOH sigue en silencio. |
| `TST-API-07-CLICK-DISABLE` | API-07 / API-06 / API-05 | Autorización efectiva `true` y rutas Click a FOH activas, y el caso sin esas rutas. El caso de uso retira esas rutas, propone autorización `false` y valida. Intentar validar un candidato que conserve envío de Click a FOH con autorización propuesta `false`. Invocar `setClickExternalOutput(false)` y `commitClickFohDisable(candidate, receipt)`. Forzar fallo de validación, de identidad, de publicación y de `save()`. Procesar bloques RT durante la transición. Cambiar de canción antes del commit. Reiniciar después de un `save()` confirmado | El candidato sin rutas y con autorización propuesta `false` obtiene `ValidationReceipt`. El candidato con rutas residuales se rechaza con `API-ERR-CLICK-FOH-BLOCKED` y no publica. `setClickExternalOutput(false)` no publica por sí sola y delega en `commitClickFohDisable()`. El commit deja snapshot sin rutas Click a FOH y autorización efectiva `false` en un único slot. `publish()` ordinario no cambia la autorización efectiva de `true` a `false`. Cada bloque observado es el slot anterior o el slot del commit. Ningún bloque posterior al commit envía Click a FOH. Fallo de validación, identidad o commit: slot y autorización efectiva anteriores, sin persistir. Fallo de `save()`: el motor permanece desactivado, no se restaura la autorización efectiva `true` y se reintenta `save()`. Cambio de canción antes del commit: no se publica el candidato obsoleto. Tras `save()` confirmado, `load()` restaura autorización `false` y no habilita Click FOH. |
| `TST-API-07-CLICK-COMMIT-RT` | API-07 / API-06 | El callback procesa bloques entre la validación, el rechazo de autorización anticipada y el commit. El snapshot anterior conserva una ruta Click → FOH | Cada bloque observado es el par anterior o el par confirmado. Nunca autorización efectiva `true` con el snapshot anterior. Nunca ruta Click → FOH audible antes del commit. Un fallo en cada fase previa al commit deja todos esos bloques con autorización efectiva `false`. |
| `TST-API-07-MONITOR-MUTE` | API-07 / API-06 / API-05 | `SetMonitorSendMute`; bloques RT entre preparación y publicación; fallos de `setSend`, validación, `publish` y `save`; `setMute` con destino envío Monitor; nuevo Mute con persistencia pendiente | Estado canónico único `mixSends[].isMuted`. Orden: preparar, validar, publicar, persistir. Entre preparación y publicación, todos los bloques conservan el Mute confirmado. El primer bloque que observa el nuevo slot aplica el nuevo Mute. Un fallo de publicación deja todos los bloques en el Mute anterior. La restauración por fallo de guardado se observa bloque a bloque, sin Mute contradictorio. `setMute` destino envío Monitor se rechaza y no cambia ningún bloque. Room y el snapshot del motor quedan con el mismo booleano. Un Mute nuevo espera a que la transacción en curso confirme o restaure. |
| `TST-API-07-SOLO-SCOPE` | API-07 | Solo en FOH 1 y en Monitor | Buses no seleccionados inalterados; Click Solo-Safe |
| `TST-API-07-SINGLE-BOUNDARY` | API-06 / API-07 / API-08 | Intercalar `API-06.setSourceGain`, `setSendGain`, `setMute(SOURCE)`, `setSolo`, `API-08.setInputGain`, `setInputMuted` y `API-07.publish()` junto con `API-06.setMute(CLICK)` (`QA-02`) | Todas las operaciones sobre campos de `RoutingSnapshot` pasan exclusivamente por `API-07` sin escritores paralelos y mantienen `contentFingerprint` coherente con el slot vivo; `isClickMuted` opera sobre su bandera atómica disjunta sin pisar ni ser pisado por `API-07` |
| `TST-API-08-MONO` | API-08 | Seleccionar 1 entrada (Canal de Entrada Lógica) | Solo Monitor; FOH sin entrada; sin cascada FOH ni Solo FOH |
| `TST-API-08-DEGRADE` | API-08 / API-12 | Revocar `RECORD_AUDIO` | Entrada en silencio; FOH continúa |
| `TST-API-09-NO-FALLBACK` | API-09 | Pérdida de dispositivo | Stream detenido; sin altavoz interno |
| `TST-API-09-CALLBACK-LIFECYCLE` | API-09 | Secuencia normativa única (`QA-04`): (1) incrementar `activeGenerationId` (`release`) con callback vivo → (2) `stop()` → (3) `closeAndInvalidate()` hasta quiescencia → (4) destrucción posterior | Invocación en vuelo durante `stop()` ve generación obsoleta y retorna silencio inmediato; tras `stop()` cero invocaciones activas; quiescencia antes del retorno de `closeAndInvalidate()`; cero invocaciones post-cierre; destrucción solo después |
| `TST-API-09-STALE-CALLBACK` | API-09 | Generación invalidada antes de `stop()` mientras un callback está en vuelo y el objeto callback sigue vivo | Silencio inmediato; sin acceso al dispositivo ni buffers; terminación antes del retorno de `stop()`; sin invocar objeto destruido |
| `TST-API-10-AUTH` | API-10 | Abrir sin autorización | Rechazo |
| `TST-API-10-DISCONNECT` | API-10 / API-01 | Desconexión en `PLAYING`, `PAUSED` y `LOADING` | Estado seguro ≤ 50 ms; handles invalidados |
| `TST-API-10-RECONNECT` | API-10 | Reconexión igual o distinta | Confirmación manual; Solo off; `00:00`; `LOADING` o `IDLE` |
| `TST-API-11-XRUN` | API-11 | Xrun recuperado | `xrunCountTotal` incrementa; log estructurado |
| `TST-API-11-METERS` | API-11 | `readMeters()` de picos/GR | Actualizable a ≤ 33 ms sin bloquear RT |
| `TST-API-11-EVENTS` | API-11 | Drenador único + `pollEvents` o `observeEvents` por cola | UI, harness y logs reciben copias FIFO; ninguno consume el SPSC RT |
| `TST-API-11-OVERFLOW` | API-11 | Cola secundaria llena o SPSC no drenado; overflow al publicar un `xrun` y overflow de un evento que no es *xrun* | Descarte acotado a esa cola; RT no se bloquea; overflow pre-corrida no contamina. Overflow de `xrun`: `runXrunCount` y `xrunCountTotal` ya incrementados; `telemetryOverflowCount` sube y prohíbe `PASS`. Overflow de evento no *xrun*: `telemetryOverflowCount` sube y prohíbe `PASS`; `runXrunCount` no incrementa |
| `TST-API-11-RUN` | API-11 | *Xruns* pendientes antes de `startCertificationCapture`; incrementos simultáneos con el inicio; *xruns* forzados durante inicio y cierre; *xrun* producido antes del cierre y drenado después; frontera escrita por control en `producerStopped`; intento de `API-09.start()` antes de leer esa frontera; intento de fijar frontera con el stream capaz de invocar el callback; overflow del SPSC en la ventana; reutilización de `runEpoch`; `stopCertificationCapture` | Control no fija frontera si el productor puede avanzar `eventSeq`. En `producerStopped`, control publica secuencia con `release` y después `appliedRunEpoch`; las lecturas `acquire` ven esa frontera; `API-09.start()` no procede antes de esa lectura. Un incremento concurrente con el inicio no se pierde ni contamina la corrida nueva. El *xrun* drenado tras el cierre afecta el dictamen. `stopCertificationCapture` no retorna `PASS` antes de incorporar esa ventana. Overflow de `xrun` incrementa `runXrunCount` y prohíbe `PASS`; overflow de evento no *xrun* prohíbe `PASS` sin incrementar `runXrunCount`. Eventos pre-`seqOpen` y de una época anterior no contaminan. Cada `runEpoch` es único y se asocia a un solo `runId`. Conteo único en frontera; `eventSeq` monotónico; `AC-08` usa solo `runXrunCount`; `runId` erróneo → `API-ERR-STALE-RUN` |
| `TST-API-11-FANOUT` | API-11 | Tres consumidores simultáneos | Cada cola recibe la misma secuencia; no hay consumo competitivo del SPSC |
| `TST-API-12-FG` | API-12 | Inicio de sesión | Servicio arrancado en primer plano |
| `TST-API-12-NOTIF` | API-12 | Denegar `POST_NOTIFICATIONS` | Sesión inicia; aviso visible |
| `TST-API-12-MANIFEST-FOCUS` | API-12 | Inspección de manifiesto fusionado (`minSdk 30`, `targetSdk 35`, `compileSdk 35`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `FOREGROUND_SERVICE_MICROPHONE`, `foregroundServiceType`); verificación de orden `FGS → AudioFocus → Stream`; simular `AUDIOFOCUS_REQUEST_FAILED`, `AUDIOFOCUS_LOSS`, `AUDIOFOCUS_LOSS_TRANSIENT` y `AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK` (`QA-07`) | Todos los permisos FGS presentes y 0 permisos de red; `requestAudioFocus` invocado solo tras FGS activo (sin *delayed focus*); fallo inicial bloquea `PLAY` con `API-ERR-AUDIO-FOCUS`; cualquier pérdida (incluido `CAN_DUCK`) ejecuta detención segura sin *ducking* silencioso ni altavoz interno |
| `TST-API-13-SQLITE-DURABILITY` | API-13 / API-05 | Abrir Room bajo configuración de producción (`JournalMode.WRITE_AHEAD_LOGGING` + `SupportSQLiteOpenHelper.Factory` con `OpenParams`/`onConfigure` o `SQLiteDriver` por conexión); lanzar lecturas concurrentes y transacciones de escritura (`BEGIN IMMEDIATE` / `@Transaction`) ejercitando múltiples conexiones del pool WAL, y repetir tras cerrar/reabrir la BD; inyectar violación de FK sobre conexión secundaria/reabierta (`N-13`) | **En cada conexión real del pool que ejecuta transacciones**: `PRAGMA journal_mode == "wal"`, `PRAGMA synchronous == 2` (`FULL`, nunca `NORMAL`) y `PRAGMA foreign_keys == 1` (`ON`); la violación de FK falla en toda conexión del pool; el chequeo *fail-fast* de apertura detecta cualquier desviación de modo o sincronización |
| `TST-API-13-KILL` | API-13 | (a) *kill -9* en todos los puntos de Arquitectura §7.3.4 más estados contradictorios inyectados (`IMPORT / PENDING` con Room completo; `DELETE / PENDING` y `DELETE / ROLLBACK_REQUIRED` con Room ausente) (`N-02`); (b) **verificación de barreras POSIX y corte de energía (`N-10`, `N-13`):** trazado/inyección de fallos de `fsync(file)` y `fsyncDir(srcParent/dstParent)` simulando pérdida de entradas de directorio no sincronizadas antes de cada commit/transición SQLite (`journal_mode = WAL` + `synchronous = FULL (2)` por conexión), más ciclos de reinicio abrupto (*hard power-cut / reboot*) en Redmi 10 real (eMMC) durante importación, eliminación y purga | Ninguna transición SQLite (`COMMITTED`, `ROLLED_BACK`, `OPEN`, `PURGED`) ocurre sin los `fsync`/`fsyncDir` previos obligatorios ni fuera de `WAL` + `synchronous = FULL (2)`; ningún estado `PENDING`/`ROLLBACK_REQUIRED` se promueve a `COMMITTED`; tras `kill -9` o corte de energía, `recoverOnStartup()` converge a original íntegro, completado (solo tras `COMMITTED`) o cuarentena durable; nunca estado mixto destructivo ni canción visible sin WAV |
| `TST-API-13-QUARANTINE-DURABLE` | API-13 | (a) Mover artefactos a `filesDir/quarantine/<id>/` con crash y corte de energía simulado antes y después del `INSERT` en `quarantine_entries`; reiniciar proceso varias veces; ejecutar pasada de huérfanos; exportar diagnóstico; (b) **interrupciones durante `purgeQuarantineEntry(..., true)` (`N-11`):** `kill -9` y corte de energía tras marcar `PURGING` (pre-borrado), a mitad del borrado recursivo, y tras borrado antes de `fsyncDir`/`PURGED`; (c) **múltiples `quarantine_entries` (`N ≥ 2`) compartiendo un mismo `tx_id`:** purgar las primeras dejando una abierta y luego purgar la última; (d) **entrada `OPEN` con directorio borrado externamente** | La cuarentena se redescubre tras reinicio (`OPEN`), el recolector de huérfanos no borra entradas `OPEN` ni `PURGING`, no existe purga automática, `exportQuarantineDiagnostics` funciona offline; toda purga interrumpida en `PURGING` completa hacia adelante (`PURGED` + `fsyncDir`); con múltiples hermanas por `tx_id`, `persistence_ops.state` permanece `QUARANTINED` hasta que la última llega a `PURGED` y entonces pasa atómicamente a `QUARANTINE_RESOLVED` (habilitando retención histórica); una entrada `OPEN` sin directorio conserva `OPEN` con `artifactsMissing = true` (nunca se auto-marca `PURGED`) |
| `TST-API-14-RT-SAFE` | API-14 | Inspección / sanitizers del callback + verificación de `static_assert(std::atomic<uint32_t>::is_always_lock_free)` y `static_assert(std::atomic<bool>::is_always_lock_free)` (`N-01`) | Sin mutex, malloc, disco, excepciones ni JNI a JVM; atómicos *lock-free* garantizados en compilación |
| `TST-API-14-SNAPSHOT-RECLAMATION` | API-14 / API-07 | Publicación en ráfaga (≥ 100 publicaciones consecutivas desde control mientras el callback RT retiene `slots[rtSlot]` durante un bloque largo) ejecutada bajo **TSan / ASan / UBSan** (`QA-01`, `N-01`, `N-09`) | Cero *data races*, cero *UB*, cero lecturas parciales; `slots[rtSlot]` jamás se sobrescribe durante el bloque; inicialización previa a `API-09.start()` visible sin carrera; al siguiente bloque el RT adquiere el último snapshot completo publicado (*latest-wins*) de forma *lock-free* sin bloqueo |
| `TST-API-14-GEN` | API-14 | Generación invalidada antes de `stop()` con callback aún vivo; cierre hasta quiescencia | Silencio inmediato; sin acceso a objeto destruido |
| `TST-API-06-FATAL` | API-06 / API-10 | Error fatal con UMC22 conectada | `SAFE_STOPPED_AUDIO_ERROR`; recuperación sin desconectar cable |
| `TST-API-06-RATE` | API-06 / API-10 | Canción 48 kHz e interfaz a 44.1 kHz | Reconfigurar o bloquear `PLAY` |
| `TST-API-06-OOM` | API-06 / API-01 | Presión de memoria en precarga manual o tras `SONG_END` | Limpieza de buffers parciales; `SONG_ERROR`; sin *crash* |
| `TST-API-06-LATENCY-POINTS` | API-01 / API-06 / API-11 | Play, Stop, fader y Mute | Existen orden, confirmación y evento medibles de §7.1 |
| `TST-API-12-FOCUS` | API-12 | Pérdida forzosa de AudioFocus | Detención segura; sin altavoz interno; evento en log |

### 12.3 Matriz de trazabilidad SRS → interfaz → operación → prueba

| Requisito SRS | Contrato(s) | Operación / regla | Prueba |
| :--- | :--- | :--- | :--- |
| `DAT-01` | API-02 | `listSongs` / `getSong` | `TST-API-02-IMPORT-OK` |
| `DAT-02` | API-02, API-05 | `SongRecord` / `SongConfiguration` | `TST-API-05-ROUNDTRIP` |
| `DAT-03` | API-02, API-05 | Stems, `isClickTrack`, máximo 6 archivos incluyendo Click, Solo no persistente | `TST-API-02-IMPORT-OK`, `TST-API-02-IMPORT-CARD`, `TST-API-05-ROUNDTRIP` |
| `DAT-04` | API-05, API-07 | Ruteo 1:1, envíos, Click, entrada | `TST-API-07-EXCLUSIVE`, `TST-API-05-ROUNDTRIP` |
| `DAT-05` | API-03 | CRUD de setlist permanente | `TST-API-03-CRUD` |
| `DAT-06` | API-04 | Sesión temporal volátil | `TST-API-04-VOLATILE` |
| `RF-01`…`RF-04` | API-02 | `importSong`; de 1 a 6 archivos, Click incluido; `WAVE_FORMAT_PCM` y `WAVE_FORMAT_EXTENSIBLE` PCM | `TST-API-02-IMPORT-OK`, `TST-API-02-IMPORT-CARD`, `TST-API-02-IMPORT-WAV-FORMAT`, `TST-API-02-DOWNMIX` |
| `RF-05`, `RF-06` | API-02, API-13 | Journal de importación | `TST-API-02-IMPORT-OK`, `TST-API-13-KILL` |
| `RF-07` | API-02, API-06 | `verifySongIntegrity` / `loadSong` | `TST-API-01-STATE` + integridad |
| `RF-08` | API-03 | CRUD permanente | `TST-API-03-CRUD` |
| `RF-09`…`RF-11` | API-04 | Sesión temporal | `TST-API-04-VOLATILE`, `TST-API-04-NO-CONVERT` |
| `RF-10` | API-03, API-04, API-05, API-07 | Carga con configuración vigente y matriz de autorización Click FOH | `TST-API-05-ROUNDTRIP`, `TST-API-05-CLICK-LOAD` |
| `RF-12` | API-02, API-03, API-13 | `deleteSong` | `TST-API-13-KILL` |
| `RF-13`…`RF-18` | API-01, API-06 | Comandos de transporte; tras `SONG_END`, precarga automática y `Play` manual | `TST-API-01-*`, `TST-API-01-SONG-END` |
| `RF-19` | API-01, API-07, API-12 | `setStageMode` / bloqueos | `TST-API-01-STAGE` |
| `RF-20`…`RF-25` | API-05, API-06, API-07 | Frontera única `API-07` sobre Triple-Buffer 3 slots, delegación de `API-06`/`API-08`, topología UMC22/UMC404HD condicionada, suma balanceada, Solo y `SetMonitorSendMute` | `TST-API-07-EXCLUSIVE`, `TST-API-07-SOLO-SCOPE`, `TST-API-07-MONITOR-MUTE`, `TST-API-07-SINGLE-BOUNDARY`, `TST-API-14-SNAPSHOT-RECLAMATION` |
| `RF-26`, `RF-27` | API-07, API-06, API-05 | Click-safe, `ValidationReceipt`, vigencia del último `validationId`, linealización atómica emisión/consumo, consumo solo tras `exchange(acq_rel)` exitoso y uso único del comprobante, `publish()` que no habilita, `commitClickFohEnable`, `commitClickFohDisable`, carga con matriz de autorización, Mute de Click en bandera atómica disjunta y persistencia de `isClickMuted` | `TST-API-07-CLICK-DEFAULT`, `TST-API-07-CLICK-ENABLE`, `TST-API-07-VALIDATE-PURE`, `TST-API-07-RECEIPT-ORDER`, `TST-API-07-RECEIPT-RACE`, `TST-API-07-RECEIPT-ATOMIC-CONSUME`, `TST-API-07-CLICK-IDENTITY`, `TST-API-07-CLICK-PUBLISH`, `TST-API-07-PUBLISH-NO-ENABLE`, `TST-API-07-CLICK-DISABLE`, `TST-API-07-CLICK-COMMIT-RT`, `TST-API-05-CLICK-LOAD`, `TST-API-05-CLICK-MUTE` |
| `RF-28` | API-05 | `save(configuration, expectedVersion)` serializado por canción con CAS `configVersion` (`API-ERR-VERSION-CONFLICT`), incluido `isClickMuted` y restauración de autorización Click FOH | `TST-API-05-ROUNDTRIP`, `TST-API-05-CONCURRENT-SAVE`, `TST-API-05-CLICK-MUTE`, `TST-API-05-CLICK-LOAD` |
| `RF-29`, `RF-30` | API-08 | Canal de Entrada Lógica diferenciado: selección y ganancia/Mute delegados a `API-07`, exclusivo de Monitor | `TST-API-08-MONO`, `TST-API-07-SINGLE-BOUNDARY` |
| `RF-31`…`RF-34` | API-06, API-11 | Protección y medidores | `TST-API-11-METERS` + `AC-07` |
| `RF-35` | API-09, API-10 | Enumeración y buffer | `TST-API-10-AUTH`; fallo de enumeración → `API-ERR-USB-ENUM` |
| `RF-36` | API-12 | Foreground Service (`targetSdk 35`, permisos FGS, orden `FGS → AudioFocus → Stream`) | `TST-API-12-FG`, `TST-API-12-NOTIF`, `TST-API-12-MANIFEST-FOCUS` |
| `RF-37` | API-10, API-12 | Readiness previa al show | `TST-API-10-AUTH`, `TST-API-12-FG` |
| `ERR-01`, `ERR-03` | API-10, API-01, API-14 | `onDisconnect` / `generationId`, incluido `PAUSED` | `TST-API-10-DISCONNECT`, `TST-API-01-PAUSE-USB`, `TST-API-14-GEN` |
| `ERR-02` | API-10, API-01 | `confirmRestore` | `TST-API-10-RECONNECT` |
| `ERR-04` | API-08, API-12 | `degradeCapture` | `TST-API-08-DEGRADE` |
| `ERR-05` | API-02, API-13 | Rechazo WAV | `TST-API-02-IMPORT-NEG` |
| `ERR-06` | API-02, API-01 | `SONG_ERROR` | Integridad + `TST-API-01-STATE` |
| `ERR-07` | API-06, API-01 | Fallo de precarga | `TST-API-06-OOM` |
| `ERR-08` | API-11 | Evento `xrun` | `TST-API-11-XRUN` |
| `ERR-09` | API-12 | `onAudioFocusLost` | `TST-API-12-FOCUS` |
| `ERR-10` | API-06, API-10 | Reconfiguración de tasa | `TST-API-06-RATE` |
| `ERR-11` | API-06, API-01, API-10 | `confirmAudioRecovery`, incluido `PAUSED` | `TST-API-06-FATAL`, `TST-API-01-PAUSE-FATAL` |
| `RNF-01` | API-08, API-09 | Cadena *full-duplex* | Solo `AC-11` físico |
| `RNF-02`…`RNF-05` | API-01, API-06, API-07, API-08, API-11 | Puntos de medición §7.1; Mute Monitor Send inicia al aceptar `publish()` y termina en el primer bloque que aplica el Mute del snapshot publicado | `TST-API-06-LATENCY-POINTS`, `TST-API-07-MONITOR-MUTE` + `AC-11` |
| `RNF-06` | API-11 | `readMeters` | `TST-API-11-METERS` |
| `RNF-07`, `RNF-08` | API-11 | Logs de corrida, `runEpoch` único, frontera `appliedRunEpoch`, reinicio de contadores, `drainedThroughSeq` y `runXrunCount` autoritativo del RT | Evidencia `AC-08` + `TST-API-11-RUN` |
| `RNF-09` | API-07, API-11 | Aislamiento + `DigitalTapSink` | `CTRL-D04` / `AC-04` |
| `RNF-10` | API-06 | Latencia DSP documentada | `AC-07`, `AC-11` |
| `RNF-11` | Todos | Ausencia de red | `CTRL-D05` / `AC-10` |
| `RNF-12` | API-05, API-13 | Atomicidad, CAS `configVersion`, `WAL` + `synchronous = FULL (2)` + `foreign_keys = ON` por conexión (`N-13`), barreras POSIX `fsyncDir` (`N-10`), journal sin promoción `PENDING`→`COMMITTED` y cuarentena durable con purga recuperable (`N-11`) | `TST-API-05-CONCURRENT-SAVE`, `TST-API-05-GAIN-SILENCE`, `TST-API-13-SQLITE-DURABILITY`, `TST-API-13-KILL`, `TST-API-13-QUARANTINE-DURABLE` |
| `RNF-13` | API-10, API-12 | Matriz Android | `AC-06` |
| `RNF-14` | API-01, API-11 | Indicadores de estado | Documento 06 + `TST-API-11-*` |
| `RNF-15` | API-11 | Drenador único, publicación de frontera en `producerStopped`, orden `release`/`acquire`, reinicio de contadores, overflow distinguido, dictamen tras `seqClose` y `API-ERR-STALE-RUN` | `TST-API-11-XRUN`, `TST-API-11-EVENTS`, `TST-API-11-OVERFLOW`, `TST-API-11-RUN`, `TST-API-11-FANOUT` |
| `RNF-16` | API-02, API-13 | Almacenamiento privado | Inspección de FS |
| `INT-01` | API-01…API-08, API-11 | Operaciones que la UI puede invocar | Documento 06 consume estos contratos |
| `INT-02` | API-09, API-10 | Puerto USB software y ciclo de vida del callback | `TST-API-09-NO-FALLBACK`, `TST-API-09-CALLBACK-LIFECYCLE`, `TST-API-09-STALE-CALLBACK` |
| `INT-03` | API-10, API-12 | Ciclo de vida Android | `TST-API-12-*` |
| `INT-04` | API-01…API-14 | Frontera JNI obligatoria; USB → API-06 → API-14 → motor | Matriz completa de esta sección |
| `INT-05` | API-02, API-13 | SAF solo lectura + FS privado | `TST-API-02-IMPORT-OK` |

### 12.4 Cobertura inversa contrato → requisitos
Todo contrato `API-01`…`API-14` tiene requisitos SRS asociados en §4.5 y al menos una prueba en §12.2. Los requisitos de UI pura (`RNF-14` visual, pantallas `INT-01`) se trazan aquí solo en su efecto contractual; el detalle de interacción pertenece al Documento 06.

### 12.5 Criterios de aceptación del Documento 05

| ID | Criterio | Evidencia en esta versión 1.20 | Estado |
| :--- | :--- | :--- | :--- |
| **AC-D05-01** | Cobertura completa de interfaces | Inventario §4.2, mapas §4.3–§4.4, matriz de propiedad §7.1.1 y operaciones durables/recuperables de cuarentena en `API-13` | Aprobado en v1.20 (Línea base congelada) |
| **AC-D05-02** | Contratos verificables | Fichas §5–§10, Triple-Buffer *lock-free* 3 slots (`N-01`/`N-09`), frontera única `API-07` (`QA-02`), CAS `configVersion` (`QA-03`), secuencia USB única (`QA-04`), `GainDb` exacto `REAL NULL` (`N-03`), `exchange(acq_rel)` uniforme (`N-05`), durabilidad POSIX `fsyncDir` + SQLite `WAL`/`FULL` por conexión (`N-10`/`N-13`) y purga recuperable de cuarentena (`N-04`/`N-11`) | Aprobado en v1.20 (Línea base congelada) |
| **AC-D05-03** | Trazabilidad con el SRS | Matriz §12.3 alineada con `02-srs.md` v2.13, incluyendo límites WAV y lista blanca `dwChannelMask` (`N-06`/`N-12`), `targetSdk 35`/FGS/AudioFocus, `GainDb` exacto, CAS, durabilidad `fsyncDir` + `WAL`/`FULL` por conexión (`N-10`/`N-13`) y cuarentena recuperable (`N-04`/`N-11`) | Aprobado en v1.20 (Línea base congelada) |
| **AC-D05-04** | Consistencia arquitectónica | USB → API-06 → API-14 → motor; solo `AudioEngine` consume API-09; alineación total con `03-arquitectura.md` v1.9 | Aprobado en v1.20 (Línea base congelada) |
| **AC-D05-05** | Integridad de transporte | Transiciones de `PAUSED`, `SONG_END` con precarga automática y `Play` manual, matriz §5.2.1 y autorización Click FOH al cambiar de canción | Aprobado en v1.20 (Línea base congelada) |
| **AC-D05-06** | Seguridad del motor RT | Triple-Buffer *lock-free* de 3 slots (`static_assert(is_always_lock_free)`, `exchange(acq_rel)` con prueba *reads-from* e inicialización previa a `start()`) impidiendo reutilizar slot activo en RT bajo publicaciones rápidas; bandera atómica disjunta `clickMuted`; cero bloqueos en callback RT | Aprobado en v1.20 (Línea base congelada) |
| **AC-D05-07** | Integridad de datos | Modelo físico Room v1 completo (`03` v1.9 §7.2 con `journal_mode = WAL` + `synchronous = FULL (2)` + `foreign_keys = ON` efectivos por conexión, `REAL NULL` `-∞`, `QUARANTINE_RESOLVED` y `quarantine_entries` `OPEN`/`PURGING`/`PURGED`), cola serial por canción + CAS `configVersion`, `API-13` con `fsyncDir` origen/destino sin promoción `PENDING`→`COMMITTED` + purga recuperable de cuarentena (`N-02`/`N-04`/`N-10`/`N-11`/`N-13`) e importación WAV con límites normativos y lista blanca `dwChannelMask` (`N-06`/`N-12`) | Aprobado en v1.20 (Línea base congelada) |
| **AC-D05-08** | Seguridad de ruteo | Frontera única `API-07` con delegación obligatoria de `API-06`/`API-08`; `validate()` pura; linealización atómica emisión/consumo en el plano de control; consumo solo tras `sharedReady.exchange(writerSlot \| NEW_BIT, memory_order_acq_rel)` exitoso (`N-05`); `ValidationReceipt` de uso único; `publish()` no habilita ni deshabilita Click FOH; matriz de carga de cuatro combinaciones | Aprobado en v1.20 (Línea base congelada) |
| **AC-D05-09** | Recuperación USB | Secuencia normativa única de 4 pasos (`QA-04`) en `API-06`, `API-09`, `API-10`, `API-14` y `03` v1.9 §9.2; cero invocaciones post-cierre; confirmación manual | Aprobado en v1.20 (Línea base congelada) |
| **AC-D05-10** | Telemetría verificable | Frontera de control legible con `acquire`, reinicio atómico de contadores y overflow que distingue *xrun* | Aprobado en v1.20 (Línea base congelada) |
| **AC-D05-11** | Manejo de errores | Catálogo §11, incluidos `API-ERR-VERSION-CONFLICT`, `API-ERR-CLICK-FOH-BLOCKED`, `API-ERR-VALIDATION-IDENTITY` (alineado a `exchange(acq_rel)`), `API-ERR-AUDIO-FOCUS` y rechazo de cardinalidad | Aprobado en v1.20 (Línea base congelada) |
| **AC-D05-12** | Pruebas de conformidad | Cobertura completa en §12.2 incluyendo `TST-API-14-SNAPSHOT-RECLAMATION`, `TST-API-07-SINGLE-BOUNDARY`, `TST-API-05-CONCURRENT-SAVE`, `TST-API-05-GAIN-SILENCE`, `TST-API-02-IMPORT-WAV-FORMAT` (`dwChannelMask`), `TST-API-12-MANIFEST-FOCUS`, `TST-API-13-SQLITE-DURABILITY` (`WAL`/`FULL` por conexión), `TST-API-13-KILL` (corte de energía) y `TST-API-13-QUARANTINE-DURABLE` (purga interrumpida) | Aprobado en v1.20 (Línea base congelada) |
| **AC-D05-13** | Compatibilidad de alcance | Sin REST, red, nube ni funciones excluidas del MVP | Aprobado en v1.20 (Línea base congelada) |
| **AC-D05-14** | Revisión documental | QA integral favorable, 0 P0/P1/P2 pendientes (`QA-01`..`QA-14` y `N-01`..`N-13` cerrados) | **Aprobado** (`DEC-BL-BTL-MP-001-20261213`, `2026-12-13`) |

### 12.6 Condición y registro auditable de aprobación
La aprobación formal corresponde al Product Owner bajo la condición de **0 P0, 0 P1 y 0 P2 pendientes**, con matriz de trazabilidad completa y evidencia de que los contratos son implementables y verificables. Cumplido **`AC-D05-14`**, este documento queda formalmente aprobado como **línea base congelada** en `DEC-BL-BTL-MP-001-20261213`; toda modificación posterior exige solicitud formal de cambio (CR).

| Versión | Estado | Rol aprobador | Aprobador (Nombre / ID) | Fecha de aprobación | ID de decisión / Acta | Commit Git |
| :---: | :--- | :--- | :--- | :---: | :--- | :--- |
| `1.20` | **Aprobada — Línea base congelada** | Product Owner | Fernan Fortich (Product Owner — `BTL-MP-001`) | 2026-12-13 | `DEC-BL-BTL-MP-001-20261213` | `a18c765` · tag `docs-baseline-v1.0` |

### 12.7 Condicionamiento `OD-01`
Los contratos `API-09` y `API-10` **PUEDEN** expresar 4 salidas. Ninguna prueba, ficha o inventario de este documento declara certificada la implementación de 4 salidas independientes de UMC404HD antes del acta de cierre de `OD-01`. Los contratos de UMC22 permanecen habilitados.

---

*Fin del Documento 05 — Contratos de API e Interfaces Internas v1.20 (Línea base congelada — `DEC-BL-BTL-MP-001-20261213`).*
