// Importa la rutina propuesta por el hilo de rutina (data/rutina_v1.json) al plan semanal, las rutinas de fuerza
// (A/B/C y la movilidad M) y las metas semanales por persona. Lo que la propuesta marca como SUPUESTO queda marcado.
import { live, upsert, remove } from './store.js';
import { D } from './util.js';

const ARCHIVO = 'data/rutina_v1.json';

/** Metas semanales de cumplimiento.meta_app de la spec v1 (por persona). */
export function metasRutina(spec, desde) {
  const refs = spec.cumplimiento?.referencias || [];
  const ref = (k) => refs.find((r) => r.startsWith(k)) || k;
  const eq = 'Equivalencia 1 min vigoroso = 2 moderados (SUPUESTO S-R8); kettlebell no suma (S-R9).';
  return [
    { id: 'oms_aer_fede', persona: 'fede', periodo: 'semana', tipo: 'aerobico_min', min: 250, max: '', peso: 1, desde, nota: `Objetivo pérdida de grasa: ${ref('Donnelly')}` },
    { id: 'oms_fza_fede', persona: 'fede', periodo: 'semana', tipo: 'fuerza_dias', min: 2, max: '', peso: 1, desde, nota: ref('WHO') },
    { id: 'mov_fede', persona: 'fede', periodo: 'semana', tipo: 'movilidad_dias', min: 2, max: '', peso: 1, desde, nota: `Flexibilidad ≥ 2 d/sem: ${ref('Garber')}` },
    { id: 'oms_aer_april', persona: 'april', periodo: 'semana', tipo: 'aerobico_eq', min: 150, max: '', peso: 1, desde, nota: `${ref('WHO')}. ${eq}` },
    { id: 'oms_fza_april', persona: 'april', periodo: 'semana', tipo: 'fuerza_dias', min: 2, max: '', peso: 1, desde, nota: ref('WHO') },
  ];
}

export async function cargarRutina() {
  const r = await fetch(ARCHIVO, { cache: 'no-cache' });
  if (!r.ok) throw new Error('No se pudo leer la rutina propuesta');
  const spec = await r.json();
  for (const p of spec.plantillas || []) upsert('plantillas', { id: `pl_${p.id}`, nombre: p.nombre, ejercicios: p.ejercicios, origen: spec.version });
  for (const x of live('plan')) remove('plan', x.id);
  (spec.plan || []).forEach((x, i) => {
    const { plantilla, extra, ...resto } = x;
    upsert('plan', { ...resto, id: `rv1_${i}`, plantilla: plantilla ? `pl_${plantilla}` : null, extra: extra ? `pl_${extra}` : null, hora: x.hora || '', supuesto: true, origen: spec.version });
  });
  for (const m of metasRutina(spec, D.lunes(D.today()))) upsert('metas', m);
  return { plan: (spec.plan || []).length, plantillas: (spec.plantillas || []).length, version: spec.version };
}
