"""Genera app/data/plan_comidas_v0.json: plan de comidas de 4 semanas para Fede y April.

Datos de entrada (memoria del proyecto, /menu-comidas.md y /datos-personas.md):
- Fede: vianda L-V (proteína al horno con verduras + espinaca o rúcula), UNA proteína por semana, repite sin problema.
  En casa: milanesa de pollo / proteína magra con papa, batata, puré, fideos, arroz. Tartas. No: tomate crudo en
  ensalada, aceitunas, fruta dentro del yogur. Sin legumbres en su lista de gustos: no se le ponen.
- April: ovo-lacto vegetariana, variedad: hamburguesas de garbanzo o lenteja, ensaladas con pasta y verduras,
  proteína vegetal, milanesas de soja. Cenas compartidas.
Composición: base argentina de la app (data/alimentos_ar_v0.json: SARA 2 y ARGENFOODS).
Cantidades: se escalan por persona para llegar al objetivo de energía de abajo (SUPUESTO S-PC1).

Uso: python3 scripts/plan_comidas.py   (escribe el JSON y muestra el control por persona)
"""
import json, math, os

RAIZ = os.path.join(os.path.dirname(__file__), '..')
BASE = {a['id']: a for a in json.load(open(os.path.join(RAIZ, 'app/data/alimentos_ar_v0.json')))['alimentos']}

# Objetivos de energía (kcal/d). SUPUESTO S-PC1: salen de energia.js (EER NASEM 2023, Tabla 5-5, categoría "activo",
# Fede con −1,0 %/sem) con los datos de cada uno, que son privados y no van en este repo público.
# Uso con otros objetivos: python3 scripts/plan_comidas.py 2500 2300   (Fede, April)
import sys
OBJ = {'fede': float(sys.argv[1]) if len(sys.argv) > 2 else 2439.0, 'april': float(sys.argv[2]) if len(sys.argv) > 2 else 2333.0}

SECTOR = {'verduras': 'verduleria', 'frutas': 'verduleria'}
def sector(ref):
    a = BASE[ref]; n = a['n'].lower()
    if 'pollo' in n: return 'polleria'
    if any(x in n for x in ('chía', 'lino', 'girasol', 'nuez', 'avena', 'granola', 'garbanzos, crudos', 'lentejas, crudas')): return 'dietetica'
    return SECTOR.get(a['g'], 'supermercado')

A = dict(  # alimentos usados (id de la base argentina)
    pechuga='sara2:7-68', pechuga_horno='sara2:7-69', vacuno='sara2:7-85', vacuno_horno='sara2:7-87', cerdo='af:261',
    huevo='sara2:8-5', papa='sara2:3-184', batata='sara2:3-23', zanahoria='sara2:1-86', cebolla='sara2:1-31',
    morron='sara2:1-8', brocoli='sara2:1-25', espinaca='sara2:1-43', rucula='sara2:1-76', lechuga='sara2:1-57',
    champi='sara2:1-34', zapallito='sara2:1-88', tomate_pure='sara2:1-81', aceite='sara2:10-8', arroz_int='sara2:3-10',
    fideos='sara2:3-72', harina='sara2:3-127', harina_pizza='sara2:3-124', pan_rallado='sara2:3-179', avena='sara2:3-17',
    leche='sara2:4-54', yogur='sara2:5-2', granola='sara2:3-110', queso_cremoso='sara2:6-9', queso_rallado='sara2:6-32',
    queso_blanco='sara2:6-4', ricota='sara2:6-43', lentejas='sara2:3-131', garbanzos='sara2:3-108', tofu='sara2:3-226',
    mila_soja='sara2:3-149', chia='sara2:11-11', lino='sara2:11-14', nuez='sara2:11-8', girasol='sara2:11-12',
    pan_salvado='sara2:3-165', palta='sara2:2-41', tortilla='sara2:3-232', banana='sara2:2-7', manzana='sara2:2-33',
    mandarina='sara2:2-31', kiwi='sara2:2-28', frutilla='sara2:2-21', naranja='sara2:2-39', pera='sara2:2-43',
)
for k, v in A.items(): assert v in BASE, (k, v)

VERD_HORNO = [('papa', 600), ('batata', 600), ('zanahoria', 300), ('cebolla', 300), ('morron', 200), ('aceite', 50)]
MASA = [('harina', 200), ('aceite', 50)]  # masa casera de tarta (harina, aceite y agua)
R = {  # recetas: (nombre, porciones, [(alimento, g crudos)])
    'pc_vianda_pollo': ('Vianda: pollo al horno con papa, batata y verduras', 5, [('pechuga', 1000)] + VERD_HORNO),
    'pc_vianda_vacuno': ('Vianda: carne magra al horno con papa, batata y verduras', 5, [('vacuno', 1000)] + VERD_HORNO),
    'pc_vianda_cerdo': ('Vianda: lomo de cerdo al horno con papa, batata y verduras', 5, [('cerdo', 1000)] + VERD_HORNO),
    'pc_vianda_pollo_arroz': ('Vianda: pollo con arroz integral y brócoli', 5, [('pechuga', 1000), ('arroz_int', 400), ('brocoli', 500), ('zanahoria', 300), ('cebolla', 200), ('aceite', 40)]),
    'pc_ensalada_verde': ('Ensalada de espinaca y rúcula', 1, [('espinaca', 40), ('rucula', 40), ('aceite', 5)]),
    'pc_avena_fede': ('Avena con leche y lino', 1, [('avena', 60), ('leche', 300), ('lino', 10)]),
    'pc_avena_chia': ('Avena con leche y chía', 1, [('avena', 50), ('leche', 250), ('chia', 10)]),
    'pc_mila_pollo': ('Milanesas de pollo al horno', 2, [('pechuga', 400), ('huevo', 50), ('pan_rallado', 80), ('aceite', 10)]),
    'pc_pure': ('Puré de papa', 2, [('papa', 500), ('leche', 100), ('aceite', 10)]),
    'pc_tarta_espinaca': ('Tarta de espinaca y ricota', 4, MASA + [('espinaca', 500), ('ricota', 250), ('huevo', 150), ('cebolla', 150), ('queso_rallado', 30)]),
    'pc_tarta_brocoli': ('Tarta de brócoli y queso', 4, MASA + [('brocoli', 500), ('huevo', 150), ('queso_cremoso', 150), ('cebolla', 150)]),
    'pc_tarta_champi': ('Tarta de champiñones y cebolla', 4, MASA + [('champi', 400), ('cebolla', 300), ('huevo', 150), ('queso_cremoso', 150)]),
    'pc_tarta_zapallito': ('Tarta de zapallitos', 4, MASA + [('zapallito', 600), ('cebolla', 150), ('huevo', 150), ('queso_cremoso', 120)]),
    'pc_fideos_bolo': ('Fideos con salsa bolognesa', 1, [('fideos', 120), ('vacuno', 150), ('tomate_pure', 150), ('cebolla', 60), ('aceite', 5), ('queso_rallado', 10)]),
    'pc_fideos_lentejas': ('Fideos con salsa de lentejas', 1, [('fideos', 90), ('lentejas', 120), ('tomate_pure', 150), ('cebolla', 60), ('aceite', 5), ('queso_rallado', 10)]),
    'pc_arroz_salteado': ('Arroz integral salteado con verduras y huevo', 2, [('arroz_int', 180), ('huevo', 200), ('zanahoria', 150), ('morron', 150), ('brocoli', 150), ('cebolla', 100), ('aceite', 15)]),
    'pc_batata_horno': ('Batata al horno', 2, [('batata', 500), ('aceite', 10)]),
    'pc_hamb_garbanzo': ('Hamburguesas de garbanzo', 4, [('garbanzos', 400), ('avena', 60), ('huevo', 50), ('cebolla', 100), ('zanahoria', 100), ('aceite', 10)]),
    'pc_hamb_lenteja': ('Hamburguesas de lenteja', 4, [('lentejas', 400), ('avena', 60), ('huevo', 50), ('cebolla', 100), ('zanahoria', 100), ('aceite', 10)]),
    'pc_pizza': ('Pizza casera de muzzarella y morrón', 4, [('harina_pizza', 300), ('tomate_pure', 150), ('queso_cremoso', 250), ('morron', 150), ('aceite', 20)]),
    'pc_tortilla_papa': ('Tortilla de papa y cebolla', 3, [('papa', 600), ('huevo', 300), ('cebolla', 200), ('aceite', 20)]),
    'pc_ens_fideos_garbanzo': ('Ensalada de fideos con garbanzos y verduras', 1, [('fideos', 70), ('garbanzos', 120), ('morron', 60), ('zanahoria', 50), ('rucula', 30), ('queso_cremoso', 30), ('aceite', 8), ('girasol', 10)]),
    'pc_ens_arroz_lenteja': ('Ensalada de arroz integral, lentejas y huevo', 1, [('arroz_int', 60), ('lentejas', 120), ('huevo', 50), ('zanahoria', 50), ('espinaca', 30), ('aceite', 8), ('lino', 8)]),
    'pc_tofu_arroz': ('Tofu salteado con verduras y arroz integral', 1, [('tofu', 150), ('arroz_int', 60), ('brocoli', 100), ('morron', 60), ('aceite', 8)]),
    'pc_wrap_huevo': ('Wrap de huevo, palta y queso', 1, [('tortilla', 80), ('huevo', 100), ('palta', 50), ('queso_blanco', 40), ('lechuga', 30)]),
    'pc_tostadas': ('Tostadas de pan de salvado con queso y palta', 1, [('pan_salvado', 60), ('queso_blanco', 40), ('palta', 40)]),
}
# Porción de receta por defecto (en porciones) y alimentos sueltos en g.
VIANDAS = ['pc_vianda_pollo', 'pc_vianda_vacuno', 'pc_vianda_cerdo', 'pc_vianda_pollo_arroz']   # una proteína por semana
LUNCH_A = ['pc_ens_fideos_garbanzo', 'pc_hamb_lenteja', 'pc_ens_arroz_lenteja', 'pc_tofu_arroz', 'pc_wrap_huevo']
FRUTA_A = ['banana', 'manzana', 'mandarina', 'kiwi', 'frutilla', 'naranja', 'pera']
# Cenas lun..dom: (receta o alimento de Fede, de April, acompañamiento compartido)
CENAS = [
    [('r', 'pc_mila_pollo', 1), ('a', 'mila_soja', 160), ('r', 'pc_pure', 1)],
    [('r', 'pc_tarta_espinaca', 1.5), ('r', 'pc_tarta_espinaca', 1.25), None],
    [('r', 'pc_fideos_bolo', 1), ('r', 'pc_fideos_lentejas', 1), None],
    [('r', 'pc_arroz_salteado', 1), ('r', 'pc_arroz_salteado', 1), ('a', 'pechuga_horno', 150, 'fede')],
    [('a', 'vacuno_horno', 200), ('r', 'pc_hamb_garbanzo', 2), ('r', 'pc_batata_horno', 1)],
    [('r', 'pc_pizza', 1.75), ('r', 'pc_pizza', 1.25), None],
    [('r', 'pc_tortilla_papa', 1.5), ('r', 'pc_tortilla_papa', 1.25), ('r', 'pc_ensalada_verde', 1)],
]
TARTAS = ['pc_tarta_espinaca', 'pc_tarta_brocoli', 'pc_tarta_champi', 'pc_tarta_zapallito']  # la tarta del martes rota

def receta_g(rid):  # peso de la receta = suma de crudos (la app usa eso hasta que se cargue el peso cocido)
    return sum(g for _, g in R[rid][2])

def semana(n):
    it = []
    add = lambda dow, comida, persona, tipo, ref, cant, nota='': it.append(dict(dow=dow, comida=comida, persona=persona, tipo=tipo, ref=ref, cant=cant, nota=nota))
    vianda = VIANDAS[n % 4]
    for d in range(7):
        # Desayuno
        add(d, 'desayuno', 'fede', 'r', 'pc_avena_fede', 1); add(d, 'desayuno', 'fede', 'a', 'banana', 120)
        add(d, 'desayuno', 'april', 'r', 'pc_avena_chia', 1); add(d, 'desayuno', 'april', 'a', FRUTA_A[(d + n) % 7], 150)
        # Almuerzo
        if d < 5:
            add(d, 'almuerzo', 'fede', 'r', vianda, 1, 'vianda (tanda del domingo)'); add(d, 'almuerzo', 'fede', 'r', 'pc_ensalada_verde', 1, 'vianda')
        elif d == 5:
            add(d, 'almuerzo', 'fede', 'a', 'pechuga_horno', 200); add(d, 'almuerzo', 'fede', 'r', 'pc_batata_horno', 1); add(d, 'almuerzo', 'fede', 'r', 'pc_ensalada_verde', 1)
        else:
            add(d, 'almuerzo', 'fede', 'r', 'pc_fideos_bolo', 1)
        add(d, 'almuerzo', 'april', 'r', LUNCH_A[(d + 2 * n) % 5] if d < 6 else 'pc_fideos_lentejas', 1)
        # Merienda
        add(d, 'merienda', 'fede', 'a', 'yogur', 200); add(d, 'merienda', 'fede', 'a', 'granola', 40); add(d, 'merienda', 'fede', 'a', 'manzana', 150, 'fruta aparte del yogur')
        if d % 2 == 0:
            add(d, 'merienda', 'april', 'a', 'yogur', 200); add(d, 'merienda', 'april', 'a', 'nuez', 20)
        else:
            add(d, 'merienda', 'april', 'r', 'pc_tostadas', 1)
        # Cena (compartida)
        cf, ca, ac = CENAS[d]
        if d == 1:  # tarta de la semana
            t = TARTAS[n % 4]; cf, ca = ('r', t, cf[2]), ('r', t, ca[2])
        add(d, 'cena', 'fede', *cf); add(d, 'cena', 'april', *ca)
        if ac:
            quien = ac[3] if len(ac) > 3 else None
            for p in (['fede', 'april'] if not quien else [quien]): add(d, 'cena', p, ac[0], ac[1], ac[2])
    return it

def nutr(tipo, ref, cant):
    if tipo == 'a': return {k: v * cant / 100 for k, v in BASE[A[ref]]['v'].items()}
    out = {}
    for al, g in R[ref][2]:
        for k, v in BASE[A[al]]['v'].items(): out[k] = out.get(k, 0) + v * g / 100 * cant / R[ref][1]
    return out

semanas = [semana(n) for n in range(4)]
# Escala por persona para llegar al objetivo (promedio de 28 días). Se escalan almuerzo, cena y las recetas;
# fruta y merienda quedan en porciones fijas.
escala = lambda x: x['comida'] in ('almuerzo', 'cena') or (x['tipo'] == 'r' and x['comida'] == 'desayuno')
def kcal(p, f=1.0):
    t = 0
    for s in semanas:
        for x in s:
            if x['persona'] == p: t += nutr(x['tipo'], x['ref'], x['cant'] * (f if escala(x) else 1)).get('energia', 0)
    return t / 28
ESC = {}
for p in OBJ:
    lo, hi = 0.5, 2.0
    for _ in range(40):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if kcal(p, mid) < OBJ[p] else (lo, mid)
    ESC[p] = round(mid, 3)

def gramos(x):
    f = ESC[x['persona']] if escala(x) else 1
    g = x['cant'] * f * (receta_g(x['ref']) / R[x['ref']][1] if x['tipo'] == 'r' else 1)
    return int(5 * round(g / 5))

usados = sorted({A[al] for r in R.values() for al, _ in r[2]} | {A[x['ref']] for s in semanas for x in s if x['tipo'] == 'a'})
plan = {
    'version': 'v0', 'fecha': '2026-12-14',
    'leyenda': 'CONTIENE SUPUESTOS A VERIFICAR: S-PC1 a S-PC3. Plan editable: cada plato se cambia o se quita en el Menú semanal.',
    'objetivos_kcal': {p: round(v) for p, v in OBJ.items()},
    'supuestos': [
        ['S-PC1', 'Objetivo de energía del plan', f"Fede {round(OBJ['fede'])} kcal/d, April {round(OBJ['april'])} kcal/d", 'EER NASEM 2023 categoría activo con datos declarados (no medidos); Fede −1,0 %/sem. Al cargar peso y talla medidos, ajustar gramos con «Cómo viene la semana» o regenerar el plan.', 'a verificar'],
        ['S-PC2', 'Peso de las recetas', 'Suma de ingredientes crudos', 'No hay peso cocido medido. Al cocinar, cargá el peso cocido en la receta y registrá por porción.', 'a verificar'],
        ['S-PC3', 'Gustos', 'Fede sin legumbres, tomate crudo, aceitunas ni fruta en el yogur; April ovo-lacto', 'Lista de gustos dada por Fede el 2026-12-07; la de April no se cargó', 'a completar'],
    ],
    'alimentos': [{'ref': r, 'sector': sector(r)} for r in usados],
    'recetas': [{'id': rid, 'nombre': nom, 'porciones': por, 'items': [{'ref': A[al], 'g': g} for al, g in its]} for rid, (nom, por, its) in R.items()],
    'semanas': [{'n': n + 1, 'nombre': f'Plan v0 · semana {n + 1}', 'items': [
        {'dow': x['dow'], 'comida': x['comida'], 'persona': x['persona'], 'tipo': 'receta' if x['tipo'] == 'r' else 'alimento',
         'ref': x['ref'] if x['tipo'] == 'r' else A[x['ref']], 'g': gramos(x), 'nota': x['nota']} for x in s]} for n, s in enumerate(semanas)],
}
out = os.path.join(RAIZ, 'app/data/plan_comidas_v0.json')
json.dump(plan, open(out, 'w'), ensure_ascii=False, indent=1)

# Control: promedio diario por persona con los gramos redondeados
for p in OBJ:
    tot = {}
    for s in plan['semanas']:
        for x in s['items']:
            if x['persona'] != p: continue
            if x['tipo'] == 'alimento': n = {k: v * x['g'] / 100 for k, v in BASE[x['ref']]['v'].items()}
            else:
                r = R[x['ref']]; n = nutr('r', x['ref'], x['g'] / (receta_g(x['ref']) / r[1]))
            for k, v in n.items(): tot[k] = tot.get(k, 0) + v / 28
    e = tot['energia']
    print(f"{p}: escala {ESC[p]} · {e:.0f} kcal (obj {OBJ[p]:.0f}) · prot {tot['prot']:.0f} g ({tot['prot']*4/e*100:.0f} %E) · HC {tot['hc']*4/e*100:.0f} %E · grasa {tot['gras']*9/e*100:.0f} %E · fibra {tot['fibra']:.0f} g")
    print('   ' + ' · '.join(f"{k} {tot.get(k, 0):.1f}" for k in ['fe', 'ca', 'zn', 'mg', 'b12', 'vitd', 'ala', 'b9', 'vitc', 'na', 'k']))
print('escrito', out, len(plan['alimentos']), 'alimentos,', len(plan['recetas']), 'recetas')
