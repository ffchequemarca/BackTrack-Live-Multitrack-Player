# Documento de Visión y Alcance (Project Charter)

| Campo | Valor |
| :--- | :--- |
| **Project ID** | `BTL-MP-001` |
| **Proyecto** | BackTrack Live Multitrack Player *(nombre provisional)* |
| **Documento** | `01-vision-y-alcance.md` — Documento Rector |
| **Versión** | `1.12` |
| **Estado de revisión** | Verificado por QA (`QA-01`..`QA-14` y `N-01`..`N-13` cerrados) |
| **Estado de aprobación** | **Aprobada formalmente — Línea base congelada** (`DEC-BL-BTL-MP-001-20261213`, `2026-12-13`, ver §11) |
| **Estado de viabilidad** | `OD-01` abierto — gate técnico obligatorio |
| **Estado de certificación UMC404HD** | Pendiente de resultados de `OD-01` |
| **Fecha** | 13 de diciembre de 2026 |
| **Plataforma objetivo** | Android nativo (`minSdk 30`, `targetSdk 35`, `compileSdk 35`) |
| **Responsable** | Product Owner / Equipo de Ingeniería |

---

## 1. Resumen ejecutivo, visión y objetivos

### 1.1 El problema
Los músicos que se presentan en bares, eventos privados y bodas utilizan secuencias multitrack (coros, sintetizadores, bajos, percusiones y *click track*) para mantener una producción consistente en vivo. Las alternativas actuales presentan fricciones críticas para este segmento:

- **Laptops en tarima:** Costosas, frágiles, aparatosas en cabinas o tarimas reducidas y lentas de montar.
- **Reproductores hardware dedicados:** Alto costo de entrada y poca agilidad para ajustar mezclas o cambiar el orden de un repertorio en el lugar.
- **Apps móviles genéricas:** Limitadas a salidas estéreo simples (L/R), sin ruteo multicanal independiente, sin monitoreo en tiempo real de entradas físicas y sin protección dinámica al sumar pistas.

### 1.2 Declaración de visión
**BackTrack Live Multitrack Player** es una aplicación Android ligera, portátil y 100% offline diseñada para convertir un teléfono de gama de entrada o en desuso (referencia: Xiaomi Redmi 10) en un reproductor de secuencias multitrack dedicado para vivo, conectado por USB a una interfaz de audio compacta. Ofrece ruteo mono flexible hacia múltiples buses de salida, un bus de monitoreo en tiempo real con entrada física para el músico y protección dinámica digital automática por salida, sin requerir laptops ni hardware costoso.

### 1.3 Objetivos del producto y resultados esperados
- **Portabilidad extrema:** Reducir el sistema de secuencias en tarima a un celular Android + interfaz compacta (2 o 4 salidas) + alimentación estable.
- **Reutilización de hardware:** Operar de forma confiable sobre teléfonos Android de gama de entrada que el músico ya posee, evitando inversión en dispositivos *flagship*.
- **Autonomía del músico en tarima:** Permitir que el baterista o director musical controle su propia mezcla de monitoreo (stems, click y retorno de consola) sin alterar lo que recibe el sonidista en FOH.
- **Seguridad operativa en directo:** Evitar cortes inesperados, fugas accidentales de click a FOH, salidas por el parlante interno del celular y saturación digital por suma de pistas.

---

## 2. Actores, usuarios y casos de uso

### 2.1 Actores del sistema

| Tipo | Actor | Responsabilidad / Interacción |
| :--- | :--- | :--- |
| **Primario** | **Músico / Baterista / Director musical** | Opera la app en ensayos y en vivo: dispara canciones, gestiona setlists y regula su bus de monitoreo en tiempo real. |
| **Secundario** | **Sonidista (FOH)** | Recibe las salidas físicas mono de secuencia en la consola principal y envía un retorno analógico hacia la entrada física de la interfaz del músico. No opera la app directamente, pero depende de niveles estables y ausencia de fugas de click. |
| **Secundario** | **Administrador de repertorio** *(puede coincidir con el músico)* | Prepara previamente los stems WAV sincronizados y compatibles con mono, los importa en la biblioteca y configura el ruteo y balance inicial por canción. |

### 2.2 Modelo conceptual de ruteo de audio (3 entidades y distinción de fuentes)
Toda la arquitectura de mezcla de la versión 1.0 es **estrictamente mono** y se organiza en tres entidades desacopladas, diferenciando explícitamente los dos tipos de origen de señal:

1. **Fuentes de señal (dos tipos diferenciados con reglas distintas):**
   - **1a. Canal Fuente de Stem (*Stem Source Channel*):** Representa un stem de audio WAV mono (1 a 6 por canción, incluyendo el *click track*; los archivos estéreo se convierten a mono mediante suma `0.5 * (L + R)` durante la ingesta). Posee cascada de ganancia en dos etapas (**Nivel de Canal Fuente** en dB + **Nivel de envío por bus** en dB), **Mute de fuente** (global FOH + Monitor), **Mute de envío en Monitoreo** (solo Monitor), **Mute de Click** (independiente cuando corresponde al *click track*) y **Solo** volátil por bus. Puede alimentar simultáneamente Buses FOH y Bus de Monitoreo *(el click track permanece bloqueado a FOH por defecto)*.
   - **1b. Canal de Entrada Lógica (*Logical Input Channel*):** Representa la única **entrada física mono** seleccionada en la interfaz USB para monitoreo en tiempo real (retorno de consola). **No** sigue las reglas de un Canal Fuente de Stem: **no** puede enviarse a Buses FOH, **no** participa en cascada de dos etapas ni posee Mute de fuente global; dispone únicamente de su propia **ganancia digital en dB (`inputGainDb`, `-∞` a `+6 dB`)** y **`Mute Input` (`inputMuted`)** con alcance exclusivo sobre el **Bus de Monitoreo**.
2. **Bus de Salida (Output Bus / FOH):** Destino de mezcla mono asociado 1:1 a una salida física de la interfaz. Puede recibir uno o varios **Canales Fuente de Stem** simultáneamente, cada uno con su nivel de envío independiente en dB. Nunca recibe el Canal de Entrada Lógica en v1.0.
3. **Bus de Monitoreo (Monitor Submix Bus):** Bus de mezcla mono independiente destinado al músico, asociado 1:1 a una salida física disponible. Recibe envíos paralelos e independientes de todos los **Canales Fuente de Stem** de la canción (incluido el *click track*) más la señal del **Canal de Entrada Lógica** (retorno de consola en tiempo real).

#### Reglas obligatorias de ruteo y propiedad de salidas
- **Paralelismo por stem:** Un mismo Canal Fuente de Stem puede alimentar simultáneamente uno o más Buses de Salida (FOH) y el Bus de Monitoreo con niveles de envío independientes. Modificar la mezcla del Bus de Monitoreo nunca altera la señal enviada a los Buses de Salida hacia consola. El Canal de Entrada Lógica permanece confinado exclusivamente al Bus de Monitoreo.
- **Exclusividad de salida física:** En la versión 1.0, **cada salida física tiene un único bus propietario**. Un Bus FOH ocupa una salida física y el Bus de Monitoreo ocupa otra salida física disponible. No se permite asignar dos buses independientes simultáneamente a una misma salida física; si el usuario intenta asignar un bus a una salida ya ocupada, el sistema rechaza la asignación o exige liberar/reasignar explícitamente la salida previa.
- **Protección universal por salida física:** La cadena de protección dinámica digital se aplica sobre la señal final de **todas las salidas físicas activas**, incluida la salida asignada al Bus de Monitoreo.

### 2.3 Escenarios de uso clave

| Interfaz | Distribución de salidas (exclusiva) | Escenario de uso (100% mono) |
| :--- | :--- | :--- |
| **Behringer UMC22** (2 salidas) | **1 salida FOH** + **1 salida Monitoreo** | Out 1 (Bus FOH 1): suma balanceada en dB de BV + Synths + Bass hacia consola · Out 2 (Bus de Monitoreo): suma regulable de BV + Synths + Bass + Click Track + Entrada Física 1 en tiempo real. |
| **Behringer UMC404HD** (4 salidas) | **Hasta 3 salidas FOH** + **1 salida Monitoreo** *(en escenario de referencia)* | Out 1 (Bus FOH 1): Backing Vocals · Out 2 (Bus FOH 2): Synths · Out 3 (Bus FOH 3): Bass · Out 4 (Bus de Monitoreo): suma regulable de BV + Synths + Bass + Click Track + Entrada Física 1 en tiempo real. |
| **Show con cambios rápidos** | UMC22 / UMC404HD | El músico ejecuta un setlist permanente guardado para shows recurrentes o crea un setlist temporal al vuelo para un evento puntual, heredando dinámicamente el ruteo y niveles guardados de cada canción. |

---

## 3. Alcance de la Versión 1.0 (MVP)

### 3.1 Definición de MVP funcional
Se considera **MVP funcional** una aplicación Android instalable y estable que permita completar de extremo a extremo el ciclo de preparación y ejecución de un show en vivo offline: importar canciones de hasta 6 stems WAV, configurar ruteo mono exclusivo y mezcla por salida/monitoreo, operar el transporte musical sobre setlists permanentes o temporales y reproducir sesiones certificadas de 1 hora continua en el hardware de referencia con protección dinámica activa, latencias verificadas y comportamiento seguro ante fallos USB.

### 3.2 Funcionalidades incluidas

#### 1. Biblioteca de canciones, stems y almacenamiento
- **Estructura lógica:**
  ```text
  Biblioteca
  └── Canción
      ├── Metadatos (nombre, frecuencia de muestreo de sesión)
      ├── Stems (hasta 6 simultáneos, incluyendo Click Track)
      │   └── Archivo mono en almacenamiento privado + nivel de fuente (dB) + Mute de fuente
      ├── Configuración de ruteo (asignación exclusiva a Buses FOH y Bus de Monitoreo)
      └── Configuración de mezcla (niveles de envío en dB por destino + entrada física)

  Setlist (Permanente o Temporal)
  └── Lista ordenada de referencias a Canciones de la Biblioteca
  ```
- **Reglas de importación y formatos:**
  - Formatos admitidos: **WAV PCM sin comprimir**, **16-bit o 24-bit**, **44.1 kHz o 48 kHz**, mono o estéreo, aceptando tanto cabecera PCM clásica (`AudioFormat == 1`, `WAVE_FORMAT_PCM`) como `WAVE_FORMAT_EXTENSIBLE` (`AudioFormat == 0xFFFE`) con subtipo PCM (`KSDATAFORMAT_SUBTYPE_PCM`), `ValidBitsPerSample == BitsPerSample ∈ {16, 24}` y máscara de altavoces compatible con mono o estéreo `L/R` (`{0x00000000, 0x00000004}` mono; `{0x00000000, 0x00000003}` estéreo) *(rechazando IEEE Float, formatos comprimidos, máscaras incompatibles o cabeceras malformadas)*.
  - **Conversión a mono (downmix):** Todo archivo WAV estéreo importado se convierte a mono una única vez durante la importación aplicando $Mono = 0.5(L + R)$ (atenuación de 6 dB por canal para evitar saturación en la suma), almacenándose internamente en formato WAV PCM mono canónico (`AudioFormat == 1`). Todas las rutas internas y salidas operan en mono.
  - **Advertencia de compatibilidad mono:** El usuario debe preparar stems compatibles con reproducción mono. La aplicación no garantiza la preservación de la imagen estéreo ni evita cancelaciones de fase si el archivo estéreo original contiene información en oposición de fase.
  - **Consistencia de frecuencia de muestreo:** Todos los stems de una misma canción deben compartir la misma frecuencia de muestreo (44.1 kHz o 48 kHz). Si se intenta importar un stem con frecuencia distinta, la app rechaza el archivo e informa el motivo.
  - **Almacenamiento privado e importación/eliminación con consistencia recuperable:** Al importar, la app copia y normaliza a mono los archivos dentro de su **almacenamiento interno privado**, conservando intacto el archivo original externo mientras se completa y valida la conversión. Dado que la base de datos local (Room/SQLite) y el sistema de archivos son mecanismos independientes, la atomicidad se coordina mediante un **journal persistente** con punto de commit en Room: todo fallo **previo** al commit revierte completamente el estado original sin dejar canciones ni archivos parcialmente registrados; un fallo **posterior** al commit se completa hacia adelante en la recuperación al arranque; y cualquier estado ambiguo se aísla en cuarentena sin borrado destructivo por inferencia. Eliminar o mover el archivo original externo después de importar no afecta la biblioteca.

#### 2. Gestión de setlists (Permanentes y Temporales) y control de transporte
- **Setlists permanentes:** Permiten crear, renombrar, reordenar, eliminar canciones y guardar listas de reproducción persistentes.
- **Setlists temporales:** Operan como una sesión de ejecución independiente que **referencia dinámicamente** las canciones y configuraciones persistidas en la biblioteca:
  - Permite agregar, quitar y reordenar canciones dentro de la sesión sin alterar la biblioteca ni los setlists permanentes.
  - Si se edita una canción en la biblioteca, el setlist temporal refleja la configuración vigente al cargarla.
  - **Persistencia:** El setlist temporal **se descarta al cerrar la aplicación**. La conversión de un setlist temporal a permanente queda fuera de la v1.0.
- **Control de transporte y transición entre canciones:**
  - Controles obligatorios: **Play**, **Pause**, **Stop**, **Next** y **Previous**.
  - **Comportamiento verificable de *Stop*:** Desde la orden de *Stop*, el motor silencia todas las salidas activas en el primer bloque procesado dentro de un límite máximo de **≤ 20 ms** (en las configuraciones de buffer certificadas) y devuelve el transporte a `00:00`. El retorno visual del contador a `00:00` ocurre únicamente **después de confirmar la detención efectiva del motor de audio**.
  - **Transición entre canciones (v1.0):** Reproducción **manual por defecto**. Al finalizar una canción, la reproducción se detiene automáticamente y precarga la siguiente canción del setlist en estado listo para disparo manual (sin *crossfade* ni reproducción continua *gapless* en v1.0).
  - **Reglas de *Next* y *Previous* (sin reproducción circular):**
    - En estado **Stop** o **Pause**: *Next* carga la canción siguiente y *Previous* carga la canción anterior, posicionando el transporte en **Stop (`00:00`)** listo para disparo manual.
    - En los **límites del setlist**: al pulsar *Next* en la última canción o *Previous* en la primera, el transporte **permanece en la canción actual (límite del setlist)** con el control deshabilitado o aviso discreto, sin volver al inicio ni al final.
    - Durante reproducción activa (**Playing**): *Next* y *Previous* permanecen bloqueados o protegidos por confirmación explícita para evitar cortes accidentales en tarima.
  - **Política funcional del Modo Escenario:** Durante un show, el bloqueo de Modo Escenario protege contra toques accidentales bloqueando edición de ruteo, edición de biblioteca/setlists, *Next*/*Previous* durante *Playing* y ajustes de configuración, mientras mantiene accesibles (o bajo acción protegida) el transporte principal (*Play*/*Pause*/*Stop*), los controles del Bus de Monitoreo, el *Mute* de Click y el mecanismo explícito de salida/desbloqueo del Modo Escenario *(el detalle operativo se formaliza en el SRS y la interacción en UI/UX)*.

#### 3. Política de compatibilidad con interfaces USB Audio
La compatibilidad real depende de la combinación entre dispositivo Android, versión de SO, mecanismo de acceso USB, interfaz, frecuencia de muestreo y número de canales. La v1.0 clasifica el hardware en cuatro niveles verificables:

| Nivel | Hardware | Compromiso en v1.0 |
| :--- | :--- | :--- |
| **Prioritario de validación (objetivo oficial)** | **Behringer UMC22** (2 salidas) y **Behringer UMC404HD** (4 salidas) | Objetivo de soporte oficial de la v1.0, **condicionado a superar el *spike* técnico de viabilidad multicanal (`OD-01`)** y la matriz de pruebas en el Redmi 10 real. |
| **Secundario / Experimental** | **Focusrite serie Scarlett** (modelos compactos) y **Behringer UMC1820** | Evaluación *best-effort* si hay disponibilidad; sin compromiso de soporte oficial en el cierre del MVP. |
| **No certificado (*Best-effort*)** | Otras interfaces USB Audio Class-Compliant | Sin garantía oficial; comportamiento sujeto a las capacidades expuestas por el dispositivo Android. |
| **No soportado** | Interfaces con drivers propietarios de escritorio no compatibles con USB Audio Class | Explícitamente fuera de soporte. |

#### 4. Ruteo mono y controles de mezcla por bus
- Cada stem puede enviarse a uno o más Buses de Salida físicos y, en paralelo, al Bus de Monitoreo, respetando la exclusividad de salida física (sección 2.2).
- Cuando dos o más stems comparten un mismo Bus de Salida físico, cada stem dispone de un nivel de envío independiente en **dB** para balancear la suma.
- **Ámbito explícito y estructura de ganancia de los controles de mezcla (unidad: dB, rango `-∞` a `+6 dB`):**
  - *Referencia y orden de procesamiento:* `0 dB` corresponde a ganancia unitaria (sin atenuación ni amplificación). El nivel se aplica en cascada en dos etapas: **(1) Nivel de Canal Fuente** relativo a la señal mono del stem → **(2) Nivel de envío al bus** aplicado antes de la suma del bus correspondiente *(la conversión lineal/dB y el suavizado se formalizan en Arquitectura)*.

| Control | Tipo de fuente | Afecta a Buses FOH | Afecta a Bus de Monitoreo | Regla operativa |
| :--- | :--- | :---: | :---: | :--- |
| **Nivel de Canal Fuente (dB)** | Stem | Sí | Sí | Ajusta el nivel base del stem antes de los envíos por bus. |
| **Nivel de envío a Bus FOH (dB)** | Stem | Sí | No | Balancea la contribución del stem en su Bus FOH asignado. |
| **Nivel de envío a Bus de Monitoreo (dB)** | Stem | No | Sí | Balancea la contribución del stem exclusivamente en la mezcla del músico. |
| **Mute de fuente (`isSourceMuted`)** | Stem | Sí | Sí | Silencia el stem de forma global en todos los buses. |
| **Mute de envío en Monitoreo (`isMonitorMuted`)** | Stem | No | Sí | Silencia el stem únicamente en el Bus de Monitoreo. |
| **Mute de Click (`isClickMuted`)** | Stem (Click) | Sí *(si habilitado)* | Sí | Control independiente y persistente que silencia el *Click Track* sin alterar `isSourceMuted` ni `isMonitorMuted`. |
| **Solo (exclusivo del bus seleccionado)** | Stem | Solo el Bus FOH seleccionado | Solo el Bus de Monitoreo si está seleccionado | **Opera exclusivamente sobre el bus concreto seleccionado.** Activar Solo en Bus FOH 1 no silencia ni altera Bus FOH 2, Bus FOH 3 ni el Bus de Monitoreo; activar Solo en el Bus de Monitoreo nunca modifica ningún Bus FOH. |
| **Ganancia de Entrada Lógica (`inputGainDb`)** | Entrada Física | No | Sí | Ajusta digitalmente (`-∞` a `+6 dB`) la entrada física mono exclusivamente en el Bus de Monitoreo (sin cascada FOH). |
| **Mute de Entrada (`inputMuted`)** | Entrada Física | No | Sí | Silencia únicamente la entrada física mono en el Bus de Monitoreo. |

- **Reglas específicas del Click Track y Solo:**
  - Por seguridad en tarima, el *click track* está **restringido por defecto únicamente al Bus de Monitoreo**.
  - Incluye una opción explícita (desactivada por defecto y protegida contra toques accidentales) para habilitar su envío hacia otra salida física si el usuario lo requiere.
  - Cuenta con botón de **Mute independiente** que silencia el click en tiempo real sin detener ni alterar el resto de la secuencia.
  - **Regla de Solo con Click Track:** Dentro del Bus de Monitoreo, el *click track* opera en modo **Solo-Safe por defecto** (permanece audible cuando el músico hace Solo sobre otro stem para no perder el tempo, pudiendo mutearse manualmente en cualquier momento) y activar Solo nunca puede enrutar el click hacia una salida FOH.

#### 5. Bus de monitoreo en tiempo real y gestión de entradas físicas
- Se diferencian tres capas: **Entrada física** (conector de la interfaz), **Canal de entrada lógico** (mono en el motor de audio) y **Envío al Bus de Monitoreo**.
- En la v1.0, el usuario puede seleccionar **1 entrada física mono** (de entre las entradas disponibles de la interfaz) para enrutarla en tiempo real al Bus de Monitoreo.
- El canal de entrada lógico cuenta con **ganancia digital en dB** y **Mute** independientes dentro del Bus de Monitoreo, sin afectar los Buses de Salida hacia FOH.
- *Nota operativa:* La adaptación eléctrica y de nivel analógico entre la salida auxiliar de consola y la entrada física de la interfaz (uso de pad, entrada de línea o ajuste de preamp) es responsabilidad de la configuración física del usuario.

#### 6. Protección dinámica digital automática por salida física
Cada salida física activa (tanto Buses FOH como Bus de Monitoreo) incorpora una cadena de protección digital de responsabilidades separadas:

| Componente | Responsabilidad en v1.0 |
| :--- | :--- |
| **Auto-Trim (gestión de headroom)** | Atenúa automáticamente (nunca amplifica señales bajas) cuando la suma de señales compromete el headroom configurado previo al limitador, evitando sobrecarga por acumulación de pistas. |
| **Peak Limiter (protección de picos)** | Impone un techo digital estricto (*Output Ceiling*) de **-6 dBFS medido por *Sample Peak*** en el **punto de salida digital del motor (antes de la transferencia al dispositivo USB)** con **0 dB de *overshoot* digital permitido** (ninguna muestra de salida digital puede superar el techo, incluso ante transientes rápidos). Se adopta *Sample Peak* en v1.0 por presupuesto de CPU en gama de entrada. |
| **Gain Reduction Meter (medición)** | Expone visualmente el nivel de pico máximo y la reducción de ganancia (*Gain Reduction*) aplicada por el limitador como métrica observable. |

- **Política de comportamiento dinámico y latencia de protección:** La reducción de ganancia (~3 dB bajo sumas elevadas) se considera una **referencia orientativa y métrica observable en pruebas**, no un objetivo fijo obligatorio para todo tipo de señal. La interacción entre Auto-Trim y Peak Limiter debe evitar bombeo audible y cambios abruptos de nivel. Cualquier latencia introducida por el procesamiento de protección (ej. *lookahead*) deberá documentarse explícitamente y contabilizarse dentro del presupuesto total de latencia de `AC-11`.
- **Parámetros a formalizar en Arquitectura:** Umbral de detección del Auto-Trim, ventana de medición, tiempos de *attack* y *release*, velocidad máxima de atenuación, recuperación de ganancia, atenuación máxima permitida y respuesta ante transientes bruscos.
- *Alcance de la protección:* El techo de -6 dBFS garantiza protección contra *clipping* digital a la salida del motor de audio; no sustituye la estructura de ganancia analógica ni garantiza ausencia de saturación en las etapas analógicas de la interfaz, consola o audífonos.

#### 7. Ciclo de vida Android, reproducción, captura y matriz de compatibilidad OS
- **Política de compatibilidad Android por matriz:** La compatibilidad Android se gestionará mediante una **matriz de versiones y API levels** que distingue expresamente:
  1. Versiones objetivo de desarrollo (alcance declarado: Android 11 / API 30 o superior).
  2. Versiones efectivamente probadas.
  3. Versiones certificadas para reproducción en segundo plano.
  4. Versiones certificadas para captura simultánea USB.
  5. Builds y firmware concretos del Redmi 10 de referencia.
  - **Unidad de certificación:** `Modelo de teléfono + firmware/build Android + interfaz + frecuencia de muestreo + tamaño de buffer (frames)`. Cada combinación declarada soportada debe contar con evidencia asociada; la reutilización de resultados solo se permite cuando las condiciones de hardware y software sean **idénticas** y quede justificada documentalmente.
  - **Gobernanza y mantenimiento:** **Arquitectura y Verificación** mantienen la matriz, los resultados de pruebas y la evidencia técnica; el **Product Owner** aprueba formalmente la incorporación y declaración de soporte de cada nueva versión de Android, build o firmware.
  *(No se declarará compatibilidad general con "Android 11+" únicamente por compilar o instalar correctamente).*
- **Operación persistente y evolución de plataforma (`minSdk 30`, `targetSdk 35`, `compileSdk 35`):** La implementación fija como objetivo explícito **`targetSdk = 35` (Android 15)** y **`compileSdk = 35`** con soporte desde **`minSdk = 30` (Android 11)**. Deberá declarar en manifiesto los permisos obligatorios de *Foreground Service* (`FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` y `FOREGROUND_SERVICE_MICROPHONE`), los tipos (`mediaPlayback|microphone`), gestionar `RECORD_AUDIO`, iniciar el *Foreground Service* en primer plano antes de solicitar *audio focus* (`AUDIOFOCUS_GAIN` sin *delayed focus* ni *ducking* silencioso) y respetar las restricciones introducidas en Android 14 (API 34) y Android 15 (API 35+). La compatibilidad de cada versión se declarará únicamente después de superar las pruebas de reproducción y captura simultánea con pantalla apagada.
- **Validación previa al show:** Al iniciar la sesión en vivo, la app debe verificar que todos los permisos requeridos estén concedidos y guiar al usuario para excluir la app de restricciones agresivas de optimización de batería del fabricante (MIUI/HyperOS).
- **Modo escenario:** Opción configurable para mantener la pantalla encendida durante el show y aplicar el bloqueo funcional de controles definido en la sección 3.2.2.

### 3.3 Fuera de alcance en la Versión 1.0 (No-Objetivos)
- **Edición destructiva o DAW:** Recorte de ondas, edición de tiempo/pitch, automatizaciones por línea de tiempo o grabación multipista.
- **Procesamiento creativo de audio:** EQ paramétrica por canal, compresores creativos, reverb, delay o soporte para plugins VST/AU/LV2.
- **Mezcla estéreo o múltiples entradas simultáneas:** Enrutamiento estéreo (L/R pareados) o mezcla simultánea de más de 1 entrada física hacia monitoreo.
- **Transiciones automatizadas de show:** *Crossfades*, reproducción *gapless* o avance automático encadenado entre canciones.
- **Conversión de setlists temporales a permanentes:** No se incluye en v1.0.
- **Conectividad en red y control externo:** Sincronización en la nube, cuentas de usuario, sincronización multi-dispositivo por Wi-Fi/Bluetooth o disparo/control vía MIDI/OSC/DMX.
- **Otras plataformas:** iOS, iPadOS, Windows, macOS o Linux.

---

## 4. Requisitos no funcionales, hardware de referencia y manejo de fallos

### 4.1 Hardware de referencia y alcance de dispositivo
- **Dispositivo de referencia y mínimo objetivo de pruebas:** **Xiaomi Redmi 10** (variante de referencia 2021/2022: SoC MediaTek Helio G88, CPU ARM64-v8a, 4 GB RAM, almacenamiento interno **eMMC** —revisión exacta de memoria, modelo y compilación de firmware/Android a registrar formalmente en la matriz de compatibilidad antes de certificar la v1.0—).
- **Alcance de sistema operativo:** Android 11 (API 30) o superior como alcance declarado, gobernado por la matriz de versiones y unidades de certificación (mantenida por Arquitectura/Verificación y aprobada por el Product Owner, sección 3.2.7; sin asumir compatibilidad automática en versiones no probadas).
- **Capacidad certificada objetivo en hardware de referencia:** Hasta **6 stems mono simultáneos** (incluyendo click track) + **1 entrada física mono en tiempo real** + salidas físicas activas según interfaz certificada (**2 salidas en UMC22**; **4 salidas en UMC404HD**, condicionada a `OD-01`), con cadena de protección activa en todas las salidas.

### 4.2 Objetivos no funcionales medibles
*(Los valores numéricos de latencia constituyen objetivos propuestos de ingeniería sujetos a validación experimental en el Redmi 10 y se verifican formalmente por unidad de certificación mediante `AC-11`).*

| Categoría | Parámetro | Objetivo verificable (v1.0) |
| :--- | :--- | :--- |
| **Latencia de monitoreo (*round-trip*)** | Entrada analógica → Salida analógica de monitoreo *(incluye ADC + transporte USB + procesamiento del motor/protección + transporte USB + DAC)* | **≤ 12 ms** (meta ideal ≤ 10 ms), medida por bucle físico documentado por unidad de certificación (teléfono + firmware/build + interfaz + frecuencia + buffer + tolerancia de medición). |
| **Latencia de disparo de reproducción con canción precargada** | Disparo desde *Play* hasta el primer bloque audible *(no incluye importación ni carga/decodificación inicial de archivos)* | **≤ 50 ms** en sesión con canción ya precargada. |
| **Latencia de detención (*Stop*)** | Orden de *Stop* hasta el primer bloque silenciado en todas las salidas activas | **≤ 20 ms** en las configuraciones de buffer certificadas; retorno visual a `00:00` confirmado tras la detención del motor. |
| **Latencia de control (audio)** | Aplicación de cambio de fader/nivel en el motor de audio | **≤ 20 ms** (con suavizado anti-click). |
| **Latencia de control (Mute)** | Aplicación de *Mute* desde la orden hasta el primer bloque silenciado | **En el siguiente bloque procesado** y **≤ 15 ms** en las configuraciones de buffer certificadas (frames y frecuencia registrados en `AC-11`). |
| **Latencia de UI** | Actualización visual de controles y medidores | **≤ 33 ms** (≥ 30 FPS estables sin bloquear el hilo de audio). |
| **Estabilidad** | Matriz de certificación diferenciada por interfaz en Redmi 10 (6 stems + 1 entrada + 2 salidas en UMC22 / 4 salidas en UMC404HD) | **4 corridas independientes de 1 hora continua por build certificado y tamaño de buffer de referencia** (una por combinación de interfaz y frecuencia; decisión `OD-11`) con **0 *xruns*** totales por corrida (`AC-08`). |
| **Configuración de audio** | Tamaño de buffer | Configurable por el usuario; los tamaños de buffer certificados (en *frames*) se registran explícitamente en la unidad de certificación. |
| **Operación offline** | Dependencia de red | **0 conexiones de red requeridas** para importar, configurar o ejecutar shows. |
| **Integridad de datos** | Biblioteca y configuraciones | Importación transaccional, validación de cabeceras WAV y guardado atómico de configuraciones. |
| **Usabilidad en tarima** | Ergonomía visual | Modo oscuro de alto contraste, controles táctiles grandes, indicadores de estado USB/*xrun* y bloqueo de pantalla en vivo. |

### 4.3 Política de manejo de errores y recuperación ante fallos
**Principio operativo:** Ante cualquier evento que comprometa la integridad del audio, los permisos o el ruteo, el sistema prioriza entrar en un **estado seguro, silencioso y predecible** antes que continuar de forma degradada o inesperada.

| Evento | Comportamiento obligatorio del sistema |
| :--- | :--- |
| **Desconexión USB durante reproducción** | Ante la detección de desconexión USB, el motor debe **detener la generación y el encolado de audio, invalidar el dispositivo de salida y entrar en estado seguro en ≤ 50 ms desde la notificación del sistema operativo**. El motor debe descartar bloques pendientes en buffers de salida, ignorar/cancelar operaciones USB y *callbacks* tardíos posteriores a la invalidación, **nunca** reutilizar referencias de dispositivo invalidadas ni redirigir el audio al altavoz interno u otro dispositivo, dejar el transporte detenido en estado seguro y mostrar una alerta visible *(el detalle de concurrencia y buffers se formaliza en Arquitectura)*. |
| **Reconexión USB** | Detectar la interfaz, validar canales disponibles y **exigir confirmación manual del usuario** antes de restaurar el ruteo y permitir la reproducción (no auto-reproducir). |
| **Pérdida de alimentación de la interfaz** | Tratar como desconexión USB: transición a estado seguro en ≤ 50 ms desde la notificación del SO y alerta visible al usuario. |
| **Pérdida de permiso de captura / interrupción de entrada** | Silenciar el canal de entrada lógico sin tumbar la app, notificar la pérdida de monitoreo de retorno y guiar la recuperación de permisos. |
| **Archivo WAV dañado o formato no soportado** | Rechazar durante la importación con mensaje descriptivo y rollback transaccional sin alterar la biblioteca. |
| **Archivo faltante o corrupto en almacenamiento privado** | Bloquear la reproducción de la canción afectada, informar el stem con error y permitir continuar con el resto del setlist. |
| **Memoria RAM insuficiente** | Detener la precarga de forma controlada y notificar al usuario sin cierre abrupto (*crash*) del motor activo. |
| **Buffer underrun (*xrun*)** | Diferenciar en telemetría entre *xrun* recuperado, interrupción audible y pérdida de sincronización; registrar siempre el evento en el conteo total y mostrar advertencia visual sugiriendo aumentar el buffer. |
| **Interrupción del sistema (llamada / foco de audio)** | Ante pérdida forzosa de foco de hardware, detener de forma segura sin desviar al parlante interno y registrar el motivo. |
| **Incompatibilidad de frecuencia de muestreo** | Reconfigurar el stream antes de iniciar reproducción si la interfaz lo soporta, o informar incompatibilidad impidiendo reproducción desincronizada. |

---

## 5. Gestión de riesgos iniciales

*(Prioridades derivadas estrictamente de la matriz `P × I` de `04-riesgos-amenazas.md` §2.3: `16–25 = P0`, `10–15 = P1`, `5–9 = P2`, `1–4 = P3`).*

| ID | Riesgo | Prob. (P) | Impacto (I) | P×I | Prioridad | Mitigación |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **R-01** | **Limitación del subconjunto de soporte USB Audio host/framework en Android (soporte mínimo documentado de 2 canales en framework/HAL, no atribuible al estándar UAC1 en general) impidiendo acceso multicanal en UMC404HD.** | Alta (4) | Crítico (5) | 20 | **P0** | Ejecutar *spike* técnico obligatorio (`OD-01`) en Redmi 10 + UMC404HD evaluando acceso nativo USB Audio isócrono (sobre `fd` de `UsbManager` vía `usbdevfs`, validando interfaces/alternate settings, relojes/feedback y *full-duplex*) vs. framework Android (Oboe/AAudio) antes de congelar arquitectura o comprometer soporte oficial UMC404HD. |
| **R-02** | **Latencia *round-trip* excesiva en monitoreo de entrada física** en SoC de gama de entrada. | Media (3) | Mayor (4) | 12 | **P1** | Motor de audio nativo C++ *lock-free*, DSP minimalista y medición temprana por bucle físico (ADC + USB + DSP + DAC) en UMC22 y UMC404HD (`AC-11`). |
| **R-03** | **Restricciones de permisos, *Foreground Service* (`mediaPlayback` / `microphone`), *audio focus* y endurecimiento de audio en segundo plano en Android 14, 15 y posteriores (API 34+, `targetSdk 35`).** | Media (3) | Mayor (4) | 12 | **P1** | Gestionar compatibilidad mediante matriz formal de versiones/API levels, declarar permisos FGS obligatorios (`FOREGROUND_SERVICE_*`), iniciar FGS en primer plano antes de solicitar *audio focus* y certificar cada versión únicamente tras pruebas de reproducción y captura con pantalla apagada (`AC-06`, `AC-08`). |
| **R-04** | **Drenaje rápido de batería o caída de voltaje en interfaces *bus-powered*** (ej. UMC22). | Alta (4) | Mayor (4) | 16 | **P0** | Exigir operativamente hub USB-C con *Power Delivery* (carga *passthrough*) o alimentación externa para shows; transición a estado seguro en `≤ 50 ms` (`AC-09`) y documentación en guía de setup. |
| **R-05** | **Cuello de botella de lectura en almacenamiento eMMC** al leer 6 stems WAV simultáneos. | Media (3) | Mayor (4) | 12 | **P1** | Downmix a mono en ingesta (reduce 50% el ancho de banda) + hilo de lectura asíncrono con *ring buffers* preasignados. |
| **R-06** | **Cierre del proceso por gestión agresiva de batería (MIUI/HyperOS).** | Media (3) | Mayor (4) | 12 | **P1** | *Foreground Service* con notificación activa y asistente de verificación de exclusión de ahorro de batería en el primer inicio. |
| **R-07** | **Bombeo audible, *overshoot* en transientes o latencia excesiva por interacción entre Auto-Trim y Limitador.** | Media (3) | Moderado (3) | 9 | **P2** | Separar constantes de tiempo (Auto-Trim lento, limitador con *hard ceiling* sin *overshoot* digital), acotar su latencia dentro de `AC-11` y validar con señales con transientes rápidos (`AC-07`). |
| **R-08** | **Fuga accidental de Click Track a FOH o asignación errónea de salidas en vivo.** | Baja (2) | Mayor (4) | 8 | **P2** | Click restringido por defecto al Bus de Monitoreo, exclusividad de salidas físicas y alcance estrictamente local de Solo (`AC-04`, `AC-05`). |

---

## 6. Criterios de aceptación de la Versión 1.0

| ID | Criterio | Condición verificable de aceptación | Evidencia y formato requerido |
| :--- | :--- | :--- | :--- |
| **AC-01** | **Importación con consistencia recuperable y downmix** | Importar una canción de 6 stems WAV (mono y estéreo, 16/24-bit, 44.1/48 kHz, tanto `WAVE_FORMAT_PCM` clásico como `WAVE_FORMAT_EXTENSIBLE` con subtipo PCM), copiarlos convertidos a mono `0.5*(L+R)` en formato PCM canónico (`AudioFormat == 1`) dentro del almacenamiento privado; rechazar archivos dañados, subtipos no PCM (p. ej. IEEE Float) o con tasa inconsistente sin registros parciales, verificando rollback pre-commit, recuperación post-commit y cuarentena ante estados ambiguos. | Log de importación (JSON/CSV), verificación de cabeceras WAV de entrada/salida (incluyendo casos positivos/negativos de `WAVE_FORMAT_EXTENSIBLE`), casos de interrupción forzada y casos negativos documentados. |
| **AC-02** | **Persistencia de canción** | Guardar y recuperar niveles de fuente (dB), envíos por bus (dB), Mute y ruteo tras cierre completo y reapertura de la app. | Acta de prueba funcional + volcado de estado persistido antes y después de reinicio. |
| **AC-03** | **Setlists y transporte musical** | Crear, reordenar y ejecutar setlists permanentes y temporales; verificar que el temporal no altera los permanentes y se descarta al cerrar; validar Play, Pause, **Stop** (silenciamiento en **≤ 20 ms** y retorno visual a `00:00` confirmado tras detener el motor), parada automática al final de cada canción y reglas de *Next/Previous* (cambio a `00:00` desde *Stop*/*Pause*, permanencia sin bucle en primera/última canción y protección mientras está en *Playing*). | Grabación de pantalla / acta de prueba de flujo completo con reinicio de app y medición temporal de *Stop*. |
| **AC-04** | **Ruteo mono exclusivo y aislamiento digital de salidas** | Verificar asignación exclusiva 1:1 de buses y **aislamiento digital absoluto** en la salida del motor de audio (antes de la transferencia al dispositivo USB, decisión `OD-12`): (1) enviar una señal de prueba diferente y distinguible a cada bus lógico (discreto en UMC404HD y suma balanceada en UMC22); (2) volcar simultáneamente todos los canales digitales a la salida del motor antes de USB; (3) comprobar correspondencia exacta 1:1 entre cada bus lógico y su canal de salida digital propietario; (4) verificar ausencia de señales no autorizadas en el resto de canales digitales cumpliendo estrictamente **`≤ -96 dBFS` (*Sample Peak*)**, sin exigir umbral analógico fijo (la diafonía analógica propia del hardware externo queda fuera del criterio de aceptación del software); y (5) comprobar que la app impide asignar dos buses independientes a una misma salida física. | Paquete reproducible: identificación de interfaz y salidas configuradas, frecuencia de muestreo y profundidad de bits, señales de prueba, configuración de ruteo/niveles, volcados WAV digitales multicanal a la salida del motor (antes de USB), análisis *Sample Peak* por canal/par y validación UI de exclusividad 1:1. |
| **AC-05** | **Monitoreo, Solo por bus y Click Track (negativo y positivo)** | (1) Ajustar stems, click y entrada física en el Bus de Monitoreo y activar Solo sobre un bus concreto (FOH 1 o Monitoreo) verificando que no altera los demás buses ni FOH; (2) **Caso negativo (por defecto):** verificar que el Click Track no llega a FOH con la configuración inicial; (3) **Caso positivo (habilitación explícita):** habilitar el envío de Click a una salida física seleccionada y comprobar que sale por ella sin alterar otros envíos ni la propiedad exclusiva 1:1 de las salidas; (4) verificar que Mute de Click opera independientemente sin detener la canción y que el Click permanece *Solo-Safe* en monitoreo. | Paquete reproducible: identificación de interfaz y salidas físicas, frecuencia/profundidad de bits, señales de prueba, configuración de ruteo/niveles, archivos WAV originales de captura simultánea (FOH + monitoreo) y análisis de canales para ambos casos de Click y Solo por bus. |
| **AC-06** | **Compatibilidad certificada (hardware y matriz Android)** | Ejecutar y superar dos validaciones diferenciadas por cada unidad de certificación (`modelo + firmware/build + interfaz + frecuencia + buffer`): **(1) Prueba de compatibilidad UMC22 (independiente):** enumeración, 2 salidas físicas, captura de entrada y operación *full-duplex* (pantalla encendida y apagada) en Redmi 10; **(2) Prueba de viabilidad y compatibilidad UMC404HD (`OD-01`):** enumeración, 4 salidas independientes, captura simultánea, operación *full-duplex* (pantalla encendida y apagada), estabilidad y latencia conforme al *spike* `OD-01`. | Acta firmada de matriz de compatibilidad con resultados separados para UMC22 y UMC404HD (unidad de certificación completa y reproducción/captura en segundo plano) + logs del motor. |
| **AC-07** | **Protección dinámica (-6 dBFS sin *overshoot*)** | Se exigen dos verificaciones diferenciadas bajo señales de prueba controladas (tonos senoidales, ruido rosa, suma de 6 stems a niveles crecientes, **transientes rápidos y cambios bruscos de nivel**): **(1) Verificación digital normativa:** medir las muestras en el punto de salida digital del motor, **antes de la transferencia al dispositivo USB**; ninguna muestra (FOH ni Monitoreo) puede superar **-6 dBFS (Sample Peak)** (**0 dB de *overshoot* digital**; la tolerancia del instrumento externo nunca permite exceder el techo digital). **(2) Verificación de extremo a extremo (*end-to-end*):** captura física o *loopback* externo (con tolerancia del instrumento documentada) para comprobar el comportamiento integral del sistema sin sustituir la verificación digital. **Registro obligatorio:** pico máximo absoluto digital y externo, tolerancia del instrumento y latencia introducida por el procesamiento de protección. **Métrica observacional:** curva de *Gain Reduction*, actividad de Auto-Trim y ausencia de bombeo audible. | Volcado/captura digital en salida del motor (WAV/análisis de muestras), captura externa de *loopback* + informe de análisis (pico máximo absoluto, tolerancia del instrumento, latencia DSP, CSV/gráfica de GR) y evaluación auditiva. |
| **AC-08** | **Estabilidad y rendimiento (matriz por build, interfaz y buffer)** | Para cada **build de Android que se certifique** en el Redmi 10 (alimentado por hub USB-C con carga; 6 stems mono WAV mezclando 16/24-bit, procesamiento interno 32-bit float + 1 entrada física; **30 min pantalla encendida + 30 min pantalla apagada**, reproducción y captura simultánea), ejecutar **4 corridas independientes de 1 hora continua** (decisión `OD-11`) —una por cada combinación de interfaz y frecuencia— utilizando un **tamaño de buffer concreto y registrado** (cada corrida certifica una unidad `modelo + firmware/build + interfaz + frecuencia + tamaño de buffer`): **(1) UMC22 @ 44.1 kHz (2 salidas / 2 buses)**, **(2) UMC22 @ 48 kHz (2 salidas / 2 buses)**, **(3) UMC404HD @ 44.1 kHz (4 salidas / 4 buses)** y **(4) UMC404HD @ 48 kHz (4 salidas / 4 buses)**. Si se declara soporte para tamaños de buffer adicionales, deberán certificarse como **unidades adicionales** con su correspondiente corrida de 1 hora y evidencia asociada. El resultado de una interfaz, build o buffer **no sustituye ni sirve como evidencia de otro**; la reutilización solo se permite cuando las condiciones de hardware y software sean **idénticas** y quede justificada documentalmente (p. ej. entre `OD-01` y las corridas 3–4). Criterio objetivo de aprobación: **0 *xruns*** por cada corrida individual (cero eventos detectados por el motor, **incluidos los recuperados automáticamente**). **Métricas observacionales (no certificadas con umbral de fallo en v1.0):** CPU máxima, RAM máxima y temperatura del dispositivo. | Log estructurado del motor por cada corrida y unidad de certificación (conteo total de *xruns* incluidos los recuperados, unidad de certificación completa con tamaño de buffer en *frames*, número de salidas; más registro observacional de CPU máx., RAM máx. y temperatura) + grabación continua de verificación. |
| **AC-09** | **Recuperación ante fallos USB** | Ante la desconexión física de la interfaz USB durante reproducción: el motor detiene la generación y el encolado de audio, descarta bloques pendientes, ignora/cancela operaciones USB y *callbacks* tardíos, invalida el dispositivo de salida sin reutilizar referencias invalidadas y entra en **estado seguro en ≤ 50 ms desde la notificación del sistema operativo**, dejando el transporte detenido y sin redirigir el audio al altavoz interno ni a otro dispositivo. Al reconectar, exige confirmación manual antes de restaurar el ruteo y permitir la reproducción. | Video sincronizado + log con **tres marcas de tiempo separadas**: (1) instante de desconexión física, (2) evento notificado por Android y (3) instante de entrada del motor en estado seguro, más verificación de ausencia de errores/accesos a dispositivo invalidado. |
| **AC-10** | **Operación 100% offline** | Completar importación, configuración, gestión de setlists y reproducción en Modo Avión (sin Wi-Fi ni datos móviles). | Acta de prueba en Modo Avión con evidencia en video/capturas. |
| **AC-11** | **Latencia de audio y controles** | Por cada **unidad de certificación** (`modelo + firmware/build Android + interfaz + frecuencia + tamaño de buffer en frames`), medir mediante instrumentación reproducible (sin estimaciones teóricas de buffer): (1) latencia *round-trip* completa **de entrada analógica a salida analógica de monitoreo** (ADC + transporte USB + procesamiento del motor/protección + transporte USB + DAC) **≤ 12 ms** medida por **bucle físico (*hardware loopback*)**; (2) **latencia de disparo de reproducción con canción precargada** desde *Play* hasta el primer bloque audible **≤ 50 ms** (excluye importación y carga/decodificación inicial); (3) **latencia de detención (*Stop*)** desde la orden hasta el primer bloque silenciado en todas las salidas activas **≤ 20 ms** (con retorno visual a `00:00` tras detener el motor); (4) aplicación de cambios de nivel (fader) en el motor **≤ 20 ms**; (5) aplicación de *Mute* en el siguiente bloque procesado y con tiempo medido desde la orden hasta el primer bloque silenciado **≤ 15 ms**; y (6) actualización visual de controles y medidores **≤ 33 ms**. | Informe de medición por unidad de certificación (CSV/logs con marcas de tiempo), capturas de bucle físico (WAV/análisis de impulso) y registro completo de la unidad de certificación, tolerancia de medición del instrumento, método y resultados. |

---

## 7. Dependencias y restricciones externas

- **Sistema operativo Android (matriz de versiones):** Android 11 (API 30) o superior como alcance declarado, gestionado mediante matriz formal de unidades de certificación (mantenida por Arquitectura/Verificación y aprobada por el Product Owner). La implementación debe contemplar cambios de *Foreground Service*, permisos (`RECORD_AUDIO`), *audio focus* y restricciones de audio en segundo plano desde API 30 hasta API 34 y versiones posteriores (**Android 15 / API 35+**).
- **Hardware USB OTG y alimentación:** El teléfono debe soportar USB Host (OTG) y operar preferiblemente con un adaptador/hub USB-C con alimentación externa (*Power Delivery* o hub activo) cuando se utilicen interfaces *bus-powered* como la UMC22.
- **Interfaces de audio físicas:** Disponibilidad física de Behringer UMC22, Behringer UMC404HD y Redmi 10 para ejecutar el *spike* `OD-01` y las pruebas de certificación.
- **Motor de audio nativo:** Dependencia de Android NDK / C++ y mecanismos de acceso de audio/USB que resulten validados en `OD-01`.
- **Limitaciones físicas del dispositivo de referencia:** Presupuesto acotado de CPU, RAM (~4 GB compartidos con el SO) y ancho de banda de almacenamiento eMMC.

---

## 8. Supuestos de producto

1. El usuario dispone previamente de los archivos WAV preparados, **sincronizados temporalmente desde el mismo punto de inicio (`00:00`)** y compatibles con reproducción mono antes de importarlos a la app.
2. La interfaz de audio USB está conectada y alimentada antes de iniciar la presentación en vivo.
3. El usuario ajusta adecuadamente la estructura de ganancia analógica en los controles físicos de su interfaz (preamp de entrada del retorno de consola y potenciómetros de salida hacia FOH/audífonos).
4. El dispositivo cuenta con almacenamiento interno suficiente para albergar la copia privada en mono de su biblioteca de stems.

---

## 9. Registro de decisiones (ADRs / Open Decisions)

**Regla de gobierno:** Las decisiones de producto (como el soporte objetivo de 4 salidas independientes) pertenecen al Product Owner. Arquitectura define el *cómo* técnico y **no puede recortar alcance unilateralmente** ante una limitación de plataforma sin una solicitud formal de cambio de alcance aprobada por el Product Owner.

| ID | Tema | Tipo | Estado | Resolución / Condición |
| :--- | :--- | :---: | :---: | :--- |
| **OD-01** | Acceso USB multicanal y motor de audio | **Arquitectura (Viabilidad)** | **Abierta — Gate obligatorio** | El acceso multicanal USB constituye una dependencia crítica de viabilidad técnica. Arquitectura deberá ejecutar una prueba de concepto (*spike*) en el Redmi 10 real (con firmware registrado) + UMC404HD que demuestre: (1) enumeración de 4 salidas, (2) reproducción independiente verificada en las 4 salidas físicas, (3) captura simultánea de al menos 1 entrada física, (4) operación *full-duplex*, (5) estabilidad de 1 hora continua (pudiendo reutilizar la evidencia de `AC-08` para UMC404HD si cumple exactamente las mismas condiciones) y (6) latencia de monitoreo dentro de objetivo (`AC-11`), evaluando explícitamente acceso nativo USB Audio isócrono (vía `fd` de `UsbManager` / `usbdevfs`, incluyendo interfaces/alternate settings, relojes/feedback, *full-duplex* y cancelación de URBs en desconexión) vs. framework Android (Oboe/AAudio). La selección técnica queda condicionada a estos resultados; la falta de viabilidad deberá elevarse al Product Owner para evaluar formalmente un cambio de alcance. |
| **OD-02** | Ruteo multipunto y exclusividad de salidas | Producto | **Cerrada** | Modelo de 3 entidades 100% mono (Canal Fuente → Buses FOH y Bus de Monitoreo en paralelo), con exclusividad 1:1 por salida física y protección en todas las salidas. |
| **OD-03** | Arquitectura de protección dinámica | Producto | **Cerrada** | Responsabilidades separadas por salida física: Auto-Trim (solo atenuación de headroom) + Peak Limiter (-6 dBFS con 0 dB de *overshoot* digital) + Medidor de GR observable. |
| **OD-04** | Medición del Ceiling (-6 dBFS) | Producto | **Cerrada** | **Sample Peak (-6 dBFS)** en v1.0 por presupuesto de CPU en gama de entrada. |
| **OD-05** | Matriz oficial de interfaces soportadas | Producto | **Cerrada (condicionada a OD-01)** | Prioritarias para soporte oficial v1.0: **Behringer UMC22** y **Behringer UMC404HD** (esta última condicionada a superar `OD-01`). Scarlett y UMC1820 quedan como secundarias/experimentales. |
| **OD-06** | Almacenamiento de archivos WAV | Producto | **Cerrada** | Copia al almacenamiento privado interno coordinada por journal persistente (rollback pre-commit, recuperación post-commit y cuarentena) con downmix a mono `0.5*(L+R)` en ingesta. |
| **OD-07** | Formatos de audio soportados | Producto | **Cerrada** | WAV PCM sin comprimir (`WAVE_FORMAT_PCM` y `WAVE_FORMAT_EXTENSIBLE` con subtipo `KSDATAFORMAT_SUBTYPE_PCM`), mono/estéreo (convertido a mono canónico), 16/24-bit, 44.1 o 48 kHz (misma tasa por canción). |
| **OD-08** | Persistencia de setlists temporales | Producto | **Cerrada** | Se descartan al cerrar la app; consultan dinámicamente la biblioteca; sin conversión a permanente en v1.0. |
| **OD-09** | Ciclo de vida con pantalla apagada y captura | Producto | **Cerrada** | Reproducción y captura simultánea persistentes con pantalla apagada/segundo plano vía *Foreground Service* (`mediaPlayback` + `microphone`, *audio focus* y restricciones API 30–35+ certificadas por matriz), más modo pantalla encendida opcional. |
| **OD-10** | Límite certificado de stems simultáneos | Producto | **Cerrada** | **6 stems mono simultáneos** (incluyendo click track) en el hardware de referencia (Redmi 10). |
| **OD-11** | Duración de corridas de estabilidad (`AC-08`) | Producto | **Cerrada** | **1 hora continua por corrida** (30 min pantalla encendida + 30 min apagada): para cada build de Android certificado se ejecutan 4 corridas (una por combinación de interfaz UMC22/UMC404HD y frecuencia 44.1/48 kHz = 4 horas acumuladas por build con su tamaño de buffer de referencia registrado). Cualquier tamaño de buffer adicional declarado soportado se certifica como unidad adicional con su correspondiente corrida de 1 hora. Decisión aprobada por el Product Owner; el riesgo residual de fatiga prolongada se monitorea observacionalmente (CPU, RAM y temperatura) en `AC-08`. |
| **OD-12** | Criterio de aislamiento entre salidas (`AC-04`) | Producto | **Cerrada** | El aislamiento entre salidas en v1.0 se exige y verifica **exclusivamente en el dominio digital a la salida del motor de audio (antes de la transferencia USB)** con umbral normativo **`≤ -96 dBFS` (*Sample Peak*)** sobre todos los pares de canales no asignados, **sin umbral analógico fijo**. La diafonía analógica propia de la interfaz de audio externa queda excluida del criterio de aceptación del software. Decisión aprobada por el Product Owner. |

---

## 10. Matriz de trazabilidad con el paquete documental

Este documento actúa como fuente normativa para los seis documentos derivados del paquete de ingeniería (indexados con sus versiones y estados vigentes en [`docs/README.md`](./README.md)):

| Elemento del Project Charter | 02. SRS (`v2.13`) | 03. Arquitectura y Diseño (`v1.9`) | 04. Riesgos y Amenazas (`v1.8`) | 05. Contratos de API (`v1.20`) | 06. Wireframes y UI/UX (`v1.16`) | 07. Backlog (`v1.3`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Biblioteca, ingesta WAV (PCM y extensible) y downmix mono | X | X | X | X | X | X |
| Gestión de setlists y control de transporte | X | X | | X | X | X |
| Compatibilidad USB (UMC22 / UMC404HD y spike `OD-01`) | X | X | X | X | | X |
| Modelo de 3 entidades, distinción Stem vs. Entrada Lógica y exclusividad 1:1 | X | X | X | X | X | X |
| Bus de monitoreo, Solo local, click seguro y entrada física | X | X | X | X | X | X |
| Protección dinámica (Auto-Trim + Ceiling -6 dBFS + GR) | X | X | X | X | X | X |
| Ciclo de vida Android (`targetSdk 35`, FGS, AudioFocus) y fallos USB | X | X | X | X | X | X |
| Rendimiento y latencias en Redmi 10 (`AC-08`, `AC-11`, `R-02`, `R-05`–`R-07`) | X | X | X | X | X | X |
| Operación 100% offline e integridad de datos | X | X | X | X | | X |

*Nota arquitectónica:* Al tratarse de una aplicación Android nativa 100% offline, el documento `05. Contratos de API` formaliza los contratos internos entre capas/módulos (UI ↔ Dominio/Servicios ↔ Motor de audio nativo C++ / JNI, telemetría y persistencia local), no una API HTTP/REST.

---

## 11. Control de aprobación e historial de cambios

### 11.1 Registro de aprobación formal

| Versión | Estado | Rol aprobador | Aprobador (Nombre / ID) | Fecha de aprobación | ID de decisión / Acta | Commit Git |
| :---: | :--- | :--- | :--- | :---: | :--- | :--- |
| `1.12` | **Aprobada — Línea base congelada** | Product Owner | Fernan Fortich (Product Owner — `BTL-MP-001`) | 2026-12-13 | `DEC-BL-BTL-MP-001-20261213` | `a18c765` · tag `docs-baseline-v1.0` |

### 11.2 Historial de cambios

| Versión | Fecha | Autor | Descripción |
| :---: | :---: | :--- | :--- |
| `1.8` | 2026-12-09 | Product Owner / Equipo de Ingeniería | Versión base previa al QA documental general (incluía `OD-11` y `OD-12`). |
| `1.9` | 2026-12-13 | Equipo de Ingeniería | Correcciones del QA general (`QA-06`, `QA-07`, `QA-08`, `QA-09`, `QA-10`, `QA-11`, `QA-12`, `QA-13`, `QA-14`): separación explícita entre Canal Fuente de Stem y Canal de Entrada Lógica; fijación de `minSdk 30`/`targetSdk 35`/`compileSdk 35`; aceptación de `WAVE_FORMAT_EXTENSIBLE` con subtipo PCM; armonización de semántica de journal (commit/rollback/cuarentena); alineación estricta de prioridades `R-02`/`R-03` (`P1`), `R-04` (`P0`) y `R-08` (`P2`) con la matriz `P×I` de `04`; corrección de atribución UAC1/Android y retiro de precedente comercial no verificado en `R-01`; sincronización de referencias con `07-backlog.md` y `docs/README.md`; estado de aprobación auditable. |
| `1.10` | 2026-12-13 | Equipo de Ingeniería | Sincronización de versiones del paquete documental tras cierre de `QA-09` y hallazgos `N-01`..`N-09` (`02` v2.11, `03` v1.7, `04` v1.6, `05` v1.18, `06` v1.14, `07` v1.1, `docs/README.md` v1.1). |
| `1.11` | 2026-12-13 | Equipo de Ingeniería | Aclaración de compatibilidad de `dwChannelMask` en `WAVE_FORMAT_EXTENSIBLE` (§3.2.1, `N-12`) y sincronización de versiones del paquete documental tras resolver `N-10`, `N-11` y `N-12` (`02` v2.12, `03` v1.8, `04` v1.7, `05` v1.19, `06` v1.15, `07` v1.2, `docs/README.md` v1.2). |
| `1.12` | 2026-12-13 | Equipo de Ingeniería | Sincronización de versiones del paquete documental tras cierre de `N-13` y completitud de `N-10` (`02` v2.13, `03` v1.9, `04` v1.8, `05` v1.20, `06` v1.16, `07` v1.3, `docs/README.md` v1.3). |
