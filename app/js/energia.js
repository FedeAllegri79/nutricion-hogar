// INTERFAZ PENDIENTE — Gasto energético.
// Las ecuaciones de gasto energético en reposo (TMB), el gasto por actividad y el objetivo de energía para perder grasa
// los define el hilo "ciencia / memoria técnica" con fuentes primarias leídas y una memoria técnica en LaTeX.
// Hasta entonces la app NO calcula nada: usa la meta de energía que cada uno carga a mano y las kcal del reloj.
//
// Contrato que debe cumplir la implementación (lo usan las vistas):
//   gastoReposo(perfil, medicion, fecha) → { kcal, metodo, referencia } | null
//   gastoActividad(actividad, perfil, medicion) → { kcal, metodo, referencia } | null
//   objetivoEnergia(perfil, medicion, fecha) → { kcal, metodo, referencia } | null
// perfil = { sexo: 'm'|'f', nacimiento: 'YYYY-MM-DD', altura_m }, medicion = { peso_kg, grasa_pct }
export const ESTADO = { listo: false, nota: 'Pendiente de la memoria técnica (hilo de ciencia).' };

export function gastoReposo() { return null; }

/** Mientras no haya modelo, solo se usa el gasto que informa el reloj (Garmin / Apple), marcado como tal. */
export function gastoActividad(a) {
  return a?.kcal > 0 ? { kcal: Number(a.kcal), metodo: a.fuente === 'manual' ? 'cargado a mano' : `informado por ${a.fuente}`, referencia: null } : null;
}

export function objetivoEnergia() { return null; }
