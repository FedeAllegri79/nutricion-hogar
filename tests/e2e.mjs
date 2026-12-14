// Prueba de punta a punta en Chromium (Playwright): carga la app, crea perfil, meta, comidas (USDA y código de barras,
// simulados sin red), actividad, plan, desafío y medición, y recorre todas las pantallas sin errores.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

// require (no import) para que también encuentre un Playwright instalado globalmente (NODE_PATH)
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = fileURLToPath(new URL('../app', import.meta.url));
const PORT = 8799;
const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', ROOT], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(800);
const errores = [];
const FDC = { foods: [{ fdcId: 172421, description: 'Lentils, mature seeds, cooked, boiled, without salt', dataType: 'SR Legacy',
  foodNutrients: [{ nutrientNumber: '208', value: 116, unitName: 'KCAL' }, { nutrientNumber: '203', value: 9.02, unitName: 'G' }, { nutrientNumber: '303', value: 3.33, unitName: 'MG' }, { nutrientNumber: '291', value: 7.9, unitName: 'G' }] }] };
const OFF = { status: 'success', product: { code: '7790070318718', product_name: 'Yogur entero', brands: 'Marca X', nutriments: { 'energy-kcal_100g': 90, proteins_100g: 3.5, calcium_100g: 0.12 } } };
const SHOTS = process.env.SHOTS || '';
let b;
try {
  b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  pg.on('pageerror', (e) => errores.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  pg.on('dialog', (d) => d.accept());
  await pg.route('https://api.nal.usda.gov/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(FDC), headers: { 'access-control-allow-origin': '*' } }));
  await pg.route('https://world.openfoodfacts.org/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFF), headers: { 'access-control-allow-origin': '*' } }));
  await pg.goto(`http://localhost:${PORT}/`);
  await pg.waitForSelector('nav.tabs');
  const sheet = () => pg.locator('.sheet.open').last();
  const save = async () => { await sheet().locator('.hd .r').click(); await wait(350); };
  const fill = async (k, v) => { const l = sheet().locator(`[data-k="${k}"]`).first(); await l.fill(String(v)); await l.dispatchEvent('change'); };
  const main = () => pg.innerText('main');

  // Perfil de April
  await pg.click('[data-tab="mas"]'); await pg.click('[data-go="perfiles"]'); await pg.click('[data-p="april"]');
  await sheet().locator('[data-segk="sexo"][data-val="f"]').click(); await sheet().locator('[data-segk="dieta"][data-val="ovolacto"]').click();
  await fill('altura_m', '1,67'); await fill('nacimiento', '2000-06-25'); await sheet().locator('select[data-k="pal"]').selectOption('activo'); await save();
  assert.ok((await main()).includes('ovo-lacto'), 'perfil');

  // Meta diaria de proteína para April
  await pg.click('[data-tab="hoy"]'); await pg.click('[data-persona="april"]');
  await pg.click('[data-go="metas"]'); await pg.click('#fab');
  await sheet().locator('[data-segk="persona"][data-val="april"]').click();
  await sheet().locator('select[data-k="nutId"]').selectOption('prot'); await fill('min', 10); await save();
  assert.ok((await main()).includes('Proteína'), 'meta');

  // Comida desde USDA (simulado)
  await pg.click('[data-tab="comidas"]'); await pg.click('#fab');
  await sheet().locator('[data-s="usda"]').click(); await sheet().locator('#q').fill('lentils'); await wait(1200);
  await sheet().locator('[data-i="0"]').click(); await wait(300);
  await fill('g', 150); await sheet().locator('[data-segk="persona"][data-val="april"]').click(); await save();
  assert.ok((await main()).includes('174'), 'kcal lentejas'); // 116 kcal × 1,5

  // Producto por código de barras (simulado)
  await pg.click('#fab'); await sheet().locator('[data-s="codigo"]').click(); await sheet().locator('#q').fill('7790070318718'); await wait(1200);
  await sheet().locator('[data-i="0"]').click(); await wait(300); await fill('g', 200); await save();
  assert.ok((await main()).includes('Yogur entero'), 'yogur');

  // Base argentina local (SARA 2 + ARGENFOODS): búsqueda en español con sinónimo
  await pg.click('#fab'); await sheet().locator('[data-s="ar"]').click(); await sheet().locator('#q').fill('bife de chorizo novillito'); await wait(1500);
  assert.ok((await sheet().locator('#res').innerText()).includes('bife angosto'), 'sinónimo bife de chorizo');
  await sheet().locator('#q').fill('lomo fresco'); await wait(1500);
  assert.ok((await sheet().locator('[data-i="0"]').innerText()).includes('Vacuno, lomo, fresco, crudo'), 'lomo primero');
  await sheet().locator('[data-i="0"]').click(); await wait(300);
  await fill('g', 100); await save();
  assert.ok((await main()).includes('Vacuno, lomo'), 'lomo registrado');

  // Puntos del día
  await pg.click('[data-tab="hoy"]'); await wait(300);
  const duo = await pg.locator('.duo').first().innerText();
  assert.ok(/100\s*pts/.test(duo), duo);

  // Actividad, plan y desafío
  await pg.click('[data-tab="actividad"]'); await pg.click('#fab'); await fill('dur_min', 40);
  await sheet().locator('[data-k="seriesTxt"]').fill('swing 4x15x16'); await save();
  await pg.click('[data-go="plan"]'); await pg.click('#fab'); await sheet().locator('[data-segk="modo"][data-val="depende"]').click(); await save();
  await pg.click('[data-tab="competencia"]'); await pg.click('#fab'); await fill('titulo', 'Registrar todo'); await save();
  assert.ok((await main()).includes('Registrar todo'), 'desafío');

  // Medición
  await pg.click('[data-tab="mas"]'); await pg.click('[data-go="cuerpo"]'); await pg.click('#fab'); await fill('peso_kg', '97,5'); await fill('grasa_pct', 28); await save();
  assert.ok((await main()).includes('97,5'), 'medición');
  await pg.click('[data-persona="april"]'); await pg.click('#fab'); await fill('peso_kg', 58); await save();
  await pg.click('[data-tab="mas"]'); await pg.click('[data-go="perfiles"]'); await wait(200);
  let ptxt = await main(); assert.ok(/En reposo: [\d.]+ kcal/.test(ptxt) && /Requerimiento \(EER, Activo\)/.test(ptxt), 'energía ' + ptxt);
  await pg.click('[data-meta-energia="april"]'); await wait(200);
  assert.ok(!(await main()).includes('Usar el objetivo como meta diaria'), 'meta energía');
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: `${SHOTS}/perfiles.png`, fullPage: true }); }
  // Suplemento desde el catálogo: D3+K2 sin indicación médica → aviso A-SU3 en Hoy
  await pg.click('[data-back]'); await pg.click('[data-go="suplementos"]'); await pg.click('#fab'); await wait(300);
  await sheet().locator('select[data-k="productoId"]').selectOption('sn_d3k2'); await wait(200);
  assert.equal(await sheet().locator('[data-k="nombre"]').inputValue(), 'Vitaminas K2+D3 - 60 Cápsulas');
  await save();
  assert.ok((await main()).includes('A-SU3'), 'alerta A-SU3 ' + (await main()));

  // Menú semanal: plato compartido, lista de compras con tilde, "lo comí" y meta de competencia
  await pg.click('[data-tab="comidas"]'); await pg.click('[data-go="menu"]'); await wait(200);
  await pg.click('#fab'); await wait(300); await sheet().locator('[data-i]').last().click(); await wait(300);
  await fill('g_fede', 300); await fill('g_april', 180); await save();
  let mtxt = await main();
  assert.ok(/Fede 300 g/.test(mtxt) && /April 180 g/.test(mtxt), 'plato compartido');
  await pg.click('[data-competir]'); await wait(200);
  assert.ok(!(await main()).includes('¿Suma a la competencia?'), 'meta menú');
  await pg.click('[data-go="compras"]'); await wait(200);
  mtxt = await main(); assert.ok(/480 g/.test(mtxt), 'lista: 300 + 180 g ' + mtxt);
  await pg.locator('[data-tilde]').first().check(); await wait(200);
  mtxt = await main(); assert.ok(/0 por comprar/i.test(mtxt), 'tilde ' + mtxt);
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: `${SHOTS}/compras.png`, fullPage: true }); }
  await pg.click('[data-back]'); await wait(200);
  if (SHOTS) await pg.screenshot({ path: `${SHOTS}/menu.png`, fullPage: true });
  await pg.click('[data-tab="comidas"]'); await pg.click('[data-persona="fede"]'); await wait(200);
  assert.ok((await main()).includes('Del menú'), 'pendiente del menú');
  await pg.click('[data-comi="cena"]'); await wait(300);
  assert.ok(!(await main()).includes('Del menú'), 'lo comí');

  // Plan de comidas de 4 semanas: se carga y queda editable (receta con porciones ½, 1, 1½)
  await pg.click('[data-tab="mas"]'); await pg.click('[data-go="menu"]'); await wait(200);
  await pg.click('[data-plan4]'); await wait(1500);
  mtxt = await main(); assert.ok(/Vianda: pollo al horno/.test(mtxt) && /Hamburguesas de garbanzo|Tarta de espinaca/.test(mtxt), 'plan cargado ' + mtxt.slice(0, 400));
  if (SHOTS) await pg.screenshot({ path: `${SHOTS}/plan4.png`, fullPage: true });
  await pg.click('[data-tab="comidas"]'); await pg.click('[data-persona="fede"]'); await wait(200);
  await pg.locator('[data-comi]').first().click(); await wait(300);
  await pg.click('[data-tab="mas"]'); await pg.click('[data-go="recetas"]'); await wait(200);
  assert.ok((await main()).includes('Tarta de zapallitos'), 'recetas del plan');

  // Rutina propuesta v0: cargar, ver rutinas de fuerza y registrar una sesión desde el plan con cargas sugeridas
  await pg.click('[data-tab="actividad"]'); await pg.click('[data-go="plan"]'); await pg.click('[data-rutina]'); await wait(600);
  assert.ok((await main()).includes('Full body A'), 'rutina cargada');
  await pg.click('[data-go="plantillas"]'); await wait(200);
  const tpl = await main(); assert.ok(tpl.includes('Sentadilla goblet') && tpl.includes('Press de piso'), 'plantillas');
  await pg.click('[data-tab="actividad"]'); await pg.click('[data-persona="fede"]'); await wait(200);
  const btn = pg.locator('[data-reg-plan="rv1_0"]');
  if (await btn.count()) {
    await btn.click(); await wait(300);
    const txt = await sheet().locator('[data-k="seriesTxt"]').inputValue();
    assert.ok(/Sentadilla goblet 3×8×10/.test(txt) && !/Press de hombro/.test(txt) && /Press de piso a una mano[^\n]* 3×8×10/.test(txt), txt);
    await save();
  }

  // Recorrer todas las pantallas
  for (const v of ['hoy', 'comidas', 'actividad', 'competencia', 'mas']) { await pg.click(`[data-tab="${v}"]`); await wait(150); assert.ok(!(await main()).includes('Algo falló'), v); }
  for (const v of ['menu', 'alimentos', 'recetas', 'cuerpo', 'metas', 'plan', 'suplementos', 'analisis', 'nutrientes', 'perfiles', 'ajustes']) {
    await pg.click('[data-tab="mas"]'); await pg.click(`[data-go="${v}"]`); await wait(150); assert.ok(!(await main()).includes('Algo falló'), v);
  }
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true });
    for (const v of ['hoy', 'comidas', 'actividad', 'competencia']) { await pg.click(`[data-tab="${v}"]`); await wait(300); await pg.screenshot({ path: `${SHOTS}/${v}.png`, fullPage: true }); }
  }
} finally { await b?.close(); srv.kill(); }
if (errores.length) { console.log('ERRORES:\n' + errores.join('\n')); process.exit(1); }
console.log('e2e OK');
