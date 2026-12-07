# Arquitectura

Rev. 1 · 2026-12-07 (rutina de fuerza, MET y metas OMS)

## 1. Base técnica (heredada de finanzas-hogar)

- **PWA estática**: HTML + CSS + JavaScript (módulos ES) sin frameworks ni paso de build. Se publica `app/` en GitHub Pages con GitHub Actions, solo si pasan las pruebas.
- **Local primero**: el estado vive en IndexedDB; el service worker guarda los archivos para usarla sin conexión.
- **Sincronización**: `datos/nutricion.enc.json` en el repositorio **privado** `nutricion-datos`, cifrado en el teléfono con AES-256-GCM (clave derivada con PBKDF2-SHA256, 310 000 iteraciones). Ciclo bajar → descifrar → fusionar → cifrar → subir, con el `sha` como control de concurrencia.
- **Fusión por registro**: cada registro lleva `id`, `updatedAt` (reloj híbrido), `by` y, si se borró, `deleted: true`. Gana el `updatedAt` más alto; `config` se fusiona por clave.
- Estilo visual: el mismo de finanzas-hogar (paleta pastel, claro/oscuro, hojas inferiores).

## 2. Módulos (`app/js/`)

| Archivo | Responsabilidad |
|---|---|
| `app.js` | Arranque, pestañas, barra de día/semana, botón + |
| `ctx.js` | Navegación: pantalla, día elegido, persona que se mira |
| `store.js` | Estado, colecciones, IndexedDB, reloj híbrido, fusión, `db()` |
| `sync.js`, `crypto.js` | Sincronización cifrada (sin cambios respecto de finanzas, salvo rutas) |
| `nutrientes.js` | Catálogo de 39 nutrientes con unidad y mapeo a USDA y Open Food Facts |
| `alimentos.js` | Clientes de USDA FDC y Open Food Facts; conversión de unidades |
| `calc.js` | **Todos los cálculos** (puros, probados con Node): composición, recetas, totales, cumplimiento, puntos, rachas, plan semanal, desafíos, tendencia de peso |
| `energia.js` | Gasto por actividad con MET del Compendio 2024 (`data/met_v0.json`, hilo de ciencia) e intensidad OMS; gasto en reposo y objetivo **pendientes** |
| `rutina.js` | Importa la rutina propuesta (`data/rutina_v1.json`, hilo de rutina) al plan, rutinas (A/B/C y movilidad M) y metas semanales por persona |
| `referencias.js` | **Interfaz pendiente**: ingestas de referencia desde `data/referencias.json` |
| `forms.js` | Formularios y buscador de alimentos |
| `views.js` | Pantallas |
| `ui.js`, `util.js` | Componentes y utilidades (de finanzas) |

## 3. Modelo de datos

Unidades: masa en g (alimentos) y kg (cuerpo), altura en m, energía en kcal con su equivalente en kJ (1 kcal = 4,184 kJ), nutrientes en g / mg / µg según `nutrientes.js`, tiempo en min.

| Colección | Campos principales |
|---|---|
| `perfiles` | id `fede`/`april`; `sexo` (m/f), `nacimiento`, `altura_m`, `dieta` (omnivora/ovolacto), `objetivo` |
| `alimentos` | `nombre`, `nombreOrig`, `marca`, `fuente` (sara2/argenfoods/usda/off/propio), `fuenteId`, `codigo`, `n` {nutriente: valor por 100 g}, `origen` {nutriente: código de origen, solo base argentina}, `heredaDe`, `grupo`, `nota`, `porciones` [{nombre, g}], `vegetariano` |
| `recetas` | `nombre`, `items` [{alimentoId, g}], `pesoFinal_g`, `porciones` |
| `registros` | `persona`, `fecha`, `comida`, `tipo` (alimento/receta), `refId`, `g`, `nota` |
| `suplementos` | `persona`, `nombre`, `dosis` (unidades/día), `diario`, `desde`, `hasta`, `n` {nutriente: valor por unidad} |
| `tomas` | id `<suplemento>_<fecha>`; `tomado` (excepción al "todos los días") |
| `actividades` | `persona`, `fecha`, `tipo`, `dur_min`, `rpe` (CR-10), `distancia_km`, `fc_media`, `kcal`, `fuente` (manual/garmin/apple), `series` [{ejercicio, series, reps, kg}] |
| `plan` | `persona` (fede/april/ambos), `dia` (0 = lunes), `hora`, `tipo`, `plantilla`, `dur_min`, `distancia_km`, `modo` (autonoma/depende), `alternativa` (tipo, texto o {fede, april}), `clima`, `supuesto` |
| `plantillas` | Rutinas de fuerza: `nombre`, `ejercicios` [{ejercicio, series, reps (rango: "8-15", "20-45 s", "30-40 m", "c/lado"), kg {fede, april}, descanso_s, regla_progresion, excluir_para, reemplazo_fede, reemplazo_april, estado}] |
| `mediciones` | `persona`, `fecha`, `peso_kg`, `grasa_pct`, `cintura_cm`, `fuente` |
| `habitos` | id `<persona>_<fecha>`; `agua_l`, `pasos`, `sueno_h`, `alcohol_u` |
| `metas` | `persona`, `periodo` (dia/semana), `tipo`, `nutId`/`campo`/`actividad`, `min`, `max`, `peso`, `desde`, `hasta`, `pausada`, `nota` |
| `desafios` | `semana` (lunes), `titulo`, `tipo` (actividad/nutriente/registro/manual), parámetros, `puntos`, `premio`, `ganador` |
| `analisis` | `persona`, `fecha`, `marcador`, `valor`, `unidad`, `refMin`, `refMax`, `lab` |
| `config` | nombres, API key USDA, umbral de racha |

Una ausencia de dato **no es cero**: los alimentos guardan solo los nutrientes que informa la fuente, y la pantalla de nutrientes muestra qué fracción de lo comido tiene dato.

### Suplementos (v0.3.5, `suplementos.js`)
- Catálogo `data/suplementos_v0.json`; suplemento: {productoId, dosis = porciones/día, n = aporte por porción, indicacion_medica, envases, unidades_envase, porcion}.
- La fracción de suplementos ya está separada en `totalesDia().desdeSup`: los UL de fracción «suplemento» se comparan contra ella (A-SU1).

### Menú y compras (v0.3.0, `menu.js` puro + `menu-ui.js`)
- `menu`: {fecha, comida, persona, tipo, refId, g, grupo}. Compartido = un registro por persona con el mismo `grupo`.
- `semanas`: semanas tipo {nombre, persona|null, items[{dow, comida, persona, tipo, refId, g, grupo}]}.
- `compras`: tildes `<lunes>_<alimentoId>` y agregados a mano `<lunes>_m_<uid>`.
- Alimentos suman `sector`, `paquete_g`, `paqueteNombre`; perfiles suman `noMeGusta[]`; registros pueden llevar `menuId`.
- Un ítem del menú cuenta como comido si hay un registro con su `menuId` o del mismo alimento, persona, fecha y comida.

## 4. Competencia

Decisión de diseño (no es un valor científico), para que sea justa con metas distintas: cada uno compite contra **sus propias metas**.

- Cumplimiento de una meta con rango $[\min, \max]$: $c = 1$ dentro del rango; $c = v/\min$ debajo; $c = \max/v$ arriba.
- Puntaje diario: $\text{pts}_d = \operatorname{round}\!\left(100 \cdot \dfrac{\sum_i w_i c_i}{\sum_i w_i}\right)$ sobre las metas diarias vigentes ($w_i$ = peso). Sin registros, las metas de nutrientes cuentan $c = 0$.
- Semana: $\sum \text{pts}_d$ + metas semanales ($100 \cdot w \cdot c$) + desafíos (los puntos van al ganador; mitad cada uno si empatan).
- Mes: suma de las semanas cuyo lunes cae en el mes.
- Racha: días seguidos con $\sum w c / \sum w \ge$ umbral (80 % por defecto, configurable).
- Plan semanal: una sesión "depende de otros" (fútbol, pádel) se cumple también con su alternativa (bici); una sesión hecha otro día de la misma semana cuenta como "movida".

### Actividad: energía, intensidad y progresión

- Energía de una sesión: kcal del reloj si existen; si no, $E = \text{MET} \cdot 3{,}5 \cdot m / 200$ kcal/min con $m$ = último peso medido (neta para sumar al reposo: $(\text{MET}-1)$). MET del Compendio 2024 (Herrmann et al., J Sport Health Sci 13(1):6-12); la bici elige la fila por velocidad = distancia ÷ duración. Sin peso, sin distancia (bici) o sin MET para el tipo, no se estima.
- Metas semanales OMS 2020 (p. 32): minutos equivalentes moderados ≥ 150 (1 min vigoroso, MET ≥ 6, = 2 moderados: SUPUESTO S-R8; la fuerza no suma: S-R9) y días de fuerza ≥ 2.
- Doble progresión (S-R2): misma pesa hasta el tope del rango en todas las series; luego pesa siguiente (6 → 8 → 10 kg) y piso del rango; con 10 kg, variante unilateral o tempo. Al registrar desde el plan, la app propone series × reps × kg y aplica exclusiones y reemplazos por persona.

## 5. Pantallas

Pestañas: **Hoy · Comidas · Actividad · Competencia · Más**. Actividad → Plan semanal → Rutinas de fuerza. La barra superior cambia de día (o de semana en Actividad y Competencia). Cada pantalla tiene selector Fede / April: los dos ven todo.

## 6. Interfaces con el hilo de ciencia

- `energia.js`: `gastoReposo(perfil, medicion, fecha)`, `gastoActividad(actividad, perfil, medicion)`, `objetivoEnergia(perfil, medicion, fecha)` → `{kcal, metodo, referencia}` o `null`. Hoy devuelven `null` (salvo las kcal que informa el reloj).
- `data/referencias.json`: lista de valores `{nut, sexo, edadMin, edadMax, dieta, tipo (RDA/AI/EAR/UL/PRI), valor, unidad, cita}`. Vacío hasta que la memoria técnica lo complete con fuentes leídas.
- La lista de nutrientes críticos en dieta vegetariana (`CRITICOS_VEG`) es provisoria (SUPUESTO S-04).

## 7. Integraciones y roadmap

| Fase | Contenido |
|---|---|
| **1 (esta)** | Todo lo de arriba, con carga manual de actividad y mediciones |
| 2 | Referencias DRI/EFSA y gasto energético (memoria técnica) · alertas de posibles deficiencias (ingesta sostenida bajo referencia, más análisis de sangre) · ARGENFOODS importada · cámara para código de barras (Safari en iPhone no tiene `BarcodeDetector`: requiere una librería, a verificar) |
| 3 | **Garmin** (reloj de Fede y balanza Index): la API personal de Garmin necesita un paso del lado servidor; propuesta: GitHub Action programada en el repo privado que baja actividades, peso y % de grasa y los deja cifrados para que la app los fusione. A verificar condiciones de la API antes de implementar · **Apple Salud** (April): exportación con un Atajo de iOS a un archivo que la app importa (las PWA no leen HealthKit) |
| 4 | Planificador de comidas y lista de compras desde recetas · informes mensuales en PDF |
