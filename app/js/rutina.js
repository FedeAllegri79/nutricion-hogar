// Importa la rutina propuesta por el hilo de rutina (data/rutina_v0.json) al plan semanal, las rutinas de fuerza
// y las metas semanales de la OMS. Lo que la propuesta marca como SUPUESTO queda marcado en la app.
import { live, upsert, remove, PERSONAS } from './store.js';
import { D } from './util.js';

export async function cargarRutinaV0() {
  const r = await fetch('data/rutina_v0.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('No se pudo leer la rutina propuesta');
  const spec = await r.json();
  for (const p of spec.plantillas || []) upsert('plantillas', { id: `pl_${p.id}`, nombre: p.nombre, ejercicios: p.ejercicios, origen: spec.version });
  for (const x of live('plan')) remove('plan', x.id);
  (spec.plan || []).forEach((x, i) => {
    const { plantilla, ...resto } = x;
    upsert('plan', { ...resto, id: `rv0_${i}`, plantilla: plantilla ? `pl_${plantilla}` : null, hora: x.hora || '', supuesto: true, origen: spec.version });
  });
  // Metas semanales de la OMS 2020 (p. 32): ≥ 150 min equivalentes moderados y fuerza ≥ 2 días
  const ref = spec.cumplimiento?.referencia || 'OMS 2020';
  for (const p of PERSONAS) {
    upsert('metas', { id: `oms_aer_${p}`, persona: p, periodo: 'semana', tipo: 'aerobico_eq', min: 150, max: '', peso: 1, desde: D.lunes(D.today()), nota: `${ref}. 1 min vigoroso = 2 moderados (SUPUESTO S-R8); kettlebell no suma (S-R9).` });
    upsert('metas', { id: `oms_fza_${p}`, persona: p, periodo: 'semana', tipo: 'fuerza_dias', min: 2, max: '', peso: 1, desde: D.lunes(D.today()), nota: ref });
  }
  return { plan: (spec.plan || []).length, plantillas: (spec.plantillas || []).length };
}
