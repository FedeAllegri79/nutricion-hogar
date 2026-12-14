# Registro de supuestos y pendientes

| ID | Dato | Valor adoptado | Justificación / fuente | Impacto | Estado |
|---|---|---|---|---|---|
| S-01 | Gasto energético (TMB, actividad, objetivo) | No se calcula; meta de energía manual y kcal del reloj | Lo define la memoria técnica con fuentes primarias | Sin objetivo automático de energía | a definir |
| S-02 | Ingestas de referencia de nutrientes | Tabla vacía (`data/referencias.json`) | Lo carga la memoria técnica (DRI, EFSA, OMS/FAO) con cita | Sin % de referencia ni alertas de deficiencia | a definir |
| S-03 | Números de nutriente USDA FDC y claves/unidades de Open Food Facts | Los de `nutrientes.js` (ej. 208 energía, 203 proteína, 418 B12; OFF en g por 100 g) | Documentación pública de cada API; no se pudo llamar a las APIs desde el entorno de desarrollo (red bloqueada) | Un número o unidad errónea muestra mal ese nutriente | a verificar con respuestas reales |
| S-04 | Nutrientes críticos en dieta ovo-lacto vegetariana | B12, hierro, zinc, yodo, calcio, vitamina D, omega-3 (ALA, EPA, DHA), proteína | Lista de trabajo; confirmar con la memoria técnica | Qué se destaca en Hoy para April | a verificar |
| S-05 | Criterio de puntaje de la competencia | $c = v/\min$ debajo, $\max/v$ arriba, 1 en rango; promedio ponderado | Decisión de diseño de la app (docs/arquitectura.md §4) | Quién gana | a validar con Fede y April |
| S-06 | Suavizado de la tendencia de peso | Media móvil exponencial, α = 0,1 | Decisión de visualización | Solo el gráfico | a validar |
| S-07 | Energía en kcal | Se guarda en kcal y se muestra también en kJ (1 kcal = 4,184 kJ, caloría termoquímica) | Todas las fuentes de alimentos y relojes informan kcal | Ninguno en el cálculo | a confirmar con Fede (preferencia SI) |
| S-08 | Perímetro de cintura en cm | cm | Unidad habitual de la cinta | Ninguno | a confirmar |
| S-09 | Rutina propuesta v1 (plan, rutinas A/B/C y movilidad M, cargas, horarios, alternativas por persona) | `app/data/rutina_v1.json` (copia sin datos de salud) | Hilo de rutina; supuestos S-R1 a S-R11 en ese archivo | Plan y metas de actividad | a verificar (se ven con badge SUPUESTO y son editables) |
| S-10 | MET por actividad | `app/data/met_v0.json` (Compendio 2024); pádel = tenis dobles 15680, 6,0 MET (confirmado por Fede) | Hilo de ciencia | kcal estimadas e intensidad | cerrado |
| S-11 | Referencias | NASEM 2019 cargadas (v0.3.6, solo 19-30 años); EFSA solo como comparación en el hilo de ciencia | El hilo de ciencia las entregó como provisorias (falta NASEM, sodio y UL; vitamina A en RE ≠ RAE) | Sin % de referencia | a definir |
| S-12 | Lista de compras | Gramos crudos redondeados hacia arriba a 10 g; receta escalada por g planeados ÷ peso cocido cargado (si falta, peso crudo) | Decisión de diseño | Cantidades a comprar | a verificar con el uso |
| S-13 | Meta del menú | ≥ 80 % de los ítems del menú registrados (días ≤ hoy), peso 1 | Mismo criterio que el plan semanal | Puntos semanales | a confirmar con Fede |
| S-E1 | Energía por kg de peso perdido | 7000 kcal/kg | Garthe et al. 2011 p. 99 (hilo de ciencia, spec_energia_v1) | Déficit y ajuste adaptativo | a verificar |
| S-E2 | Suavizado del peso | Media móvil exponencial α = 0,1 (misma que S-06) | Criterio de método | Ajuste adaptativo | a definir |
| S-E3 | Propuesta de categoría de actividad (PAL) | No implementada: la elige cada uno | NASEM p. 147: no hay herramienta válida | Objetivo de energía | a aprobar por Fede |
| S-E4 | Tope de cambio semanal del objetivo | Sin aplicar: el ajuste solo se muestra como sugerencia | Sin fuente | Objetivo de energía | a definir |
| S-E6 | Rango de la meta automática de energía | 90 % a 100 % del objetivo | Decisión de diseño de la app (puntaje) | Puntos diarios | a confirmar con Fede |
| S-AL1 | Licencia ARGENFOODS en repo público | Se incluye la tabla completa (471 alimentos, sin recortes) con su cita | Condiciones de uso UNLu: uso no comercial, "sin mutilaciones", citando autores y referencia electrónica | Si la UNLu lo objeta, mover `alimentos_ar_v0.json` al repo privado de datos | aceptado por Fede (2026-12-14) |
| S-AL3 | Micronutrientes de cortes ARGENFOODS | Los nutrientes que el corte no tiene medidos se heredan del promedio SARA 2 de su categoría (marcados `H`) | SARA 2, nota de la Tabla 7 (magros, semigrasos, grasos) | Fe, Zn, B12, etc. de cada corte = promedio de la categoría, no medidos en ese corte | a verificar con datos por corte |
| S-AL4 | Categoría de cortes que la nota de SARA 2 no nombra (colita, corazón y tapa de cuadril, marucha, brazuelo, pecho, bife sin especificar, costilla) | La de grasa medida más cercana al promedio crudo (magros 5,5 g; semigrasos 10,1 g; grasos 14,4 g) | Criterio de diseño | Qué promedio heredan | aceptado por Fede (2026-12-14) |
| S-AL5 | Estado de los cortes INTA (gordura 1 y 2) y de cerdo/cordero/pollo con notas (1)–(3) | Crudos | ARGENFOODS (CarnesAG.xls, notas 4 y 5, y Fuentes.htm): cortes de novillos a pasto sin grasa externa, datos del INTA Castelar; no indica si son crudos o cocidos. Esos cortes solo traen grasa total | Heredan del promedio crudo | aceptado por Fede (2026-12-14) |
| S-AL6 | Suplementos de SARA 2 (Tabla 26) | Excluidos de la base de la app | Vienen cada 100 unidades, no cada 100 g; los maneja el módulo de suplementos | 24 ítems | cerrado |
| S-SU | Suplementos (S-SU1 a S-SU8) | Ver `app/data/suplementos_v0.json` → supuestos | Hilo de suplementación | Avisos, stock y ajuste de energía | a verificar |
| S-V1 | Factor de hierro ×1,8 para vegetarianos | Rojo < RDA 18 mg; ámbar entre 18 y 32,4 mg (RDA × 1,8); verde ≥ 32,4 mg; sugerir ferritina | IOM 2001 vía Melina 2016 p. 1971 (datos limitados) | Aviso de hierro de April | cerrado (Fede 2026-12-13) |
| S-V3 | Alertas de críticos | Promedio de los últimos 7 días con comidas registradas | Criterio de la app | Avisos de Hoy | a confirmar |
| S-PC1 | Objetivo de energía del plan de comidas | Fede 2439 kcal/d, April 2333 kcal/d | EER NASEM 2023 (categoría activo) con el punto medio de los rangos de talla y peso declarados; Fede −1,0 %/sem | Gramos del plan v0 | a verificar con peso y talla medidos |
| S-PC2 | Peso de las recetas del plan | Suma de crudos | No hay peso cocido medido | Porciones del plan | a verificar al cocinar |
| S-PC3 | Gustos | Lista de Fede del 2026-12-07; la de April no se cargó | /menu-comidas | Platos del plan | a completar |
