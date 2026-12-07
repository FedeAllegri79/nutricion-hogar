"""Arma app/data/alimentos_ar_v0.json (formato compacto para la app) desde base_intermedia.json.

Uso: python3 -I armar_app.py base_intermedia.json salida.json reporte_armado.json
- SARA 2: todos los grupos salvo el 26 (suplementos: vienen cada 100 unidades, no cada 100 g; los maneja el módulo de suplementos).
- ARGENFOODS: la tabla completa (condición de uso: sin mutilaciones, con cita).
- Cortes de ARGENFOODS: los nutrientes que faltan se heredan del promedio SARA 2 de su categoría (nota de la Tabla 7, p. 92:
  magros = nalga, bola de lomo, peceto, cuadrada; semigrasos = bife angosto, lomo, roast beef, paleta, tortuguita, palomita;
  grasos = asado, vacío, aguja, falda, alita, duro, matambre). Cortes que la nota no nombra: categoría por grasa medida
  más cercana a la de los tres promedios (SUPUESTO S-AL4).
"""
import json, re, sys, unicodedata

ORIG = {'ARGENFOODS': 'AF', 'USDA': 'US', 'CoFID (tabla inglesa)': 'UK', 'FNDDS': 'FN', 'rótulos y otras fuentes': 'RO',
        'cero asumido': 'C0', 'agua por diferencia': 'AD', 'otro': 'OT'}
NOTA_VACUNO = {'magros': 'nalga, bola de lomo, peceto, cuadrada', 'semigrasos': 'bife angosto, lomo, roast beef, paleta, tortuguita, palomita',
               'grasos': 'asado, vacío, aguja, falda, alita, duro, matambre'}
CAT_CORTE = {**{k: 'magros' for k in ['nalga', 'bola de lomo', 'peceto', 'cuadrada']},
             **{k: 'semigrasos' for k in ['bife angosto', 'lomo', 'roast beef', 'paleta', 'tortuguita', 'palomita']},
             **{k: 'grasos' for k in ['asado', 'vacío', 'aguja', 'falda', 'alita', 'duro', 'matambre']}}
SUB = {
    'Cerdo (1)': 'Cerdo, {x} (cerdo de 100 kg con balanceado, sin grasa externa)',
    'Cordero Patagónico (2)': 'Cordero patagónico, {x} (a pasto, sin grasa externa)',
    'Pollos (3)': 'Pollo, {x} (pollo comercial de 2 kg)',
    'Vacuno - cortes de animales con nivel de gordura 1 (4)': 'Vacuno, {x} (novillo a pasto, gordura 1, sin grasa externa)',
    'Vacuno - cortes de animales con nivel de gordura 2 (5)': 'Vacuno, {x} (novillo a pasto, gordura 2, sin grasa externa)',
    'Vacuno, raza caribú': 'Vacuno raza caribú, {x}',
    'Vacuno, raza criolla': 'Vacuno raza criolla, {x}',
}
# Sinónimos rioplatenses ↔ otros nombres (búsqueda). Cada grupo: términos equivalentes.
SINONIMOS = [
    ['bife angosto', 'bife de chorizo', 'entrecot'], ['bife ancho', 'ojo de bife'], ['colita de cuadril', 'colita'],
    ['marucha', 'paletin', 'paletín'], ['vacio', 'vacío'], ['carne picada', 'picada', 'carne molida'],
    ['vacuno', 'carne de vaca', 'res', 'novillo', 'novillito', 'ternera'], ['cerdo', 'chancho', 'porcino'],
    ['palta', 'aguacate'], ['frutilla', 'fresa'], ['choclo', 'maiz', 'maíz', 'elote'], ['poroto', 'porotos', 'frijol', 'frijoles', 'judias'],
    ['anana', 'ananá', 'piña'], ['durazno', 'melocoton', 'melocotón'], ['arveja', 'arvejas', 'guisante', 'chicharo'],
    ['morron', 'morrón', 'aji', 'ají', 'pimiento'], ['batata', 'boniato', 'camote'], ['zapallito', 'zucchini', 'calabacin', 'calabacín'],
    ['zapallo', 'calabaza', 'anco'], ['damasco', 'albaricoque'], ['banana', 'platano', 'plátano'], ['papa', 'patata'],
    ['manteca', 'mantequilla'], ['crema de leche', 'nata'], ['remolacha', 'betarraga'], ['chaucha', 'chauchas', 'judia verde', 'vainita'],
    ['repollo', 'col'], ['pomelo', 'toronja'], ['mandarina', 'tangerina'], ['garbanzo', 'garbanzos'], ['lenteja', 'lentejas'],
    ['huevo', 'huevos'], ['pechuga', 'suprema'], ['hongo', 'hongos', 'champinon', 'champiñón', 'champiñones'],
    ['rucula', 'rúcula', 'rucola'], ['tomate', 'jitomate'], ['ricota', 'requeson', 'requesón'], ['fideos', 'pasta', 'pastas'],
    ['merluza', 'pescado blanco'], ['yogur', 'yogurt', 'yoghurt'], ['queso crema', 'queso untable'],
]


def norm(s):
    s = unicodedata.normalize('NFD', s.lower())
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn')


def limpiar_sara(n):
    for cat, ej in NOTA_VACUNO.items():
        n = re.sub(rf'cortes {cat}\*+,', f'cortes {cat} ({ej}),', n)
    n = n.replace('Vacuno, cortes semigrasos, (ej: lomo, carne picada especial, roast beef, paleta, bife angosto, tortuguita, palomita), PROMEDIO',
                  f'Vacuno, cortes semigrasos ({NOTA_VACUNO["semigrasos"]}), PROMEDIO')
    return n


def nombre_af(a):
    sub = re.sub(r'\s+', ' ', a['sub'] or '').strip()
    x = a['n'].strip()
    if sub in SUB:
        return SUB[sub].format(x=x[0].lower() + x[1:] if x[:1].isupper() and not x[:2].isupper() else x)
    return x


def main(entrada, salida, rep_path):
    B = json.load(open(entrada))
    rep = {'excluidos_sara2_grupo26': 0, 'herencia': [], 'sin_herencia': []}
    sara = {a['n']: a for a in B['sara2']}
    prom = {}
    for cat in ['magros', 'semigrasos', 'grasos']:
        for est, suf in [('crudo', 'crudo'), ('cocido', 'horno/parrilla')]:
            k = [n for n in sara if n.startswith(f'Vacuno, cortes {cat}') and n.endswith(suf)]
            prom[(cat, est)] = sara[k[0]]
    otros = {('cerdo', 'crudo'): sara['Cerdo, PROMEDIO, crudo'], ('cerdo', 'cocido'): sara['Cerdo, PROMEDIO (horno/parrilla)'],
             ('pechuga', 'crudo'): sara['Pollo, pechuga sin piel, crudo'], ('pata', 'crudo'): sara['Pollo sin piel, crudo']}
    out = []
    for a in B['sara2']:
        if a['grupo'] == 'suplementos nutricionales':
            rep['excluidos_sara2_grupo26'] += 1
            continue
        o = {k: ORIG.get(v, 'OT') for k, v in a['origen'].items() if k in a['por100g']}
        out.append({'id': a['id'], 'n': limpiar_sara(a['n']), 'g': a['grupo'], 'b': 'SARA 2', 'p': a['pag'], 'v': a['por100g'], 'o': o})
    for a in B['argenfoods']:
        n = nombre_af(a)
        v = dict(a['por100g'])
        o = {k: 'AF' for k in v}
        nn = norm(n)
        cocido = 'crud' not in nn and bool(re.search(r'parrilla|horno|cocid|asad|hervid', nn))  # sin estado informado (cortes INTA): crudo, SUPUESTO S-AL5
        est = 'cocido' if cocido else 'crudo'
        base = None
        motivo = None
        if a['grupo'] == 'carnes' and nn.startswith('vacuno') and not re.search(r'higado|riñon|rinon|caracu|jugo|conserva|hamburg|salchich|pasta', nn):
            corte = next((c for c in sorted(CAT_CORTE, key=len, reverse=True) if norm(c) in nn), None)
            if corte:
                cat = CAT_CORTE[corte]
                motivo = f'nota Tabla 7 SARA 2: {corte} = {cat}'
            elif v.get('gras') is not None:
                cat = min(['magros', 'semigrasos', 'grasos'], key=lambda c: abs(prom[(c, 'crudo')]['por100g']['gras'] - v['gras']))
                motivo = f'SUPUESTO S-AL4: grasa {v["gras"]} g más cercana a cortes {cat}'
            else:
                cat = None
            if cat:
                base = prom[(cat, est)]
        elif a['grupo'] == 'carnes' and nn.startswith('cerdo') and not re.search(r'chorizo|jamon|panceta|costilla', nn):
            base, motivo = otros[('cerdo', est)], 'cerdo: promedio SARA 2'
        elif a['grupo'] == 'carnes' and nn.startswith('pollo') and 'pechuga' in nn and not cocido:
            base, motivo = otros[('pechuga', 'crudo')], 'pollo: pechuga SARA 2'
        elif a['grupo'] == 'carnes' and nn.startswith('pollo') and 'pata' in nn and not cocido:
            base, motivo = otros[('pata', 'crudo')], 'pollo: sin piel SARA 2'
        if base:
            agreg = []
            for k, x in base['por100g'].items():
                if k not in v and k not in ('energia', 'agua', 'prot', 'gras', 'hc'):  # nunca se heredan los macros
                    v[k] = x
                    o[k] = 'H'
                    agreg.append(k)
            rep['herencia'].append({'id': a['id'], 'n': n, 'de': base['n'], 'motivo': motivo, 'nutrientes': agreg})
        elif a['grupo'] == 'carnes':
            rep['sin_herencia'].append(n)
        item = {'id': a['id'], 'n': n, 'g': a['grupo'], 'b': 'ARGENFOODS', 'v': v, 'o': o}
        if base:
            item['h'] = base['id']
        if a.get('cient'):
            item['c'] = a['cient']
        out.append(item)
    meta = {
        'version': 'v0', 'generado': '2026-12-07',
        'fuentes': {
            'SARA 2': 'Ministerio de Salud de la Nación (2022). SARA 2: Tabla de composición química de alimentos para Argentina. Compilación para ENNyS 2. ISBN 978-950-38-0313-4. https://ri.conicet.gov.ar/handle/11336/258411',
            'ARGENFOODS': 'ARGENFOODS. Tabla de Composición de Alimentos. Universidad Nacional de Luján. https://www.argenfood.unlu.edu.ar/ (Excel por grupo, versión 17/03/2026). Uso no comercial.',
        },
        'origen': {'AF': 'ARGENFOODS', 'US': 'USDA (vía SARA 2)', 'UK': 'Tabla inglesa CoFID (vía SARA 2)', 'FN': 'FNDDS (vía SARA 2)',
                   'RO': 'Rótulos y otras fuentes (vía SARA 2)', 'C0': 'Cero asumido (SARA 2)', 'AD': 'Agua por diferencia (SARA 2)',
                   'OT': 'Otra (SARA 2)', 'H': 'Heredado del promedio SARA 2 de su categoría'},
        'unidades': 'por 100 g de porción comestible; claves de app/js/nutrientes.js',
        'sinonimos': SINONIMOS,
    }
    json.dump({'meta': meta, 'alimentos': out}, open(salida, 'w'), ensure_ascii=False, separators=(',', ':'))
    rep['total'] = len(out)
    json.dump(rep, open(rep_path, 'w'), ensure_ascii=False, indent=1)
    print('alimentos', len(out), 'heredan', len(rep['herencia']), 'carnes sin herencia', len(rep['sin_herencia']), 'excluidos g26', rep['excluidos_sara2_grupo26'])


if __name__ == '__main__':
    main(*sys.argv[1:4])
