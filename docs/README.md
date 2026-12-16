# Paquete Documental de Ingeniería — BackTrack Live Multitrack Player (`BTL-MP-001`)

| Campo | Valor |
| :--- | :--- |
| **Project ID** | `BTL-MP-001` |
| **Proyecto** | BackTrack Live Multitrack Player *(nombre provisional — MVP v1.0)* |
| **Índice** | `docs/README.md` (`v1.4`) |
| **Fecha de actualización** | 14 de diciembre de 2026 |
| **Estado del repositorio** | Línea base funcional v1.0 aprobada y congelada (`DEC-BL-BTL-MP-001-20261213`, `2026-12-13`, tag `docs-baseline-v1.0`) + Actualización visual aprobada en `06-wireframes-ui-ux.md` `v1.17` (`DEC-CR-D06-02-20261214`, `2026-12-14`, sin cambios funcionales, SRS ni API) |
| **Plataforma objetivo** | Android nativo (`minSdk 30`, `targetSdk 35`, `compileSdk 35`, Kotlin + C++17/20 vía JNI/NDK, 100% *offline*) |
| **Hardware de referencia** | Xiaomi Redmi 10 (MediaTek Helio G88, ARM64-v8a, 4 GB RAM, eMMC) + Behringer UMC22 / UMC404HD |

---

## 1. Autoridad y jerarquía normativa

En caso de conflicto entre documentos, prevalece el documento de mayor jerarquía salvo que se apruebe una solicitud formal de cambio (CR) por el **Product Owner**:

```text
01. Project Charter (Alcance, no-objetivos, decisiones OD-*, criterios AC-*)
 └── 02. SRS (Requisitos normativos DAT, RF, ERR, RNF, INT)
      ├── 04. Riesgos y Amenazas (STRIDE, matriz estricta P×I, controles CTRL-*)
      └── 03. Arquitectura y Diseño (Módulos, hilos RT, Triple-Buffer, Room v1, FGS/SDK 35)
           ├── 05. Contratos de API e Interfaces Internas (API-01..API-14, TST-API-*)
           ├── 06. Wireframes y Diseño UI/UX (UI-01..UI-13, Modo Escenario)
           └── 07. Backlog de Ingeniería y Plan de Entrega (EP-00..EP-07, BKL-*)
```

---

## 2. Índice maestro de documentos vigentes

| # | Documento | Archivo | Versión | Estado de revisión | Estado de aprobación | Responsable |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- |
| **01** | **Visión y Alcance (Project Charter)** | [`01-vision-y-alcance.md`](./01-vision-y-alcance.md) | **`1.12`** | Verificado por QA (`QA-01`..`QA-14`, `N-01`..`N-13` cerrados) | **Aprobada formalmente — Línea base congelada** (`DEC-BL-BTL-MP-001-20261213`, `2026-12-13`, Fernan Fortich) | Product Owner / Ingeniería |
| **02** | **Especificación de Requisitos (SRS)** | [`02-srs.md`](./02-srs.md) | **`2.13`** | Verificado por QA (`QA-01`..`QA-14`, `N-01`..`N-13` cerrados) | **Aprobada formalmente — Línea base congelada** (`DEC-BL-BTL-MP-001-20261213`, `2026-12-13`; criterio `RNF-09` en `DEC-RNF-09-20261209`) | Product Owner / Ingeniería |
| **03** | **Arquitectura y Diseño del Sistema** | [`03-arquitectura.md`](./03-arquitectura.md) | **`1.9`** | Verificado por QA (`QA-01`..`QA-14`, `N-01`..`N-13` cerrados) | **Aprobada formalmente — Línea base congelada** (`DEC-BL-BTL-MP-001-20261213`, `2026-12-13`, Fernan Fortich) | Ingeniería / Arquitectura |
| **04** | **Riesgos y Modelado de Amenazas** | [`04-riesgos-amenazas.md`](./04-riesgos-amenazas.md) | **`1.8`** | Verificado por QA (`QA-01`..`QA-14`, `N-01`..`N-13` cerrados) | **Aprobada formalmente — Línea base congelada** (`DEC-BL-BTL-MP-001-20261213`, `2026-12-13`, Fernan Fortich) | Ingeniería / Seguridad |
| **05** | **Contratos de API e Interfaces Internas** | [`05-contratos-api.md`](./05-contratos-api.md) | **`1.20`** | Verificado por QA (`QA-01`..`QA-14`, `N-01`..`N-13` cerrados; `AC-D05-14` cumplido) | **Aprobada formalmente — Línea base congelada** (`DEC-BL-BTL-MP-001-20261213`, `2026-12-13`, Fernan Fortich) | Ingeniería / Arquitectura |
| **06** | **Wireframes y Diseño UI/UX** | [`06-wireframes-ui-ux.md`](./06-wireframes-ui-ux.md) | **`1.17`** | Verificado por QA (`QA-01`..`QA-14`, `N-01`..`N-13` cerrados) + Contraste WCAG 2.1 (`CR-D06-02`) | **Aprobada formalmente — Actualización visual (`DEC-CR-D06-02-20261214`, `2026-12-14`, Fernan Fortich; sin impacto funcional/SRS/API sobre `DEC-BL-BTL-MP-001-20261213`)** | Producto / UI/UX |
| **07** | **Backlog de Ingeniería y Plan de Entrega** | [`07-backlog.md`](./07-backlog.md) | **`1.3`** | Verificado por QA (`QA-12`, `QA-14`, `N-01`..`N-13` cerrados) | **Aprobada formalmente — Línea base congelada** (`DEC-BL-BTL-MP-001-20261213`, `2026-12-13`, Fernan Fortich) | Product Owner / Ingeniería |

---

## 3. Gates técnicos y decisiones clave vigentes

| Gate / Decisión | Estado | Impacto operativo |
| :--- | :---: | :--- |
| **`DEC-BL-BTL-MP-001-20261213`** — Aprobación formal y congelación de línea base documental v1.0 | **Aprobada (`2026-12-13`)** | Aprobador: **Fernan Fortich (Product Owner — `BTL-MP-001`)**. Commit técnico verificado: `a18c765`; tag Git anotado de congelación: `docs-baseline-v1.0` en `main`. Toda modificación posterior exige solicitud formal de cambio (CR). |
| **`DEC-CR-D06-02-20261214`** — Actualización de identidad visual en `06-wireframes-ui-ux.md` (`v1.17`) | **Aprobada (`2026-12-14`)** | Aprobador: **Fernan Fortich (Product Owner — `BTL-MP-001`)**. Incorpora la paleta mate arquitectónica del prototipo, tipografía **Typold + Jost** (*offline* con fallback Android a Jost SIL OFL) y matriz verificada WCAG 2.1. **Alcance estrictamente visual**: no modifica `01`–`05` ni `07`, ni requisitos funcionales, SRS ni contratos `API-*`. |
| **`OD-01`** — Acceso USB multicanal (`UMC404HD`, 4 salidas) | **Abierto — Gate obligatorio** | `UMC22` (2 salidas) está habilitada para implementación y certificación sin bloqueo. La arquitectura y certificación de 4 salidas (`UMC404HD`) permanecen condicionadas al cierre del *spike* físico `BKL-001` (`03` §5.3). |
| **`OD-12`** — Aislamiento entre salidas (`RNF-09`, `AC-04`) | **Cerrado (`DEC-RNF-09-20261209`)** | Verificado exclusivamente en dominio digital pre-USB (`DigitalTapSink`, `≤ -96 dBFS` *Sample Peak*), sin umbral analógico fijo. |
| **Gobernanza de aprobaciones (`QA-14`)** | **Activa** | Ningún documento puede declararse "Aprobado" o "Línea base congelada" sin registrar aprobador, fecha, ID de decisión/acta y commit Git verificable en su tabla de aprobación formal y en este índice. |

---

## 4. Reglas de mantenimiento documental
1. Todo cambio de versión en cualquier documento `01`–`07` **DEBE** actualizar su tabla de historial de cambios, sincronizar las referencias cruzadas en los demás documentos afectados y actualizar la tabla de la Sección 2 de este `README.md`.
2. Todo cambio aprobado **DEBE** registrarse mediante commit en Git sobre la rama correspondiente para mantener trazabilidad auditable.
