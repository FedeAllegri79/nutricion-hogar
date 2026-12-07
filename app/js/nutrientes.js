// Catálogo de nutrientes que sigue la app.
// - id: clave interna. u: unidad de almacenamiento (por 100 g de alimento y en totales diarios).
// - fdc: números de nutriente de USDA FoodData Central (nutrientNumber / nutrient.number), en orden de preferencia.
// - off: clave de Open Food Facts (nutriments.<clave>_100g) y factor para pasar su unidad a `u`.
// SUPUESTO S-03: los números FDC y las claves OFF se cargaron desde la documentación pública y deben
// verificarse contra respuestas reales de cada API (ver docs/supuestos.md).
export const NUTRIENTES = [
  // Energía y macronutrientes
  { id: 'energia', n: 'Energía', u: 'kcal', g: 'macro', fdc: ['208', '958', '957'], off: ['energy-kcal', 1] },
  { id: 'prot', n: 'Proteína', u: 'g', g: 'macro', fdc: ['203'], off: ['proteins', 1] },
  { id: 'gras', n: 'Grasas totales', u: 'g', g: 'macro', fdc: ['204'], off: ['fat', 1] },
  { id: 'hc', n: 'Hidratos de carbono', u: 'g', g: 'macro', fdc: ['205'], off: ['carbohydrates', 1] },
  { id: 'fibra', n: 'Fibra', u: 'g', g: 'macro', fdc: ['291'], off: ['fiber', 1] },
  { id: 'azuc', n: 'Azúcares', u: 'g', g: 'macro', fdc: ['269'], off: ['sugars', 1] },
  { id: 'agua', n: 'Agua', u: 'g', g: 'macro', fdc: ['255'] },
  // Lípidos
  { id: 'sat', n: 'Grasas saturadas', u: 'g', g: 'lipido', fdc: ['606'], off: ['saturated-fat', 1] },
  { id: 'mono', n: 'Monoinsaturadas', u: 'g', g: 'lipido', fdc: ['645'], off: ['monounsaturated-fat', 1] },
  { id: 'poli', n: 'Poliinsaturadas', u: 'g', g: 'lipido', fdc: ['646'], off: ['polyunsaturated-fat', 1] },
  { id: 'trans', n: 'Grasas trans', u: 'g', g: 'lipido', fdc: ['605'], off: ['trans-fat', 1] },
  { id: 'la', n: 'Omega-6 linoleico LA (18:2)', u: 'g', g: 'lipido', fdc: ['675', '618'], off: ['linoleic-acid', 1] },
  { id: 'ala', n: 'Omega-3 ALA (18:3)', u: 'g', g: 'lipido', fdc: ['851', '619'], off: ['alpha-linolenic-acid', 1] },
  { id: 'epa', n: 'Omega-3 EPA (20:5)', u: 'g', g: 'lipido', fdc: ['629'], off: ['eicosapentaenoic-acid', 1] },
  { id: 'dha', n: 'Omega-3 DHA (22:6)', u: 'g', g: 'lipido', fdc: ['621'], off: ['docosahexaenoic-acid', 1] },
  { id: 'col', n: 'Colesterol', u: 'mg', g: 'lipido', fdc: ['601'], off: ['cholesterol', 1000] },
  // Minerales
  { id: 'ca', n: 'Calcio', u: 'mg', g: 'mineral', fdc: ['301'], off: ['calcium', 1000] },
  { id: 'fe', n: 'Hierro', u: 'mg', g: 'mineral', fdc: ['303'], off: ['iron', 1000] },
  { id: 'mg', n: 'Magnesio', u: 'mg', g: 'mineral', fdc: ['304'], off: ['magnesium', 1000] },
  { id: 'p', n: 'Fósforo', u: 'mg', g: 'mineral', fdc: ['305'], off: ['phosphorus', 1000] },
  { id: 'k', n: 'Potasio', u: 'mg', g: 'mineral', fdc: ['306'], off: ['potassium', 1000] },
  { id: 'na', n: 'Sodio', u: 'mg', g: 'mineral', fdc: ['307'], off: ['sodium', 1000] },
  { id: 'zn', n: 'Zinc', u: 'mg', g: 'mineral', fdc: ['309'], off: ['zinc', 1000] },
  { id: 'cu', n: 'Cobre', u: 'mg', g: 'mineral', fdc: ['312'], off: ['copper', 1000] },
  { id: 'mn', n: 'Manganeso', u: 'mg', g: 'mineral', fdc: ['315'], off: ['manganese', 1000] },
  { id: 'se', n: 'Selenio', u: 'µg', g: 'mineral', fdc: ['317'], off: ['selenium', 1e6] },
  { id: 'i', n: 'Yodo', u: 'µg', g: 'mineral', fdc: ['314'], off: ['iodine', 1e6] },
  // Vitaminas
  { id: 'vita', n: 'Vitamina A (RAE)', u: 'µg', g: 'vitamina', fdc: ['320'], off: ['vitamin-a', 1e6] },
  { id: 'vitc', n: 'Vitamina C', u: 'mg', g: 'vitamina', fdc: ['401'], off: ['vitamin-c', 1000] },
  { id: 'vitd', n: 'Vitamina D (D2 + D3)', u: 'µg', g: 'vitamina', fdc: ['328'], off: ['vitamin-d', 1e6] },
  { id: 'vite', n: 'Vitamina E (α-tocoferol)', u: 'mg', g: 'vitamina', fdc: ['323'], off: ['vitamin-e', 1000] },
  { id: 'vitk', n: 'Vitamina K (filoquinona)', u: 'µg', g: 'vitamina', fdc: ['430'], off: ['vitamin-k', 1e6] },
  { id: 'b1', n: 'Tiamina (B1)', u: 'mg', g: 'vitamina', fdc: ['404'], off: ['vitamin-b1', 1000] },
  { id: 'b2', n: 'Riboflavina (B2)', u: 'mg', g: 'vitamina', fdc: ['405'], off: ['vitamin-b2', 1000] },
  { id: 'b3', n: 'Niacina (B3)', u: 'mg', g: 'vitamina', fdc: ['406'], off: ['vitamin-pp', 1000] },
  { id: 'b5', n: 'Ácido pantoténico (B5)', u: 'mg', g: 'vitamina', fdc: ['410'], off: ['pantothenic-acid', 1000] },
  { id: 'b6', n: 'Vitamina B6', u: 'mg', g: 'vitamina', fdc: ['415'], off: ['vitamin-b6', 1000] },
  { id: 'b9', n: 'Folato (DFE)', u: 'µg', g: 'vitamina', fdc: ['435', '417'], off: ['vitamin-b9', 1e6] },
  { id: 'b12', n: 'Vitamina B12', u: 'µg', g: 'vitamina', fdc: ['418'], off: ['vitamin-b12', 1e6] },
  { id: 'colina', n: 'Colina', u: 'mg', g: 'vitamina', fdc: ['421'] },
];
export const NUT = Object.fromEntries(NUTRIENTES.map((x) => [x.id, x]));
export const GRUPOS = { macro: 'Energía y macros', lipido: 'Lípidos', mineral: 'Minerales', vitamina: 'Vitaminas' };
/** Nutrientes críticos en dietas ovo-lacto vegetarianas: se destacan en la vista de April.
 *  Lista confirmada por el hilo de ciencia (spec_vegetariana_v1, Melina 2016); reglas de alerta en criticos.js. */
export const CRITICOS_VEG = ['b12', 'fe', 'zn', 'i', 'ca', 'vitd', 'ala', 'epa', 'dha', 'prot'];
/** 1 kcal = 4,184 kJ (caloría termoquímica). La app guarda kcal porque así vienen todas las fuentes y se muestra también en kJ. */
export const KJ_POR_KCAL = 4.184;
