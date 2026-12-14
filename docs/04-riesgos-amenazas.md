# Análisis de Riesgos y Modelado de Amenazas

| Campo | Valor |
| :--- | :--- |
| **Project ID** | `BTL-MP-001` |
| **Proyecto** | BackTrack Live Multitrack Player *(nombre provisional)* |
| **Documento** | `04-riesgos-amenazas.md` — Análisis de Riesgos y Modelado de Amenazas |
| **Versión** | `1.8` |
| **Estado de revisión** | Verificado por QA (`QA-01`..`QA-14` y `N-01`..`N-13` cerrados) |
| **Estado de aprobación** | **Aprobada formalmente — Línea base congelada** (`DEC-BL-BTL-MP-001-20261213`, `2026-12-13`, ver §9) |
| **Documentos base** | `01-vision-y-alcance.md` (`v1.12` — Línea base congelada) · `02-srs.md` (`v2.13` — Línea base congelada) |
| **Estado de viabilidad** | `OD-01` abierto — riesgos y vectores específicos de 4 salidas (`UMC404HD`) marcados como condicionados |
| **Fecha** | 13 de diciembre de 2026 |
| **Plataforma objetivo** | Android nativo (`minSdk 30`, `targetSdk 35`, `compileSdk 35`, Kotlin + C++ / JNI, 100% *offline*) |
| **Responsable** | Equipo de Ingeniería / Arquitectura y Seguridad |

---

## 1. Propósito, alcance y superficie de análisis

### 1.1 Propósito
Este documento formaliza el modelado de amenazas (**metodología STRIDE**), la identificación de vectores críticos y el registro de riesgos técnicos y operativos para **BackTrack Live Multitrack Player (v1.0 MVP)**, estableciendo los **controles preventivos, detectivos y de recuperación** exigibles en la arquitectura (`03-arquitectura.md`), los contratos internos (`05-contratos-api.md`), el diseño de interfaz (`06-wireframes-ui-ux.md`) y el plan de pruebas.

### 1.2 Naturaleza del sistema y perfil de amenazas
Al tratarse de una aplicación Android nativa **100% *offline*** (sin cuentas de usuario, sin servidores remotos y sin permisos de red en el manifiesto final) orientada a la **reproducción multitrack en tiempo real en vivo** sobre hardware de gama de entrada (**Xiaomi Redmi 10**, MediaTek Helio G88, 4 GB RAM, eMMC, MIUI/HyperOS) conectado por USB OTG a interfaces de audio externas (**Behringer UMC22** y **Behringer UMC404HD**, condicionada a `OD-01`), los vectores de mayor criticidad se concentran en:
- **Disponibilidad y determinismo en tiempo real** (cortes de audio, *xruns*, desconexión USB, cierre del proceso por el SO/OEM).
- **Integridad de memoria, datos y ruteo** (archivos WAV malformados vía SAF, concurrencia Kotlin/JNI/C++, corrupción de biblioteca, fugas digitales entre buses).
- **Seguridad operativa en tarima** (fugas de *Click Track* a FOH, desvío al altavoz interno del teléfono, toques accidentales durante `PLAYING`, picos digitales sin límite).
- **Privacidad local y aislamiento de red** (almacenamiento privado de stems y ausencia estricta de permisos o tráfico de red).

### 1.3 Activos críticos a proteger (`ACT`)

| ID | Activo crítico | Propiedad principal | Requisitos base |
| :--- | :--- | :--- | :--- |
| **ACT-01** | **Flujo de audio en tiempo real (FOH y Monitoreo)** | Disponibilidad / Determinismo (`0 xruns`, latencia `≤ 12 ms`) | `RNF-01`, `RNF-07`, `AC-08`, `AC-11` |
| **ACT-02** | **Aislamiento digital entre salidas y confinamiento del Click Track** | Integridad / Confidencialidad sonora (`≤ -96 dBFS` *Sample Peak*, 0 fugas no autorizadas de Click a FOH) | `RF-21`, `RF-26`, `RF-27`, `RNF-09`, `OD-12`, `AC-04`, `AC-05` |
| **ACT-03** | **Cadena de protección dinámica digital por salida** | Integridad de señal (`-6 dBFS` *Sample Peak*, `0 dB` *overshoot*) | `RF-31..34`, `OD-03`, `OD-04`, `AC-07` |
| **ACT-04** | **Biblioteca privada de stems WAV y base de datos local** | Integridad transaccional y privacidad local | `DAT-01..06`, `RF-01..07`, `RF-12`, `RNF-12`, `RNF-16`, `AC-01`, `AC-02` |
| **ACT-05** | **Máquina de estados de transporte y transición a estado seguro** | Seguridad operativa (`≤ 50 ms` ante fallo USB, 0 desvíos al altavoz interno) | `RF-13..19`, `ERR-01..03`, `ERR-11`, `AC-09` |
| **ACT-06** | **Operación estrictamente *offline* del paquete *release*** | Aislamiento de red (sin `INTERNET` ni `ACCESS_NETWORK_STATE`, 0 tráfico) | `RNF-11`, `RNF-16`, `AC-10` |
| **ACT-07** | **Persistencia del proceso en segundo plano / pantalla apagada** | Disponibilidad continua (*Foreground Service* API 30–35+) | `RF-36`, `RF-37`, `OD-09`, `RNF-13`, `AC-06` |

### 1.4 Límites de confianza (*Trust Boundaries*) y flujo de datos

```mermaid
flowchart LR
    EXT["Almacenamiento externo / SAF\n(WAV no confiables)"] -->|"TB-01: Ingesta y parser WAV"| APP["Capa App Kotlin / Dominio\n(UI, Setlists, Foreground Service)"]
    USR["Operador en tarima\n(Interacción táctil)"] -->|"TB-04: Modo Escenario y bloqueos"| APP
    OS["Android OS + OEM MIUI/HyperOS\n(Permisos, AudioFocus, Batería)"] -->|"TB-03: Ciclo de vida y eventos SO"| APP
    BLD["Cadena de build y dependencias\n(APK/AAB release)"] -->|"TB-06: Merged Manifest"| APP
    APP <-->|"TB-05: Frontera JNI lock-free"| ENG["Motor Nativo C++ RT\n(Ruteo 3 entidades, Auto-Trim, Limiter)"]
    APP <-->|"Almacenamiento interno privado"| DB["WAV mono privados + BD local"]
    ENG <-->|"TB-02: Bus USB OTG / UsbManager"| USB["Interfaz USB Audio externa\n(UMC22 / UMC404HD)"]
```

| ID | Límite de confianza | Frontera técnica | Riesgo principal en el cruce |
| :--- | :--- | :--- | :--- |
| **TB-01** | **Ingesta de archivos externos** | Almacenamiento externo / SAF → Parser y conversor WAV mono | Archivos corruptos, truncados, malformados o con cabeceras manipuladas para provocar fallo de memoria o corrupción parcial. |
| **TB-02** | **Interfaz hardware USB OTG** | Dispositivo USB externo / Hub → `UsbManager` y stream de audio | Desconexión abrupta, pérdida de alimentación, enumeración inesperada de canales o reconexión de interfaz incompatible. |
| **TB-03** | **Sistema Operativo Android y OEM** | Kernel/Framework Android + MIUI/HyperOS → *Foreground Service* | Terminación del proceso con pantalla apagada, revocación de `RECORD_AUDIO` o *audio focus*, desvío de salida al altavoz interno. |
| **TB-04** | **Interacción humana en vivo** | Pantalla táctil en escenario → Controles de transporte y ruteo | Toques accidentales que detengan/cambien canción en `PLAYING`, alteren FOH o habiliten Click hacia FOH. |
| **TB-05** | **Frontera JVM / Nativo (JNI)** | Hilos UI/Dominio Kotlin ↔ Hilo de audio en tiempo real C++ | Condiciones de carrera, bloqueo del hilo RT (*priority inversion*), acceso a punteros o handles USB invalidados (*use-after-free*). |
| **TB-06** | **Cadena de compilación *release*** | Dependencias Gradle/NDK → Manifiesto fusionado y binario final | Inyección indirecta de permisos de red (`INTERNET`/`ACCESS_NETWORK_STATE`) o código no auditado que rompa la garantía *offline*. |

---

## 2. Metodología de valoración

Cada amenaza STRIDE y cada riesgo técnico se evalúa por **Probabilidad (P)** e **Impacto operativo/seguridad (I)** en escala de `1` a `5`, obteniendo la severidad inherente (`P × I`). La prioridad (**P0–P3**) se deriva **estrictamente** del producto `P × I` según la tabla de severidad; no se admite reclasificación informal fuera de esa escala.

### 2.1 Escala de Probabilidad (P)

| Valor | Nivel | Criterio observable |
| :---: | :--- | :--- |
| **1** | Remota | Requiere condiciones excepcionales, configuración no prevista o fallo simultáneo de varios controles; no se ha observado en pruebas normales ni en operación típica de ensayo. |
| **2** | Baja | Posible bajo estrés, builds no certificados o hardware marginal; poco frecuente en la matriz de certificación de referencia. |
| **3** | Media | Plausible en uso real de ensayo/show con la configuración objetivo (Redmi 10 + UMC22/UMC404HD); aparece si faltan controles o en escenarios de falla conocidos. |
| **4** | Alta | Probable sin mitigación en condiciones operativas habituales de tarima (desconexión, pantalla apagada, toques, carga de 6 stems, etc.). |
| **5** | Casi segura | Se manifiesta de forma repetible ante el estímulo o fallo desencadenante si no existen controles preventivos/detectivos. |

### 2.2 Escala de Impacto (I)

| Valor | Nivel | Criterio observable |
| :---: | :--- | :--- |
| **1** | Mínimo | Efecto cosmético o de telemetría sin afectar audio, ruteo, integridad de datos ni continuidad del show. |
| **2** | Menor | Degradación acotada (aviso, buffer no certificado, métrica) recuperable sin corte audible prolongado ni fuga a FOH. |
| **3** | Moderado | Interrupción o degradación notable de monitoreo/FOH, riesgo de *xruns*, o corrupción acotada de una canción sin comprometer todo el setlist. |
| **4** | Mayor | Corte o fallo grave en vivo, violación de aislamiento/Click hacia FOH, saturación digital inaceptable, o pérdida material de biblioteca/configuración. |
| **5** | Crítico | Fallo catastrófico de show o seguridad operativa: desvío al altavoz interno, corrupción de memoria/proceso, imposibilidad de recuperación segura, o ruptura de la garantía *offline*/privacidad local. |

### 2.3 Matriz de severidad y prioridad

| Nivel | Rango (`P × I`) | Prioridad | Criterio de gestión |
| :--- | :---: | :---: | :--- |
| **Crítico** | `16–25` | **P0** | Bloqueante para certificación v1.0; exige controles preventivos y detectivos verificados en pruebas reproducibles antes del cierre. |
| **Alto** | `10–15` | **P1** | Obligatorio mitigar en MVP v1.0 con evidencia de prueba funcional o de estrés. |
| **Medio** | `5–9` | **P2** | Mitigación estándar documentada y verificada en pruebas de integración/regresión. |
| **Bajo** | `1–4` | **P3** | Monitoreo o control básico aceptable. |

---

## 3. Análisis de Amenazas STRIDE (`THR`)

### 3.1 Spoofing (Suplantación de identidad o dispositivo)

| ID | Límite | Escenario de amenaza | Activo | P×I (Sev.) | Controles preventivos | Controles detectivos y respuesta | Trazabilidad |
| :--- | :---: | :--- | :---: | :---: | :--- | :--- | :--- |
| **THR-01** | `TB-02` | **Reconexión de interfaz USB distinta o con topología alterada:** Tras una desconexión, se conecta otra interfaz USB (ej. de 2 salidas en lugar de 4) o cambia el índice/capacidad de canales expuestos por el SO. | `ACT-02`, `ACT-05` | 3×4 (**P1**) | Re-enumeración obligatoria de capacidades (entradas/salidas/tasas) antes de restaurar ruteo; prohibición de auto-reproducción tras reconexión; validación de autorización explícita `UsbManager`. | Detección de incompatibilidad de canales/frecuencia en `ERR-02`; transición obligatoria a `IDLE` con alerta visible si la interfaz no satisface el ruteo de la canción; confirmación manual (`USER_CONFIRM_RESTORE`) seguida de `LOADING`. | `RF-35`, `RF-37`, `ERR-02`, `AC-09` |
| **THR-02** | `TB-01` | **Suplantación de formato de archivo WAV:** Un archivo externo con extensión `.wav` contiene un códec comprimido (MP3/ADPCM/FLAC), IEEE Float, cabecera falsificada, máscara de altavoces incompatible con `L/R` o datos truncados. | `ACT-04` | 4×3 (**P1**) | Validación estricta de firma binaria (`RIFF`/`WAVE`/`fmt `/`data`), límites `RIFF`/archivo en 64-bit, `18 + cbSize ≤ fmtChunkSize`, formato PCM sin comprimir (`AudioFormat == 1` clásico o `AudioFormat == 0xFFFE` `WAVE_FORMAT_EXTENSIBLE` con `SubFormat == KSDATAFORMAT_SUBTYPE_PCM`, `ValidBitsPerSample == BitsPerSample` y lista blanca estricta de `dwChannelMask`: `{0x00000000, 0x00000004}` mono y `{0x00000000, 0x00000003}` estéreo `L/R`, `N-12`), `16/24-bit`, `44.1/48 kHz`, `1..2` canales, `dataChunkSize > 0` y `dataChunkSize % BlockAlign == 0` antes de aceptar la ingesta. | Rechazo inmediato con mensaje descriptivo y rollback completo sin registrar metadatos ni archivos parciales. | `RF-01`, `RF-02`, `RF-05`, `ERR-05`, `AC-01` |
| **THR-03** | `TB-03` | **Redirección silenciosa de salida de audio por el SO:** Al desconectarse la interfaz USB o perderse el dispositivo, Android redirige automáticamente el stream al altavoz interno o a un dispositivo Bluetooth emparejado, exponiendo el Click o la secuencia en tarima. | `ACT-02`, `ACT-05` | 4×5 (**P0**) | Vinculación explícita del stream al identificador del dispositivo USB autorizado (`setDeviceId` / handle USB dedicado); política de no-fallback al dispositivo por defecto del sistema. | Suscripción a eventos de desconexión USB y *audio device callback*; detención del motor, descarte de buffers e invalidación del handle en `≤ 50 ms` hacia `SAFE_STOPPED_USB_ERROR` con alerta visible y registro en log. | `ERR-01`, `ERR-03`, `ERR-09`, `AC-09` |

### 3.2 Tampering (Alteración no autorizada o corrupción)

| ID | Límite | Escenario de amenaza | Activo | P×I (Sev.) | Controles preventivos | Controles detectivos y respuesta | Trazabilidad |
| :--- | :---: | :--- | :---: | :---: | :--- | :--- | :--- |
| **THR-04** | `TB-01`, `TB-03` | **Corrupción de biblioteca o archivos privados por cierre abrupto:** Pérdida de batería, *kill* del SO o espacio insuficiente durante importación de stems, guardado de mezcla, eliminación de canción o purga de cuarentena deja archivos huérfanos o BD inconsistente. | `ACT-04` | 3×4 (**P1**) | Importación y eliminación coordinadas mediante journal persistente `persistence_ops` (Room configurado obligatoriamente en `journal_mode = WAL` + `synchronous = FULL (2)` + `foreign_keys = ON` efectivos en **todas las conexiones actuales y futuras** del pool vía `SupportSQLiteOpenHelper.Factory` con `OpenParams`/`onConfigure` o `SQLiteDriver` por conexión, prohibiendo depender solo de `onOpen` o de `NORMAL` en WAL, `N-13`; más protocolo POSIX `fsync` de archivos y `fsyncDir` de directorios padre de origen/destino tras cada renombre y eliminación frente a corte de energía, `N-10`; rollback pre-commit sin promover `PENDING`/`ROLLBACK_REQUIRED` a `COMMITTED`, roll-forward solo tras `COMMITTED`, cuarentena durable `filesDir/quarantine/` + `quarantine_entries` con purga recuperable en 3 pasos `OPEN` → `PURGING` → `PURGED` y cierre `QUARANTINE_RESOLVED`, `N-11`); guardado atómico de configuración por canción serializado y con CAS optimista (`configVersion`). | Recuperación determinista al arranque antes de exponer Biblioteca (`API-13`), verificación efectiva de `WAL`/`FULL`/`FK ON` en todas las conexiones reales del pool (`TST-API-13-SQLITE-DURABILITY`), verificación de barreras POSIX / inyección de corte de energía y reinicio abrupto en Redmi 10 eMMC (además de `kill -9`), reconciliación de cuarentena persistida entre reinicios (incluida purga `PURGING` interrumpida), verificación de existencia e integridad de WAV privados antes de pasar a `READY` (`RF-07`) y aislamiento del fallo en estado `SONG_ERROR` sin bloquear el resto del setlist ni corromper la biblioteca. | `RF-05`, `RF-07`, `RF-12`, `RF-28`, `ERR-06`, `RNF-12`, `AC-01`, `AC-02` |
| **THR-05** | `TB-01` | **Alteración o pérdida de archivos originales externos:** El usuario mueve, edita o borra los WAV en su carpeta externa tras importarlos, o el proceso de downmix modifica inadvertidamente el archivo fuente. | `ACT-04` | 4×3 (**P1**) | Apertura de fuentes externas exclusivamente en modo solo lectura vía SAF; copia normalizada a mono (`0.5*(L+R)` en `float32`/`float64` con *clamping*) en almacenamiento privado interno. | Verificación en pruebas de aceptación de que el archivo externo original permanece inalterado y que su eliminación posterior no afecta la reproducción en biblioteca. | `RF-04`, `RF-05`, `RF-06`, `OD-06`, `AC-01` |
| **THR-06** | `TB-01`, `TB-05` | **Explotación del parser WAV mediante cabeceras malformadas:** Un archivo WAV manipulado con tamaños de *chunk* negativos, desbordamiento de enteros o *offsets* fuera de rango intenta provocar *buffer overflow* o *crash* en el parser nativo/Kotlin. | `ACT-01`, `ACT-04` | 2×5 (**P1**) | Parser defensivo con aritmética segura de 64-bit sin signo, validación estricta de límites contra el tamaño físico del archivo y límite máximo de *chunks* desconocidos a omitir; aislamiento del parser fuera del hilo de audio RT. | Pruebas de *fuzzing* y casos negativos de cabeceras truncadas/corruptas; rechazo limpio con `ERR-05` sin cierre de la aplicación. | `RF-02`, `ERR-05`, `AC-01` |
| **THR-07** | `TB-04` | **Alteración accidental de ruteo, mezcla FOH o transporte durante el show:** Un toque involuntario en tarima cambia de canción durante `PLAYING`, altera envíos FOH o activa el envío de Click hacia FOH. | `ACT-02`, `ACT-05` | 4×4 (**P0**) | Bloqueo estricto de `Next`/`Previous` en estado `PLAYING` (sin transición válida); **Modo Escenario** que bloquea edición de ruteo, biblioteca, setlists y ajustes del motor; protección contra toques accidentales en `allowClickToExternalOutput` (`false` por defecto). | Indicador visual permanente de Modo Escenario activo y estado de envío de Click; validación en motor que rechaza envíos de Click a FOH mientras `allowClickToExternalOutput == false`. | `RF-18`, `RF-19`, `RF-26`, `RF-27`, `AC-03`, `AC-05`, `R-08` |
| **THR-08** | `TB-06` | **Inyección indirecta de permisos de red en el paquete *release*:** Una librería de terceros o dependencia transitiva inyecta `INTERNET` o `ACCESS_NETWORK_STATE` en el manifiesto final de Android. | `ACT-06` | 2×4 (**P2**) | Política de dependencias mínimas sin SDKs de analítica/telemetría remota; uso de `tools:node="remove"` si alguna dependencia transitiva intentara declararlos; auditoría de dependencias en compilación. | Verificación automatizada obligatoria sobre el **manifiesto final fusionado (*merged manifest*)** del APK/AAB *release* y prueba en Modo Avión con monitoreo de sockets igual a cero. | `RNF-11`, `RNF-16`, `AC-10` |
| **THR-18** | `TB-05` | **Violación de invariantes del motor o *use-after-free* en JNI:** Una condición de carrera entre comandos concurrentes de la UI y el motor C++ (o un *callback* tardío tras invalidar un handle USB en desconexión) altera el estado del motor, evade la exclusividad 1:1, supera el techo `-6 dBFS` o corrompe memoria nativa. | `ACT-02`, `ACT-03`, `ACT-05` | 3×5 (**P1**) | Validación de invariantes (exclusividad 1:1, `allowClickToExternalOutput`, techo `-6 dBFS`) tanto en capa de dominio como en el motor C++; ciclo de vida de handles USB protegido mediante contadores atómicos / *generation IDs* que descartan *callbacks* tardíos tras invalidación (`ERR-01`); compilación con sanitizadores (`ASan`/`UBSan`) en builds de verificación. | Verificación digital estricta de `0 dB` de *overshoot* sobre `-6 dBFS` *Sample Peak* ante transientes rápidos (`RF-33`, `AC-07`); pruebas de estrés de desconexión/reconexión repetida verificando ausencia de accesos a dispositivo invalidado (`AC-09`). | `RF-21`, `RF-27`, `RF-33`, `ERR-01`, `AC-07`, `AC-09` |

### 3.3 Repudiation (Falta de trazabilidad y evidencia forense)

| ID | Límite | Escenario de amenaza | Activo | P×I (Sev.) | Controles preventivos | Controles detectivos y respuesta | Trazabilidad |
| :--- | :---: | :--- | :---: | :---: | :--- | :--- | :--- |
| **THR-09** | `TB-02`, `TB-05` | **Falta de trazabilidad ante incidentes en vivo o fallos USB:** Ocurre un corte de audio, un *xrun* o una transición tardía a estado seguro y no es posible determinar si la causa fue el cable USB, Android OS o el motor C++. | `ACT-01`, `ACT-05` | 3×3 (**P2**) | Registro estructurado no bloqueante (*ring buffer* de telemetría hacia disco en hilo de baja prioridad) con marcas de tiempo monotónicas separadas para evento SO y estado seguro del motor. | Logs exportables con conteo total de *xruns* (incluidos recuperados), diferenciación de severidad (`ERR-08`), configuración activa de buffer/frecuencia y métricas de pico/GR. | `ERR-08`, `RNF-15`, `AC-08`, `AC-09` |
| **THR-10** | `TB-04` | **Uso no trazado de tamaños de buffer no certificados:** El usuario selecciona manualmente un tamaño de buffer fuera de la matriz de certificación y atribuye los *xruns* o la latencia a un defecto del producto certificado. | `ACT-01` | 3×3 (**P2**) | Etiquetado explícito en UI de configuraciones certificadas vs. no certificadas; advertencia visible obligatoria al seleccionar buffers no certificados (`RF-35`). | Registro en el log estructurado de la unidad de configuración activa (modelo, build, interfaz, tasa, buffer y bandera `isCertifiedUnit`). | `RF-35`, `RNF-07`, `RNF-13`, `RNF-15` |

### 3.4 Information Disclosure (Divulgación no autorizada / Fuga de señal)

| ID | Límite | Escenario de amenaza | Activo | P×I (Sev.) | Controles preventivos | Controles detectivos y respuesta | Trazabilidad |
| :--- | :---: | :--- | :---: | :---: | :--- | :--- | :--- |
| **THR-11** | `TB-01`, `TB-03` | **Exposición de stems propietarios o metadatos a otras apps:** Almacenar los WAV importados o la BD en almacenamiento externo compartido permitiría a otras aplicaciones leer o modificar el repertorio del músico. | `ACT-04` | 2×3 (**P2**) | Almacenamiento exclusivo en el directorio interno privado de la app (`Context.getFilesDir()` / BD privada) protegido por *sandbox* de Android; deshabilitar respaldo automático en la nube (`android:allowBackup="false"`). | Inspección del sistema de archivos y verificación de manifiesto en compilación *release* confirmando que no se escriben stems ni BD en almacenamiento compartido. | `RF-05`, `RNF-16`, `OD-06` |
| **THR-12** | `TB-05` | **Fuga sonora digital a FOH (Click Track o diafonía de software):** Un error de indexación de matriz de mezcla, estado `Solo` mal propagado o bug en `allowClickToExternalOutput` filtra el Click Track o stems de monitoreo hacia las salidas FOH. | `ACT-02` | 3×5 (**P1**) | Separación estricta de buffers por bus en el motor C++; exclusividad 1:1 de salida física (`RF-21`); `Click` bloqueado a FOH en motor por defecto (`RF-26`, `RF-27`); `Solo` volátil y confinado al bus concreto (`RF-25`); `Click` en *Solo-Safe* solo en Monitoreo. | Pruebas automatizadas de **aislamiento digital absoluto (`RNF-09` / `AC-04`, SRS `v2.13`)** ejecutadas íntegramente según el procedimiento normativo del requisito: la señal autorizada se evalúa exclusivamente en su canal propietario; en prueba impulsiva simultánea cada canal DEBE cumplir `≤ -96 dBFS` *Sample Peak* en **todas** las muestras fuera de su propia ventana de impulso autorizada, sin que las ventanas de otros buses constituyan excepciones al aislamiento; se incluyen el criterio positivo de canal propietario (`-12 dBFS ± 0.5 dB`), el escenario individual, la extracción espectral y el residuo tonal del mismo `RNF-09`; más pruebas positiva/negativa de Click (`AC-05`). | `RF-21`, `RF-25..27`, `RNF-09`, `OD-12`, `AC-04`, `AC-05`, `R-08` |
| **THR-13** | `TB-06` | **Exfiltración silenciosa de telemetría o datos locales:** Envío no autorizado de logs, nombres de canciones o métricas del dispositivo hacia servidores externos. | `ACT-06` | 1×4 (**P3**) | Ausencia total de código de red y permisos `INTERNET`/`ACCESS_NETWORK_STATE`; telemetría estrictamente local. | Auditoría de *merged manifest* y prueba de cero tráfico de red en entorno instrumentado (`RNF-11`). | `RNF-11`, `RNF-16`, `AC-10` |

### 3.5 Denial of Service (Denegación de servicio / Interrupción en vivo)

| ID | Límite | Escenario de amenaza | Activo | P×I (Sev.) | Controles preventivos | Controles detectivos y respuesta | Trazabilidad |
| :--- | :---: | :--- | :---: | :---: | :--- | :--- | :--- |
| **THR-14** | `TB-02` | **Desconexión USB o caída de alimentación en tarima:** Un tirón de cable OTG o la caída de voltaje de una interfaz *bus-powered* (UMC22) sin hub alimentado interrumpe el bus USB durante `PLAYING` o `LOADING`. | `ACT-01`, `ACT-05` | 4×5 (**P0**) | Guía operativa de hub USB-C con *Power Delivery* / alimentación externa; gestión asíncrona y segura de cancelación de operaciones USB y buffers pendientes. | Detección de desconexión USB/pérdida de alimentación con entrada en `SAFE_STOPPED_USB_ERROR` en `≤ 50 ms` desde notificación del SO, alerta visible, log con 3 marcas de tiempo y recuperación validada manual (`ERR-01`, `ERR-02`, `ERR-03`, `AC-09`). | `ERR-01..03`, `R-04`, `AC-09` |
| **THR-15** | `TB-03`, `TB-05` | **Agotamiento de RAM o cuello de botella de I/O en eMMC:** Cargar 6 stems simultáneos (o precargar la siguiente canción sin liberar la anterior) satura los 4 GB de RAM del Redmi 10 o bloquea la lectura eMMC provocando *xruns* o *OOM crash*. | `ACT-01`, `ACT-04` | 4×4 (**P0**) | Downmix a mono en ingesta (reduce 50% el ancho de banda eMMC); streaming desde disco en hilo I/O dedicado con *ring buffers* preasignados (sin cargar canciones completas en RAM); liberación secuencial de buffers salientes antes de precargar la siguiente canción (`RF-15`). | Manejo controlado de presión de memoria (`ERR-07`) limpiando buffers parciales hacia `SONG_ERROR` sin *crash*; pruebas de estabilidad de 1 hora (`RNF-07`, `0 xruns`) con registro observacional de CPU, RAM y temperatura (`RNF-08`). | `RF-15`, `ERR-07`, `RNF-07`, `RNF-08`, `R-05`, `AC-08` |
| **THR-16** | `TB-03` | **Terminación o estrangulamiento del proceso por Android API 34/35+ o MIUI/HyperOS:** Al apagar la pantalla o pasar a segundo plano, el SO restringe el micrófono/CPU o cierra el proceso por ahorro agresivo de batería. | `ACT-01`, `ACT-07` | 4×5 (**P0**) | Inicio obligatorio del *Foreground Service* (`mediaPlayback` + `microphone` si aplica) **en primer plano** al abrir la sesión (`RF-36`); degradación controlada a `mediaPlayback` solo si falta `RECORD_AUDIO` (y no bloqueante si se deniega `POST_NOTIFICATIONS`); asistente previo al show para exclusión de ahorro de batería MIUI/HyperOS (`RF-37`); *wakelock* opcional en Modo Escenario. | Certificación obligatoria por matriz Android (30 min pantalla encendida + 30 min pantalla apagada en `RNF-07` / `AC-06`); alerta visible si se revoca permiso de captura (`ERR-04`) sin detener FOH. | `RF-19`, `RF-36`, `RF-37`, `ERR-04`, `RNF-07`, `RNF-13`, `OD-09`, `R-03`, `R-06` |
| **THR-17** | `TB-05` | **Inanición del hilo de audio RT o error fatal interno del motor:** Contención de *mutex*, asignaciones de memoria (`malloc`/`new`), pausas de *Garbage Collector* o fallo irrecuperable del stream de audio provocan *xruns* o bloqueo del motor con el USB aún conectado. | `ACT-01`, `ACT-05` | 3×5 (**P1**) | Arquitectura C++ estrictamente *lock-free* y *allocation-free* en el callback de audio RT; actualización atómica de parámetros (ganancias, Mute, Solo, ruteo); UI desacoplada a `≥ 30 FPS` (`≤ 33 ms`) sin bloquear el hilo de audio (`RNF-06`). | Conteo estricto de `0 xruns` totales (incluidos recuperados) con alerta visual (`ERR-08`); detección de `FATAL_AUDIO_ERR` con transición segura a `SAFE_STOPPED_AUDIO_ERROR` y recuperación controlada (`USER_CONFIRM_AUDIO_RECOVERY`) **sin exigir desconexión física USB** (`ERR-11`, `VER-ERR-11`). | `ERR-08`, `ERR-11`, `RNF-06`, `RNF-07`, `VER-ERR-11`, `AC-08` |

### 3.6 Elevation of Privilege (Elevación de privilegios)

No se identifican amenazas **Elevation of Privilege** distintas dentro del modelo de adversario del MVP (*offline*, sin cuentas remotas ni superficie de escalada a privilegios de SO). El escenario de carrera JNI / *use-after-free* / violación de invariantes del motor (**`THR-18`**) se clasifica bajo **Tampering** (alteración no autorizada del estado e integridad de memoria/ruteo), con efectos secundarios posibles de denegación de servicio ya cubiertos por `THR-14`/`THR-17`.

---

## 4. Identificación de vectores críticos (`VC`)

Los siguientes seis vectores concentran el mayor impacto operativo y de seguridad en un escenario en vivo y constituyen criterios de verificación obligatorios antes de liberar la v1.0. Agrupan amenazas y riesgos de **alta criticidad operativa** (típicamente inherentes **P0** y **P1** según la matriz `P × I` de la Sección 2) e incluyen, cuando resulta relevante para la cadena de fallo, riesgos **P2** relacionados (p. ej. `R-08` en `VC-04`, `R-07` en `VC-05`). La etiqueta `VC` denota criticidad de verificación de producto, no una prioridad matemática distinta de `P0–P3`.

| ID | Vector crítico | Amenazas / Riesgos | Cadena de fallo sin control | Controles clave adoptados | Evidencia obligatoria |
| :---: | :--- | :---: | :--- | :--- | :--- |
| **VC-01** | **Incompatibilidad multicanal USB en Android (`UMC404HD`)** *(condicionado a `OD-01`)* | `R-01`, `OD-01` | El subconjunto de soporte USB Audio host/framework en Android (y HAL OEM) expone solo 2 canales → imposibilidad de 4 salidas independientes o latencia `> 12 ms`. | *Spike* técnico obligatorio en Redmi 10 real + UMC404HD evaluando acceso nativo USB Audio isócrono (`fd` de `UsbManager` / `usbdevfs`: interfaces/alternate settings, relojes/feedback, *full-duplex* y cancelación de URBs) vs. Oboe/AAudio antes de congelar arquitectura de 4 salidas. | Acta de cierre de `OD-01` + `AC-06` + `AC-08` + `AC-11`. |
| **VC-02** | **Desconexión USB o caída de voltaje con desvío al altavoz interno** | `THR-03`, `THR-14`, `THR-18`, `R-04` | Cable OTG suelto o caída de bus → Android desvía el Click/stems al altavoz del celular o *crash* nativo por handle invalidado. | Detención y descarte de buffers, invalidación atómica de handle con descarte de *callbacks* tardíos, no-fallback al altavoz interno, estado `SAFE_STOPPED_USB_ERROR` en `≤ 50 ms`, hub USB-C PD recomendado. | `AC-09` (video + log con 3 marcas de tiempo separadas). |
| **VC-03** | **Corte de audio en segundo plano / pantalla apagada (Android 14/15+ y MIUI/HyperOS)** | `THR-16`, `R-03`, `R-06` | Pantalla se apaga → MIUI mata el proceso o Android bloquea `microphone` en segundo plano → corte total del show. | *Foreground Service* iniciado obligatoriamente en primer plano (`mediaPlayback` + `microphone`), degradación controlada si falta `RECORD_AUDIO`, guía de exclusión de batería, matriz de certificación por API/build. | `AC-06` y `AC-08` (30 min pantalla encendida + 30 min apagada, `0 xruns`). |
| **VC-04** | **Fuga de Click Track o cruce digital hacia FOH** | `THR-07`, `THR-12`, `R-08` | Error de ruteo, toque accidental o propagación de `Solo` envía el metrónomo a la consola principal del evento. | Click bloqueado a FOH por defecto en motor (`allowClickToExternalOutput = false`), exclusividad 1:1, `Solo` volátil por bus, Modo Escenario con bloqueo de ruteo. | `AC-04` (`RNF-09`: `≤ -96 dBFS` *Sample Peak* individual y simultáneo) + `AC-05` (casos negativo y positivo). |
| **VC-05** | **Saturación digital / *overshoot* o latencia excesiva en monitoreo** | `THR-17`, `THR-18`, `R-02`, `R-07` | Suma de 6 stems con transientes rápidos genera *clipping* digital severo o la cadena DSP dispara la latencia sobre `12 ms`. | Auto-Trim (solo atenuación) + Peak Limiter estricto `-6 dBFS` *Sample Peak* (`0 dB` *overshoot*) en todas las salidas + motor C++ *lock-free* acotado a `≤ 12 ms` *round-trip*. | `AC-07` (volcado digital `≤ -6 dBFS` + *loopback* externo) + `AC-11` (bucle físico `≤ 12 ms`). |
| **VC-06** | **Agotamiento de RAM / cuello de botella eMMC o fallo fatal del motor** | `THR-15`, `THR-17`, `R-05` | Precarga simultánea de 2 canciones o lectura lenta de 6 WAV estéreo produce *xruns*, *OOM* o bloqueo del motor con USB conectado. | Downmix mono en ingesta, streaming con *ring buffers* preasignados, liberación secuencial antes de precargar siguiente canción (`RF-15`), recuperación `SAFE_STOPPED_AUDIO_ERROR` sin desconectar USB (`ERR-11`). | `AC-08` (`RNF-07`: 4 corridas de 1 h, `0 xruns`) + `VER-ERR-11`. |

---

## 5. Catálogo consolidado de controles adoptados

### 5.1 Controles preventivos (`CTRL-P`)

| ID | Control preventivo | Amenazas / Riesgos cubiertos | Capa responsable |
| :--- | :--- | :--- | :--- |
| **CTRL-P01** | **Validación defensiva de cabeceras, máscaras y límites WAV (`AudioFormat == 1` y `WAVE_FORMAT_EXTENSIBLE` con `KSDATAFORMAT_SUBTYPE_PCM`, `18 + cbSize ≤ fmtChunkSize`, lista blanca estricta `dwChannelMask` `{0x00000000, 0x00000004}` mono / `{0x00000000, 0x00000003}` estéreo `L/R`, `16/24-bit`, `44.1/48 kHz`, `dataChunkSize > 0` y `dataChunkSize % BlockAlign == 0`)** con límites estrictos `RIFF`/archivo y aritmética segura de 64-bit antes de la copia (`N-06`, `N-12`). | `THR-02`, `THR-06`, `R-09` | Ingesta / Dominio |
| **CTRL-P02** | **Importación y eliminación con consistencia recuperable ante corte de energía (`journal_mode = WAL` + `synchronous = FULL (2)` + `foreign_keys = ON` en todas las conexiones actuales y futuras del pool Room/SQLite vía `OpenParams`/`onConfigure` o `SQLiteDriver`, verificado por `TST-API-13-SQLITE-DURABILITY`; barreras POSIX `fsync` + `fsyncDir` de directorios padre origen/destino tras cada renombre/eliminación; journal `persistence_ops` sin promover `PENDING`/`ROLLBACK_REQUIRED` a `COMMITTED`; roll-forward solo tras `COMMITTED`; cuarentena durable `filesDir/quarantine/` + `quarantine_entries` con purga recuperable `OPEN` → `PURGING` → `PURGED` y cierre `QUARANTINE_RESOLVED`, `N-10`, `N-11`, `N-13`)**, copia normalizada a mono canónico (`0.5*(L+R)` en `float32`/`float64` + *clamping*) en almacenamiento interno privado (`allowBackup="false"`), y guardado de configuración serializado + CAS (`configVersion`). | `THR-04`, `THR-05`, `THR-11`, `R-05` | Persistencia / Almacenamiento |
| **CTRL-P03** | **Motor C++ *lock-free* y *allocation-free*** en el hilo RT con Triple-Buffer *lock-free* de 3 slots (`static_assert(is_always_lock_free)`, sin reutilización de slot activo), *ring buffers* preasignados, streaming en hilo I/O dedicado y liberación secuencial de buffers entre canciones (`RF-15`). | `THR-15`, `THR-17`, `R-02`, `R-05` | Motor Nativo C++ |
| **CTRL-P04** | **Aislamiento de rutas, exclusividad 1:1 y confinamiento del Click en el motor:** Validación en dominio y en motor de propiedad única por salida física, `allowClickToExternalOutput = false` por defecto y `Solo` volátil por bus. | `THR-07`, `THR-12`, `THR-18`, `R-08` | Dominio + Motor C++ |
| **CTRL-P05** | **Cadena universal Auto-Trim + Peak Limiter (`-6 dBFS` *Sample Peak*, `0 dB` *overshoot*)** aplicada sobre cada salida física activa (FOH y Monitoreo) dentro del presupuesto `≤ 12 ms`. | `THR-18`, `R-07` | Motor Nativo C++ (DSP) |
| **CTRL-P06** | **Vinculación estricta a dispositivo USB autorizado sin fallback al altavoz interno** y gestión atómica de handles USB con *generation IDs* para descartar *callbacks* tardíos. | `THR-01`, `THR-03`, `THR-18`, `R-10` | Capa USB / JNI / C++ |
| **CTRL-P07** | **Inicio obligatorio del *Foreground Service* en primer plano** (`mediaPlayback` + `microphone` si aplica), degradación controlada ante denegación de `RECORD_AUDIO` y operación no bloqueante ante denegación de `POST_NOTIFICATIONS`. | `THR-16`, `R-03`, `R-11` | Android OS / Servicio |
| **CTRL-P08** | **Modo Escenario y bloqueo de transporte en `PLAYING`:** Bloqueo estricto de `Next`/`Previous` durante reproducción activa, bloqueo de edición en tarima y guía previa de exclusión de ahorro de batería (MIUI/HyperOS). | `THR-07`, `THR-16`, `R-06`, `R-08` | UI / Presentación |
| **CTRL-P09** | **Aislamiento *offline* en compilación:** Cero dependencias de red/telemetría remota y exclusión explícita de `INTERNET` y `ACCESS_NETWORK_STATE`. | `THR-08`, `THR-13`, `R-12` | Build / DevSecOps |

### 5.2 Controles detectivos (`CTRL-D`)

| ID | Control detectivo | Amenazas / Riesgos cubiertos | Mecanismo verificable |
| :--- | :--- | :--- | :--- |
| **CTRL-D01** | **Telemetría estructurada del motor y contador total de *xruns*:** Registro no bloqueante de *xruns* (incluidos recuperados), picos/GR por salida, unidad de configuración activa y advertencia visual discreta. | `THR-09`, `THR-10`, `THR-17` | `RNF-15`, `ERR-08`, `AC-08` |
| **CTRL-D02** | **Medición de tres marcas de tiempo en desconexión USB** (desconexión física, notificación SO, entrada en estado seguro `≤ 50 ms`) y verificación de ausencia de accesos a handles invalidados. | `THR-03`, `THR-09`, `THR-14`, `THR-18` | `ERR-01`, `AC-09` |
| **CTRL-D03** | **Verificación de integridad de stems privados previa a `READY`:** Comprobación de existencia y cabecera WAV al cargar canción (`LOADING`), aislando fallos en `SONG_ERROR`. | `THR-04`, `THR-06` | `RF-07`, `ERR-06` |
| **CTRL-D04** | **Pruebas automatizadas de aislamiento digital (`RNF-09`, SRS `v2.13`) y techo digital (`AC-07`):** Volcados digitales antes de USB verificando aislamiento `≤ -96 dBFS` *Sample Peak* fuera de la señal/ventana autorizada del canal bajo evaluación (escenario individual y simultáneo; las ventanas de otros buses no exceptúan el aislamiento; procedimiento íntegro de `RNF-09` SRS `v2.13`) y `≤ -6 dBFS` *Sample Peak* (`0 dB` *overshoot*). | `THR-12`, `THR-18` | `RNF-09`, `AC-04`, `AC-07` |
| **CTRL-D05** | **Auditoría de *merged manifest* y prueba en Modo Avión:** Comprobación automatizada de ausencia de permisos de red en APK/AAB *release* y monitoreo de tráfico igual a cero. | `THR-08`, `THR-13`, `R-12` | `RNF-11`, `AC-10` |
| **CTRL-D06** | **Pruebas de estabilidad y latencia por unidad de certificación:** 4 corridas independientes de 1 hora (`0 xruns`, 30 min pantalla encendida + 30 min apagada) + bucle físico `≤ 12 ms` + métricas observacionales de CPU/RAM/temperatura. | `THR-15`, `THR-16`, `THR-17`, `R-01`, `R-02`, `R-05` | `RNF-01`, `RNF-07`, `RNF-08`, `AC-08`, `AC-11` |

### 5.3 Controles de recuperación y respuesta (`CTRL-R`)

| ID | Control de recuperación | Evento disparador | Comportamiento garantizado |
| :--- | :--- | :--- | :--- |
| **CTRL-R01** | **Estado seguro USB (`SAFE_STOPPED_USB_ERROR`) y restauración validada:** Detención/invalidación en `≤ 50 ms`, alerta visible, re-enumeración al reconectar, confirmación manual obligatoria (`USER_CONFIRM_RESTORE`), reinicio de `Solo` y retorno vía `LOADING` → `READY` (nunca auto-reproducción). | Desconexión USB / pérdida de alimentación (`ERR-01`, `ERR-02`, `ERR-03`) | Cero ruido por altavoz interno; validación de hardware antes de habilitar reproducción. |
| **CTRL-R02** | **Estado seguro de motor (`SAFE_STOPPED_AUDIO_ERROR`) con reinicialización en caliente:** Detención segura y diagnóstico visible permitiendo `USER_CONFIRM_AUDIO_RECOVERY` → `LOADING` → `READY` **sin exigir desconexión física del cable USB**. | Error fatal interno del stream/motor con USB conectado (`ERR-11`) | Recuperación rápida en tarima sin manipulación física de cables (`VER-ERR-11`). |
| **CTRL-R03** | **Degradación controlada ante pérdida de `RECORD_AUDIO`:** Silenciamiento del canal de entrada lógico sin cerrar la app ni detener la reproducción FOH, continuando con `mediaPlayback` y guía de recuperación de permiso. | Denegación o revocación de captura (`RF-36`, `ERR-04`) | El show continúa sin interrupción para el público (FOH). |
| **CTRL-R04** | **Aislamiento de fallos por canción (`SONG_ERROR`) y manejo de RAM (`ERR-07`):** Limpieza de buffers parciales sin *crash*, permitiendo seleccionar inmediatamente otras canciones del setlist. | Stem corrupto/faltante o memoria insuficiente (`ERR-06`, `ERR-07`) | Continuidad del repertorio restante durante el evento. |

---

## 6. Registro ampliado de riesgos técnicos y operativos (`R-01..R-12`)

*(Integra íntegramente `R-01..R-08` del Project Charter `v1.12` —ya alineados estrictamente con la matriz `P × I` de §2.3— y añade los riesgos técnicos derivados `R-09..R-12`).*

### 6.1 Valoración inherente y residual estimado

Los valores residuales de esta sección son **estimaciones de diseño** (controles definidos, evidencia aún no ejecutada o no citada). Un residual solo pasa a **verificado** cuando exista evidencia con identificador/resultado, o a **aceptado** mediante decisión formal de la autoridad de la Sección 6.2.

| ID | Riesgo | Origen | Inherente (`P×I`) | Controles previstos | Residual estimado (`P×I`) | Estado |
| :--- | :--- | :---: | :---: | :--- | :---: | :--- |
| **R-01** | **Limitación del subconjunto de soporte USB Audio host/framework en Android impidiendo 4 salidas independientes en UMC404HD.** | Charter `v1.12` | 4×5 (**P0**) | *Spike* técnico obligatorio `OD-01` en Redmi 10 real + UMC404HD (acceso nativo USB isócrono vía `fd`/`usbdevfs` vs. Oboe/AAudio). | **Pendiente** (sin recalcular hasta acta `OD-01`) | **Abierto — Gate `OD-01`** |
| **R-02** | **Latencia *round-trip* de monitoreo superior a `12 ms`** en Redmi 10. | Charter `v1.12` | 3×4 (**P1**) | `CTRL-P03`, `CTRL-P05`, `CTRL-D06` (medición por bucle físico `AC-11`). | 2×3 (**P2**) *estimado* | Mitigación definida — aceptación pendiente de evidencia |
| **R-03** | **Restricciones de *Foreground Service*, permisos (`FOREGROUND_SERVICE_*`), *Audio Focus* y audio en segundo plano en Android 14/15+ (`targetSdk 35`).** | Charter `v1.12` | 3×4 (**P1**) | `CTRL-P07`, `CTRL-D06`, `CTRL-R03`, matriz de certificación por API/build (`RNF-13`). | 2×4 (**P2**) *estimado* | Mitigación definida — aceptación pendiente de evidencia |
| **R-04** | **Drenaje de batería o caída de voltaje en interfaces *bus-powered* (UMC22).** | Charter `v1.12` | 4×4 (**P0**) | Hub USB-C PD / alimentación externa + `CTRL-P06`, `CTRL-D02`, `CTRL-R01`. | 2×4 (**P2**) *estimado* | Mitigación definida — aceptación pendiente de evidencia |
| **R-05** | **Cuello de botella de lectura eMMC o presión de RAM** con 6 stems WAV simultáneos. | Charter `v1.12` | 3×4 (**P1**) | `CTRL-P02` (downmix mono), `CTRL-P03` (*ring buffers*, liberación secuencial), `CTRL-R04`. | 2×3 (**P2**) *estimado* | Mitigación definida — aceptación pendiente de evidencia |
| **R-06** | **Cierre del proceso por gestión agresiva de batería (MIUI/HyperOS).** | Charter `v1.12` | 3×4 (**P1**) | `CTRL-P07`, `CTRL-P08` (asistente de exclusión previo al show), `CTRL-D06`. | 2×4 (**P2**) *estimado* | Mitigación definida — aceptación pendiente de evidencia |
| **R-07** | **Bombeo audible, *overshoot* en transientes o latencia excesiva en Auto-Trim + Limiter.** | Charter `v1.12` | 3×3 (**P2**) | `CTRL-P05`, `CTRL-D04` (`AC-07`: `0 dB` *overshoot* digital y evaluación auditiva). | 1×3 (**P3**) *estimado* | Mitigación definida — aceptación pendiente de evidencia |
| **R-08** | **Fuga accidental de Click Track a FOH o ruteo erróneo en vivo.** | Charter `v1.12` | 2×4 (**P2**) | `CTRL-P04`, `CTRL-P08`, `CTRL-D04` (`RNF-09` SRS `v2.13` y `AC-05`). | 1×4 (**P3**) *estimado* | Mitigación definida — aceptación pendiente de evidencia |
| **R-09** | **Corrupción de memoria o *crash* al importar WAV malformados/truncados.** | Derivado (`THR-06`) | 2×5 (**P1**) | `CTRL-P01`, `CTRL-P02`, *fuzzing* de cabeceras WAV y `ASan`/`UBSan`. | 1×3 (**P3**) *estimado* | Mitigación definida — aceptación pendiente de evidencia |
| **R-10** | **Condiciones de carrera JNI o *use-after-free* en handles USB tras desconexión.** | Derivado (`THR-18`) | 3×5 (**P1**) | `CTRL-P03`, `CTRL-P06`, `CTRL-D02`, pruebas de estrés de desconexión/reconexión. | 2×3 (**P2**) *estimado* | Mitigación definida — aceptación pendiente de evidencia |
| **R-11** | **Bloqueo innecesario del show por denegación de `RECORD_AUDIO` o `POST_NOTIFICATIONS`.** | Derivado (`RF-36`) | 3×3 (**P2**) | `CTRL-P07`, `CTRL-R03` (degradación a `mediaPlayback` y aviso no bloqueante). | 1×2 (**P3**) *estimado* | Mitigación definida — aceptación pendiente de evidencia |
| **R-12** | **Inyección transitiva de permisos de red en compilación *release*.** | Derivado (`THR-08`) | 2×4 (**P2**) | `CTRL-P09`, `CTRL-D05` (inspección de *merged manifest* y prueba en Modo Avión). | 1×2 (**P3**) *estimado* | Mitigación definida — aceptación pendiente de evidencia |

#### Justificación de la estimación residual (`P×I`)

| ID | ↓ Probabilidad (control / supuesto) | ↓ Impacto (control / supuesto) | Por qué el residual estimado |
| :--- | :--- | :--- | :--- |
| **R-01** | N/A hasta resultado de `OD-01`. | N/A hasta resultado de `OD-01`. | Sin residual cuantificado: el gate permanece abierto. |
| **R-02** | `CTRL-P03`/`CTRL-P05` acotan el presupuesto DSP y el callback RT → P: 3→2. | Medición `AC-11` y rechazo de unidades no conformes limitan el daño no detectado → I: 4→3. | Residual 2×3 **estimado**; verificado solo con evidencia `AC-11`. |
| **R-03** | *Foreground Service* obligatorio iniciado en primer plano y matriz por API/build (`CTRL-P07`, `RNF-13`) reducen la probabilidad de interrupción en segundo plano → P: 3→2. | Sin reducción en el escenario gobernante (**I se mantiene en 4**): si Android termina el proceso o interrumpe el *Foreground Service*, el corte de audio sigue siendo mayor (`I = 4`). La degradación controlada de `RECORD_AUDIO` (`CTRL-R03`, `RF-36`/`ERR-04`) solo acota la pérdida de captura manteniendo FOH operativo (escenario separado en `R-11`), pero no reduce el impacto de terminación del servicio. | Residual **2×4 (P2)** *estimado*, gobernado por el peor caso de interrupción del servicio; verificado con `AC-06`/`AC-08`. |
| **R-04** | Guía de hub USB-C PD + alimentación externa reduce la frecuencia de caídas de bus → P: 4→2. | Si ocurre la caída, el show se interrumpe; `CTRL-R01`/`CTRL-P06` evitan desvío al altavoz pero no eliminan el corte → I se mantiene en 4. | Residual 2×4 **estimado**; no aceptado hasta `AC-09` + guía publicada. |
| **R-05** | Downmix mono + *ring buffers* y liberación secuencial (`CTRL-P02`/`CTRL-P03`) reducen presión eMMC/RAM → P: 3→2. | Aislamiento por canción (`CTRL-R04`) limita el blast radius a una pista → I: 4→3. | Residual 2×3 **estimado**; verificado con `RNF-07`/`RNF-08`. |
| **R-06** | FG Service + asistente de exclusión MIUI/HyperOS (`CTRL-P07`/`CTRL-P08`) bajan la probabilidad de *kill* → P: 3→2. | Si el OEM mata el proceso pese a la guía, el impacto de corte permanece alto → I se mantiene en 4. | Residual 2×4 **estimado**; no aceptado hasta evidencia `AC-06`/`AC-08` + asistente verificado. |
| **R-07** | Peak Limiter/Auto-Trim con techo estricto (`CTRL-P05`) hacen improbable el *overshoot* digital → P: 3→1. | Un residual de bombeo/artefacto sigue siendo degradación audible acotada → I: 3. | Residual 1×3 **estimado**; verificado con `AC-07`. |
| **R-08** | Defaults de motor (`allowClickToExternalOutput = false`), exclusividad 1:1, Modo Escenario y verificación `RNF-09`/`AC-05` (`CTRL-P04`/`CTRL-P08`/`CTRL-D04`) hacen remota la fuga accidental → P: 2→1. | Sin reducción (**I se mantiene en 4**): los controles adoptados disminuyen la probabilidad de fuga, pero si el Click llegara efectivamente a FOH durante una presentación en vivo, las consecuencias operativas seguirían siendo mayores (`I = 4`). | Residual **1×4 (P3)** *estimado*; no aceptado hasta evidencia `AC-04`/`AC-05`. |
| **R-09** | Parser defensivo + *fuzzing*/sanitizers (`CTRL-P01`) reducen explotabilidad → P: 2→1. | Importación transaccional (`CTRL-P02`) evita corrupción global de biblioteca → I: 5→3. | Residual 1×3 **estimado**; no aceptado hasta casos `ERR-05` + *fuzzing* citados. |
| **R-10** | *Generation IDs* / handles atómicos y motor *lock-free* (`CTRL-P03`/`CTRL-P06`) reducen carreras → P: 3→2. | Estado seguro USB y descarte de *callbacks* tardíos (`CTRL-D02`/`CTRL-R01`) acotan el daño → I: 5→3. | Residual 2×3 **estimado**; verificado con estrés `AC-09`. |
| **R-11** | Política no bloqueante de permisos (`CTRL-P07`) hace improbable detener el show por denegación → P: 3→1. | FOH continúa con captura degradada (`CTRL-R03`) → I: 3→2. | Residual 1×2 **estimado**; no aceptado hasta verificación `RF-36`/`ERR-04`. |
| **R-12** | Política de dependencias mínimas (`CTRL-P09`) reduce inyección transitiva → P: 2→1. | Gate de *merged manifest* + Modo Avión (`CTRL-D05`) detecta/bloquea el fallo antes de release → I: 4→2. | Residual 1×2 **estimado**; no aceptado hasta evidencia CI/`RNF-11` por *release*. |

### 6.2 Gobernanza, propietario y aceptación del residual

| ID | Tratamiento | Propietario | Autoridad de aceptación del residual | Condición objetiva de cierre | Evidencia / decisión registrada | Frecuencia de revisión | Estado de aceptación |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| **R-01** | **Mitigar / condicionar alcance** | Ingeniería de Audio / Arquitectura | Product Owner + Líder técnico de audio | Acta de cierre de `OD-01` (viable o cambio formal de alcance); no declarar 4 salidas certificadas antes. | *Pendiente* — sin acta `OD-01` | Cada hito del *spike* `OD-01` y al cerrar el gate | **No aceptado** mientras `OD-01` esté abierto |
| **R-02** | **Mitigar** | Ingeniería de Audio | Product Owner | `AC-11` cumplido (`≤ 12 ms` *round-trip*) en unidades certificadas UMC22; UMC404HD si `OD-01` cierra viable. | *Pendiente* — sin ID de evidencia | Tras cada corrida de certificación de latencia | Mitigación definida — aceptación pendiente de evidencia |
| **R-03** | **Mitigar** | Ingeniería Android | Product Owner | `AC-06`/`AC-08` con 30 min pantalla apagada y `0 xruns` en matriz certificada. | *Pendiente* — sin ID de evidencia | Por build/API añadida a la matriz | Mitigación definida — aceptación pendiente de evidencia |
| **R-04** | **Mitigar + transferir (operación)** | Ingeniería Android + Operación en vivo | Product Owner | `AC-09` (`≤ 50 ms` a estado seguro, 0 desvíos) + guía documentada de hub USB-C PD. | *Pendiente* — sin ID de evidencia ni decisión formal | Tras pruebas `AC-09` y revisión de guía operativa | Mitigación definida — aceptación pendiente de evidencia |
| **R-05** | **Mitigar** | Ingeniería de Audio | Líder técnico de audio | `RNF-07`/`RNF-08` con `0 xruns` y telemetría de RAM/CPU/temperatura registrada. | *Pendiente* — sin ID de evidencia | Tras cada batería `RNF-07` | Mitigación definida — aceptación pendiente de evidencia |
| **R-06** | **Mitigar + transferir (usuario)** | Ingeniería Android + UX | Product Owner | Asistente de exclusión verificado + `AC-06`/`AC-08` en dispositivo de referencia. | *Pendiente* — sin ID de evidencia ni decisión formal | Por OEM/build certificado | Mitigación definida — aceptación pendiente de evidencia |
| **R-07** | **Mitigar** | Ingeniería de Audio | Líder técnico de audio | `AC-07`: techo `-6 dBFS`, `0 dB` *overshoot*, sin bombeo inaceptable en evaluación auditiva. | *Pendiente* — sin ID de evidencia | Tras validación DSP por build de motor | Mitigación definida — aceptación pendiente de evidencia |
| **R-08** | **Mitigar** | Ingeniería de Audio | Product Owner | `AC-04`/`RNF-09` (SRS `v2.13`) + `AC-05` casos negativo/positivo de Click. | *Pendiente* — sin ID de evidencia ni decisión formal | Tras suite de aislamiento digital | Mitigación definida — aceptación pendiente de evidencia |
| **R-09** | **Mitigar** | Ingeniería de Plataforma | Líder técnico de audio | Casos `ERR-05` + *fuzzing* sin *crash*; importación transaccional verificada. | *Pendiente* — sin ID de evidencia ni decisión formal | Por release candidate | Mitigación definida — aceptación pendiente de evidencia |
| **R-10** | **Mitigar** | Ingeniería de Audio / JNI | Líder técnico de audio | `AC-09` con estrés de desconexión/reconexión y 0 accesos a handle invalidado. | *Pendiente* — sin ID de evidencia | Tras batería de estrés USB | Mitigación definida — aceptación pendiente de evidencia |
| **R-11** | **Mitigar** | Ingeniería Android | Product Owner | `RF-36`/`ERR-04`: FOH continúa; captura degradada con aviso no bloqueante. | *Pendiente* — sin ID de evidencia ni decisión formal | Por matriz de permisos/API | Mitigación definida — aceptación pendiente de evidencia |
| **R-12** | **Mitigar** | DevSecOps / Build | Product Owner | *Merged manifest* sin `INTERNET`/`ACCESS_NETWORK_STATE` + prueba Modo Avión (`RNF-11`). | *Pendiente* — sin ID de evidencia ni decisión formal | Cada *release* / pipeline CI | Mitigación definida — aceptación pendiente de evidencia |

Regla de aceptación: un residual **P2/P3** solo puede marcarse **aceptado** cuando (a) exista **evidencia citable** (identificador de prueba/resultados) que cumpla la condición de cierre, o (b) exista una **decisión formal** de la autoridad indicada con justificación explícita de aceptación sin esperar esa evidencia. Mientras solo exista mitigación definida, el estado DEBE ser **Mitigación definida — aceptación pendiente de evidencia**. Un residual **P0/P1**, o **pendiente** por gate (`R-01`), **no** se acepta para certificación de la funcionalidad afectada.

---

## 7. Condicionamiento a `OD-01` y riesgos fuera del control del software

### 7.1 Gobernanza de riesgos condicionados a `OD-01`
Mientras **`OD-01`** permanezca abierto, todos los vectores, controles y pruebas correspondientes a **4 salidas independientes en `UMC404HD`** (`VC-01`, corridas 3–4 de `RNF-07`, topología 4 salidas de `RNF-09`) se mantienen **condicionados a la demostración experimental en el Redmi 10 real**. Los controles y mitigaciones de **`UMC22` (2 salidas)** no quedan bloqueados por el *spike* de 4 canales.

### 7.2 Riesgos residuales y factores fuera del control del software
1. **Estructura de ganancia y diafonía analógica externa:** Conforme a `OD-12` (Charter `v1.12`), la saturación en etapas analógicas externas (preamps, consola, audífonos) y la diafonía analógica propia de la interfaz USB quedan fuera del alcance normativo del software.
2. **Fallos físicos sin redundancia:** Rotura de cable OTG, fallo de alimentación eléctrica de tarima o daño físico de la interfaz solo pueden mitigarse mediante transición segura (`CTRL-R01`) y buenas prácticas de hardware redundante del músico.
3. **Acceso físico con privilegios *root* al dispositivo:** Un atacante con acceso físico y privilegios *root* en Android podría extraer archivos del almacenamiento privado de la app; la amenaza se considera fuera del modelo de adversario de una herramienta de reproducción local *offline* sin DRM.

---

## 8. Matriz de trazabilidad de seguridad y riesgos

| Bloque de amenazas / riesgos | Charter (`01` v1.12) | SRS (`02` v2.13) | Documentos derivados responsables |
| :--- | :---: | :---: | :--- |
| **USB multicanal, desconexión y handles (`THR-01`, `THR-03`, `THR-14`, `THR-18`, `R-01`, `R-04`, `R-10`)** | `OD-01`, `AC-06`, `AC-09`, `R-01`, `R-04` | `RF-35`, `RF-37`, `ERR-01..03`, `INT-02`, `INT-03` | `03-arquitectura.md` (`v1.9`), `05-contratos-api.md` (`v1.20`), `07-backlog.md` (`v1.3`) |
| **Ingesta WAV, parser y persistencia (`THR-02`, `THR-04`, `THR-05`, `THR-06`, `THR-11`, `R-09`)** | `OD-06`, `OD-07`, `AC-01`, `AC-02` | `DAT-01..06`, `RF-01..07`, `RF-12`, `ERR-05`, `ERR-06`, `RNF-12`, `RNF-16` | `03-arquitectura.md` (`v1.9`), `05-contratos-api.md` (`v1.20`), `07-backlog.md` (`v1.3`) |
| **Aislamiento digital, Click y Modo Escenario (`THR-07`, `THR-12`, `R-08`)** | `OD-02`, `OD-12`, `AC-03`, `AC-04`, `AC-05`, `R-08` | `RF-18`, `RF-19`, `RF-21`, `RF-25..27`, `RNF-09` | `03-arquitectura.md` (`v1.9`), `05-contratos-api.md` (`v1.20`), `06-wireframes-ui-ux.md` (`v1.16`) |
| **Motor RT, protección DSP, RAM y latencia (`THR-15`, `THR-17`, `THR-18`, `R-02`, `R-05`, `R-07`)** | `OD-03`, `OD-04`, `OD-10`, `OD-11`, `AC-07`, `AC-08`, `AC-11` | `RF-15`, `RF-31..34`, `ERR-07`, `ERR-08`, `ERR-11`, `RNF-01..08`, `RNF-10` | `03-arquitectura.md` (`v1.9`), `05-contratos-api.md` (`v1.20`), `07-backlog.md` (`v1.3`) |
| **Android OS, Foreground Service y MIUI/HyperOS (`THR-16`, `R-03`, `R-06`, `R-11`)** | `OD-09`, `AC-06`, `AC-08`, `R-03`, `R-06` | `RF-36`, `RF-37`, `ERR-04`, `ERR-09`, `RNF-13`, `INT-03` | `03-arquitectura.md` (`v1.9`), `06-wireframes-ui-ux.md` (`v1.16`), `07-backlog.md` (`v1.3`) |
| **Trazabilidad, buffers y operación *offline* (`THR-08`, `THR-09`, `THR-10`, `THR-13`, `R-12`)** | `AC-08`, `AC-09`, `AC-10` | `RF-35`, `RNF-11`, `RNF-15`, `RNF-16` | `03-arquitectura.md` (`v1.9`), `05-contratos-api.md` (`v1.20`), `07-backlog.md` (`v1.3`) |

---

## 9. Control de aprobación e historial de cambios

### 9.1 Registro de aprobación formal

| Versión | Estado | Rol aprobador | Aprobador (Nombre / ID) | Fecha de aprobación | ID de decisión / Acta | Commit Git |
| :---: | :--- | :--- | :--- | :---: | :--- | :--- |
| `1.8` | **Aprobada — Línea base congelada** | Product Owner | Fernan Fortich (Product Owner — `BTL-MP-001`) | 2026-12-13 | `DEC-BL-BTL-MP-001-20261213` | `a18c765` · tag `docs-baseline-v1.0` |

### 9.2 Historial de cambios

| Versión | Fecha | Autor | Descripción |
| :---: | :---: | :--- | :--- |
| `1.4` | 2026-12-12 | Equipo de Ingeniería / Arquitectura y Seguridad | Versión base previa al QA documental general. |
| `1.5` | 2026-12-13 | Equipo de Ingeniería / Arquitectura y Seguridad | Correcciones del QA general (`QA-01`, `QA-03`, `QA-07`, `QA-08`, `QA-09`, `QA-10`, `QA-11`, `QA-12`, `QA-13`, `QA-14`): actualización de `THR-02`/`CTRL-P01` para aceptar `WAVE_FORMAT_EXTENSIBLE` PCM; alineación de `THR-04`/`CTRL-P02` con journal `persistence_ops` y CAS `configVersion`; actualización de `CTRL-P03` a Triple-Buffer de 3 slots; corrección de atribución UAC1/Android en `VC-01`/`R-01`; sincronización de referencias y registro auditable de aprobación pendiente. |
| `1.6` | 2026-12-13 | Equipo de Ingeniería / Arquitectura y Seguridad | Cierre de `QA-09` y hallazgos `N-01`, `N-02`, `N-04`, `N-06`: sustitución de *wait-free* por garantía *lock-free* con `static_assert(is_always_lock_free)` en `CTRL-P03`; cuarentena durable `filesDir/quarantine/` + `quarantine_entries` y prohibición de promover `PENDING`/`ROLLBACK_REQUIRED` a `COMMITTED` en `THR-04`/`CTRL-P02`; validaciones de límites `18 + cbSize ≤ fmtChunkSize`, `dataChunkSize > 0` y `dataChunkSize % BlockAlign == 0` en `THR-02`/`CTRL-P01`; sincronización de versiones del paquete. |
| `1.7` | 2026-12-13 | Equipo de Ingeniería / Arquitectura y Seguridad | Resolución de `N-10`, `N-11` y `N-12`: barreras POSIX `fsyncDir` de directorios origen/destino tras renombres/borrados + `PRAGMA synchronous = FULL` + pruebas de corte de energía y reinicio abrupto en Redmi 10 eMMC y purga recuperable de cuarentena (`PURGING` → `PURGED` / `QUARANTINE_RESOLVED`) en `THR-04`/`CTRL-P02`; lista blanca estricta de `dwChannelMask` compatible con mono y estéreo `L/R` en `THR-02`/`CTRL-P01`; sincronización de versiones del paquete. |
| `1.8` | 2026-12-13 | Equipo de Ingeniería / Arquitectura y Seguridad | Cierre de `N-13` y completitud de `N-10`: configuración obligatoria `journal_mode = WAL` + `synchronous = FULL (2)` + `foreign_keys = ON` aplicada a todas las conexiones actuales y futuras del pool Room/SQLite (`OpenParams`/`onConfigure` o `SQLiteDriver`) y verificación efectiva `TST-API-13-SQLITE-DURABILITY` en `THR-04`/`CTRL-P02`; sincronización de versiones del paquete. |
