// Alertas de nutrientes contra las referencias NASEM y reglas de nutrientes críticos en dieta ovo-lacto
// (hilo de ciencia, spec_vegetariana_v1.md; fuente Melina et al., J Acad Nutr Diet 2016;116:1970-80).
// Funciones puras: reciben db, la función de referencia y el perfil.
import { D } from './util.js';
import { NUT } from './nutrientes.js';
import { totalesDia, suplementosDelDia } from './calc.js';

/** Factor de hierro para vegetarianos (IOM 2001, citado por Melina p. 1971): se muestra, no se aplica (SUPUESTO S-V1). */
export const FACTOR_FE_VEG = 1.8;

/** Promedio diario de los últimos `dias` días con comidas registradas: total, de suplementos y de alimentos. */
export function promedioReciente(persona, fecha, db, dias = 7) {
  const tot = {}, sup = {}; let n = 0, b12sup = false;
  for (let i = 0; i < dias; i++) {
    const f = D.addDays(fecha, -i), t = totalesDia(persona, f, db);
    if (suplementosDelDia(persona, f, db).some((s) => s.n?.b12 > 0)) b12sup = true;
    if (!t.registros.length) continue;
    n++;
    for (const k in t.total) tot[k] = (tot[k] || 0) + t.total[k];
    for (const k in t.desdeSup) sup[k] = (sup[k] || 0) + t.desdeSup[k];
  }
  const div = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, n ? v / n : 0]));
  const T = div(tot), S = div(sup);
  const A = Object.fromEntries(Object.keys(T).map((k) => [k, T[k] - (S[k] || 0)]));
  return { dias: n, total: T, sup: S, alimentos: A, b12sup };
}

const fmt = (x, d = 1) => String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ',');

/** Alertas del día: UL superados (hoy), sodio sobre la CDRR (hoy) y, si la dieta es ovo-lacto, críticos con el promedio de 7 días.
 *  ref(nutId) → { RDA, AI, UL, CDRR } ya filtrado por sexo, edad y unidad; fraccionUL(v) → 'total'|'suplemento'|'preformada'. */
export function alertasNutrientes(persona, fecha, db, perfil, ref, fraccionUL) {
  const out = [];
  const add = (id, nivel, texto) => out.push({ id, nivel, texto });
  const hoy = totalesDia(persona, fecha, db);
  if (hoy.registros.length || hoy.suplementos.length) {
    for (const id of Object.keys(NUT)) {
      const r = ref(id), ul = r.UL;
      if (ul) {
        const fr = fraccionUL(ul);
        const v = fr === 'suplemento' ? hoy.desdeSup[id] || 0 : fr === 'total' ? hoy.total[id] || 0 : null;
        if (v != null && v > ul.valor) add(`UL-${id}`, 'rojo', `${NUT[id].n}: ${fmt(v)} ${ul.unidad}${fr === 'suplemento' ? ' de suplementos o formas sintéticas' : ''} supera el límite superior tolerable (${fmt(ul.valor)} ${ul.unidad}, NASEM).`);
      }
      if (r.CDRR && (hoy.total[id] || 0) > r.CDRR.valor) add(`CDRR-${id}`, 'amarillo', `${NUT[id].n}: ${fmt(hoy.total[id], 0)} ${r.CDRR.unidad}. ${r.CDRR.nota || ''} (NASEM).`);
    }
  }
  if (perfil?.dieta !== 'ovolacto') return out;
  const p = promedioReciente(persona, fecha, db, 7);
  if (!p.dias) return out;
  const base = `promedio de ${p.dias} día${p.dias > 1 ? 's' : ''}`;
  const rec = (id) => ref(id).RDA || ref(id).AI;
  // Prioridad 1: B12 de alimentos bajo la referencia y sin suplemento de B12 registrado
  const b = rec('b12');
  if (b && (p.alimentos.b12 || 0) < b.valor && !p.b12sup) add('V-B12', 'rojo', `B12 de alimentos ${fmt(p.alimentos.b12 || 0)} µg/día (${base}) bajo la ${b.tipo} de ${fmt(b.valor)} µg y sin suplemento registrado. Análisis sugeridos: B12 sérica, ácido metilmalónico u holo-TC (Melina 2016, p. 1972).`);
  // Prioridad 1: hierro; el factor ×1,8 se muestra como dato aparte (S-V1)
  const fe = rec('fe');
  // S-V1 (Fede 2026-12-13): rojo < RDA; ámbar entre la RDA y la RDA × 1,8 (IOM 2001 para vegetarianos, vía Melina 2016 p. 1971); verde desde ahí.
  const feV = p.total.fe || 0, feVeg = fe ? fe.valor * FACTOR_FE_VEG : 0;
  if (fe && feV < feVeg) add('V-FE', feV < fe.valor ? 'rojo' : 'amarillo', `Hierro ${fmt(feV)} mg/día (${base}) ${feV < fe.valor ? `bajo la ${fe.tipo} de ${fmt(fe.valor)} mg` : `sobre la ${fe.tipo} de ${fmt(fe.valor)} mg pero bajo ${fmt(feVeg)} mg, el valor ×1,8 para vegetarianos (IOM 2001, datos limitados según Melina 2016)`}. Suman la vitamina C y los ácidos orgánicos; restan fitatos y polifenoles. En el próximo análisis, pedir ferritina.`);
  // Prioridad 2: omega-3 ALA y cociente LA/ALA ≤ 4:1
  const al = rec('ala');
  if (al && (p.total.ala || 0) < al.valor) add('V-ALA', 'amarillo', `Omega-3 ALA ${fmt(p.total.ala || 0, 2)} g/día (${base}) bajo la ${al.tipo} de ${fmt(al.valor)} g. Melina 2016 sugiere ingestas algo mayores en vegetarianos (p. 1971).`);
  if ((p.total.la || 0) > 0 && (p.total.ala || 0) > 0 && p.total.la / p.total.ala > 4) add('V-LAALA', 'info', `Cociente omega-6/omega-3 (LA/ALA) ${fmt(p.total.la / p.total.ala)}:1 (${base}); la referencia es ≤ 4:1 (Melina 2016, p. 1971).`);
  // Prioridad 2: vitamina D
  const vd = rec('vitd');
  if (vd && (p.total.vitd || 0) < vd.valor) add('V-VITD', 'amarillo', `Vitamina D ${fmt(p.total.vitd || 0)} µg/día (${base}) bajo la ${vd.tipo} de ${fmt(vd.valor)} µg (supone sol mínimo). Si hay análisis, mirá la 25(OH)D.`);
  // Prioridad 3: yodo sin sal yodada
  const yo = rec('i');
  if (yo && !perfil.salYodada && (p.total.i || 0) < yo.valor) add('V-I', 'amarillo', `No usás sal yodada y el yodo registrado es ${fmt(p.total.i || 0, 0)} µg/día (${base}), bajo la ${yo.tipo} de ${fmt(yo.valor, 0)} µg. Muchos alimentos no informan yodo.`);
  return out;
}
