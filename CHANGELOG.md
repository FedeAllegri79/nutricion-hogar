# Cambios

## 0.3.8 — 2026-12-14
- Hierro de April (S-V1, decidido por Fede): aviso rojo bajo la RDA (18 mg), ámbar hasta la RDA × 1,8 (32,4 mg) y sin aviso desde ahí; sugiere ferritina en el próximo análisis.
- Registro de supuestos: S-AL1, S-AL4 y S-AL5 aceptados por Fede.

## 0.3.7 — 2026-12-14
- Plan de comidas de 4 semanas para Fede y April (Menú semanal → «Cargar plan de 4 semanas»): 26 recetas con alimentos de la base argentina, vianda de Fede de lunes a viernes con una proteína por semana, almuerzos ovo-lacto variados para April y cenas compartidas. Crea también 4 semanas tipo. Todo se edita plato por plato. Generado por scripts/plan_comidas.py (CONTIENE SUPUESTOS S-PC1 a S-PC3).
- Recetas por tanda: al registrar, botones ½, 1 y 1½ porciones del peso cocido; aviso si la receta no tiene el peso cocido cargado.

## 0.3.6 — 2026-12-07
- Referencias de nutrientes NASEM 2019 (DRI Summary Tables, 19 a 30 años; hilo de ciencia): RDA o AI en las barras de Nutrientes, UL como máximo y CDRR de sodio como «reducir si supera». Los UL de fracción (Mg, niacina, folato, vit E) se comparan solo con suplementos y formas sintéticas; el de vit A preformada no se evalúa (la app no separa esa fracción).
- Avisos de críticos en dieta ovo-lacto (Melina 2016): B12 sin suplemento, hierro (con el dato ×1,8 aparte, S-V1), omega-3 ALA y cociente LA/ALA, vitamina D y yodo sin sal yodada. Promedio de 7 días.
- Nutriente nuevo: ácido linoleico (LA).

## 0.3.5 — 2026-12-07
- Suplementos (spec del hilo de suplementación v0): catálogo Star Nutrition con el aporte de etiqueta por porción, dosis en porciones, «indicado por el médico», envases comprados y stock.
- Avisos A-SU1 a A-SU9 en Hoy y en Suplementos (magnesio de suplementos > 250 mg, vitamina D, omega-3 y B12 de April, creatina y creatinina, 25(OH)D, productos no vegetarianos).
- Lista de compras: suplementos con menos de 7 días de stock.
- Ajuste de energía: no usa los 14 días posteriores al inicio de la creatina (SUPUESTO S-SU1).
- Perfil: «usa sal yodada».

## 0.3.4 — 2026-12-07
- Energía (spec del hilo de ciencia v1): gasto en reposo por Mifflin-St Jeor (alternativas Harris-Benedict revisada, y con % de grasa, MSJ por masa magra y Cunningham), requerimiento EER de NASEM 2023 por categoría de actividad con ± SEPV, objetivo por meta (mantener o bajar con ritmo % del peso por semana) y ajuste por peso real de 14 días, que solo se sugiere.
- Perfil: actividad diaria (PAL), meta y ritmo. Comidas: marca de día incompleto.
- Meta diaria automática de energía que se recalcula con cada dato nuevo (90–100 % del objetivo, SUPUESTO S-E6).

## 0.3.2 — 2026-12-07
- Rutina propuesta v1 (hilo de rutina): bici de Fede martes y jueves, alternativas por persona, sesión opcional de April, tipo «bici o correr», rutina M de movilidad al final de las sesiones, reemplazos de ejercicios de Fede.
- Metas por persona: Fede aeróbico ≥ 250 min, fuerza ≥ 2 d y movilidad ≥ 2 d; April ≥ 150 min equivalentes moderados y fuerza ≥ 2 d.
- Sesiones opcionales y fútbol con alternativa «descanso» no restan al plan si no se hacen. Movilidad y fuerza no suman minutos aeróbicos.
- Perfil: aviso de salud privado (solo en los datos cifrados). La copia de la rutina en el repositorio no lleva datos de salud.

## 0.3.1 — 2026-12-07
- Perfiles: lista de datos para el cálculo de metabolismo y nutrientes (perfil, peso y % de grasa medidos, análisis, suplementos con dosis), con dónde cargar cada uno.

## 0.3.0 — 2026-12-07
- Menú semanal (Comidas → Menú semanal): platos por día y comida, compartidos (cantidad de cada uno) o individuales; quitar un plato solo para una persona; repetir de lunes a viernes (vianda) o toda la semana.
- Semanas tipo reutilizables y «Copiar semana anterior».
- «Cómo viene la semana»: promedio diario previsto contra las metas diarias de nutrientes (solo avisa) y avisos de «no me gusta» (lista por persona en Perfiles).
- Lista de compras: suma de ingredientes crudos del menú (las recetas se escalan por gramos planeados ÷ peso cocido), por sector (verdulería, pollería, supermercado, dietética), con paquetes, tildes, agregados a mano y compartir por WhatsApp.
- Cocinar en tanda: cuántas veces hacer cada receta y sus ingredientes.
- «Lo comí»: registra lo planeado con un toque. Meta semanal «Cumplir el menú planificado» (≥ 80 %) para la competencia.
- Arreglo: tamaño de la flecha de «Volver».

## 0.2.0 — 2026-12-07
- Rutinas de fuerza (plantillas A/B/C) con cargas por persona, exclusiones y reemplazos, y doble progresión: al registrar desde el plan se proponen series × reps × kg.
- Plan semanal con hora, rutina, distancia, plan de lluvia, alternativa por persona y marca SUPUESTO. Botón para cargar la rutina propuesta v0.
- Energía de actividades por MET (Compendio 2024) cuando el reloj no informa kcal. Metas semanales OMS: minutos equivalentes moderados y días de fuerza.
- GitHub Actions: checkout con actions/checkout (el repositorio es privado).

## 0.1.0 — 2026-12-07
- Primera versión (fase 1): comidas pesadas, alimentos de USDA / Open Food Facts / propios, recetas, 39 nutrientes, actividad con plan semanal, cuerpo, suplementos, análisis, metas, puntos, rachas, desafíos y ranking. Sincronización cifrada heredada de finanzas-hogar.
- Pendiente de la memoria técnica: gasto energético y referencias de nutrientes.
