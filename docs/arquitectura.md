# Arquitectura

Rev. 0 · 2026-12-07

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
| `energia.js` | **Interfaz pendiente**: gasto en reposo, por actividad y objetivo de energía |
| `referencias.js` | **Interfaz pendiente**: ingestas de referencia desde `data/referencias.json` |
| `forms.js` | Formularios y buscador de alimentos |
| `views.js` | Pantallas |
| `ui.js`, `util.js` | Componentes y utilidades (de finanzas) |

## 3. Modelo de datos

Unidades: masa en g (alimentos) y kg (cuerpo), altura en m, energía en kcal con su equivalente en kJ (1 kcal = 4,184 kJ), nutrientes en g / mg / µg según `nutrientes.js`, tiempo en min.

| Colección | Campos principales |
|---|---|
| `perfiles` | id `fede`/`april`; `sexo` (m/f), `nacimiento`, `altura_m`, `dieta` (omnivora/ovolacto), `objetivo` |
| `alimentos` | `nombre`, `nombreOrig`, `marca`, `fuente` (usda/off/argenfoods/propio), `fuenteId`, `codigo`, `n` {nutriente: valor por 100 g}, `porciones` [{nombre, g}], `vegetariano` |
| `recetas` | `nombre`, `items` [{alimentoId, g}], `pesoFinal_g`, `porciones` |
| `registros` | `persona`, `fecha`, `comida`, `tipo` (alimento/receta), `refId`, `g`, `nota` |
| `suplementos` | `persona`, `nombre`, `dosis` (unidades/día), `diario`, `desde`, `hasta`, `n` {nutriente: valor por unidad} |
| `tomas` | id `<suplemento>_<fecha>`; `tomado` (excepción al "todos los días") |
| `actividades` | `persona`, `fecha`, `tipo`, `dur_min`, `rpe` (CR-10), `distancia_km`, `fc_media`, `kcal`, `fuente` (manual/garmin/apple), `series` [{ejercicio, series, reps, kg}] |
| `plan` | `persona` (fede/april/ambos), `dia` (0 = lunes), `tipo`, `dur_min`, `modo` (autonoma/depende), `alternativa` |
| `mediciones` | `persona`, `fecha`, `peso_kg`, `grasa_pct`, `cintura_cm`, `fuente` |
| `habitos` | id `<persona>_<fecha>`; `agua_l`, `pasos`, `sueno_h`, `alcohol_u` |
| `metas` | `persona`, `periodo` (dia/semana), `tipo`, `nutId`/`campo`/`actividad`, `min`, `max`, `peso`, `desde`, `hasta`, `pausada`, `nota` |
| `desafios` | `semana` (lunes), `titulo`, `tipo` (actividad/nutriente/registro/manual), parámetros, `puntos`, `premio`, `ganador` |
| `analisis` | `persona`, `fecha`, `marcador`, `valor`, `unidad`, `refMin`, `refMax`, `lab` |
| `config` | nombres, API key USDA, umbral de racha |

Una ausencia de dato **no es cero**: los alimentos guardan solo los nutrientes que informa la fuente, y la pantalla de nutrientes muestra qué fracción de lo comido tiene dato.

## 4. Competencia

Decisión de diseño (no es un valor científico), para que sea justa con metas distintas: cada uno compite contra **sus propias metas**.

- Cumplimiento de una meta con rango $[\min, \max]$: $c = 1$ dentro del rango; $c = v/\min$ debajo; $c = \max/v$ arriba.
- Puntaje diario: $\text{pts}_d = \operatorname{round}\!\left(100 \cdot \dfrac{\sum_i w_i c_i}{\sum_i w_i}\right)$ sobre las metas diarias vigentes ($w_i$ = peso). Sin registros, las metas de nutrientes cuentan $c = 0$.
- Semana: $\sum \text{pts}_d$ + metas semanales ($100 \cdot w \cdot c$) + desafíos (los puntos van al ganador; mitad cada uno si empatan).
- Mes: suma de las semanas cuyo lunes cae en el mes.
- Racha: días seguidos con $\sum w c / \sum w \ge$ umbral (80 % por defecto, configurable).
- Plan semanal: una sesión "depende de otros" (fútbol, pádel) se cumple también con su alternativa (bici); una sesión hecha otro día de la misma semana cuenta como "movida".

## 5. Pantallas

Pestañas: **Hoy · Comidas · Actividad · Competencia · Más**. La barra superior cambia de día (o de semana en Actividad y Competencia). Cada pantalla tiene selector Fede / April: los dos ven todo.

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
