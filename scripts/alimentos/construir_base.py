"""Construye app/data/alimentos_ar_v0.json a partir de SARA 2 (crudo extraído) y ARGENFOODS (Excel).

Uso: python3 -I construir_base.py sara2_crudo.json DIR_ARGENFOODS salida.json reporte.md
Reglas:
- Celda vacía o "..." = sin dato (nunca cero). Cero impreso = cero (en SARA 2, verde = "valor asumido como cero").
- Claves y unidades = app/js/nutrientes.js (por 100 g de porción comestible).
- hc = carbohidratos totales (como FDC 205); los disponibles van en extra.hcd.
- Vitamina B12 en µg: así la define SARA 2 (p. 16) aunque 58 encabezados impresos dicen "mg".
"""
import json, re, sys, collections, unicodedata
import xlrd

# ---------- SARA 2 ----------
COLA = ['alcohol', 'fibra', 'azuc_agr', 'azuc', 'hc', 'hcd', 'dha', 'epa', 'ara', 'ala', 'linoleico', 'trans',
        'poli', 'mono', 'sat', 'col', 'gras', 'prot', 'agua', 'energia']
COLB = ['vitd', 'vitc', 'b12', 'b2', 'b1', 'retinol', 'vita', 'acfolico', 'b9', 'b3', 'zn', 'mg', 'fe', 'p', 'cu',
        'ca', 'k', 'na', 'cenizas']
# Palabras clave (letras ordenadas) para validar cada banda del encabezado contra el orden esperado.
CLAVEA = ['Alcohol', 'Fibra', 'Azúcar agregado', 'Azúcar total', 'Carbohidratos totales', 'Carbohidratos disponibles',
          '22:6', '20:5', 'Araquidónico', '18:3', '18:2', 'Trans', 'Polinsaturados', 'Monoinsaturados', 'Saturados',
          'Colesterol', 'Lípidos totales', 'Proteínas', 'Agua', 'Valor energético']
CLAVEB = ['Vitamina D', 'Vitamina C', 'Vitamina B-12', 'Riboflavina', 'Tiamina', 'Retinol', 'Vitamina A', 'Ácido fólico',
          'Folato EFD', 'Niacina', 'Zinc', 'Magnesio', 'Hierro', 'Fósforo', 'Cobre', 'Calcio', 'Potasio', 'Sodio', 'Cenizas']
NUCLEO = {'alcohol', 'azuc_agr', 'hcd', 'ara', 'linoleico', 'retinol', 'acfolico', 'cenizas'}  # van a "extra"
LEYENDA = {  # SARA 2, p. 13, Tabla 1; RGB medidos en la leyenda de la p. 14
    'ARGENFOODS': (0.871, 0.918, 0.965), 'USDA': (1.0, 0.949, 0.8), 'CoFID (tabla inglesa)': (0.969, 0.792, 0.675),
    'FNDDS': (0.706, 0.776, 0.906), 'cero asumido': (0.886, 0.937, 0.851), 'agua por diferencia': (0.851, 0.851, 0.851),
}
GRUPOS_SARA = {1: 'verduras', 2: 'frutas', 3: 'legumbres, cereales, papa, pan y pastas', 4: 'leche y postres de leche',
               5: 'yogures', 6: 'quesos', 7: 'carnes', 8: 'huevos', 9: 'pescados y mariscos', 10: 'aceites',
               11: 'frutas secas y semillas', 12: 'azúcares, mermeladas y dulces', 13: 'golosinas y chocolates',
               14: 'grasas', 15: 'snacks salados', 16: 'aderezos', 17: 'caldos y sopas industriales',
               18: 'postres industriales y helados', 19: 'sales', 20: 'bebidas con azúcar', 21: 'bebidas sin azúcar',
               22: 'bebidas alcohólicas y energizantes', 23: 'bebidas de frutas sin azúcar agregada', 24: 'infusiones',
               25: 'comidas rápidas', 26: 'suplementos nutricionales'}


def letras(s):
    s = unicodedata.normalize('NFKD', s.lower())
    return sorted(c for c in s if c.isalnum())


def coincide(enc, clave):
    """El texto rotado sale desordenado: se compara el multiconjunto de letras de la clave contra el encabezado."""
    a = collections.Counter(letras(enc))
    b = collections.Counter(letras(clave))
    falt = sum(max(0, v - a[k]) for k, v in b.items())
    return falt <= max(1, len(letras(clave)) // 8)  # tolera 1 letra perdida en la extracción del texto rotado


def fuente(c):
    if c is None:
        return 'rótulos y otras fuentes'
    c = tuple(c) if isinstance(c, (list, tuple)) else (c, c, c)
    if len(c) == 1:
        c = (c[0],) * 3
    if all(x > 0.99 for x in c):
        return 'rótulos y otras fuentes'
    mejor = min(LEYENDA.items(), key=lambda kv: sum((a - b) ** 2 for a, b in zip(kv[1], c)))
    d = sum((a - b) ** 2 for a, b in zip(mejor[1], c)) ** 0.5
    return mejor[0] if d < 0.03 else 'otro'


def num(t):
    t = t.strip()
    if t in ('', '...', '…'):
        return None
    return float(t.replace(',', '.'))


def nombre(t):
    t = re.sub(r'(\w)- (\w)', r'\1\2', t)  # cortes de línea con guion
    return re.sub(r'\s+', ' ', t).strip()


def sara2(paginas, rep):
    A, B = collections.OrderedDict(), {}
    errores = []
    for p in paginas:
        claves = CLAVEA if p['parte'] == 'A' else CLAVEB
        cols = COLA if p['parte'] == 'A' else COLB
        enc = p['encabezados']
        if len(enc) != len(cols) + 1:
            errores.append(f"p. {p['pagina']}: {len(enc)} bandas (esperadas {len(cols) + 1})")
            continue
        malos = [claves[k] for k in range(len(cols)) if not coincide(enc[k], claves[k])]
        if malos:
            errores.append(f"p. {p['pagina']}: encabezado no coincide en {malos}")
            continue
        for f in p['filas']:
            n = nombre(f['celdas'][-1]['t'])
            vals = {cols[k]: num(f['celdas'][k]['t']) for k in range(len(cols))}
            src = {cols[k]: fuente(f['celdas'][k]['c']) for k in range(len(cols))}
            destino = A if p['parte'] == 'A' else B
            if n in destino:
                errores.append(f"p. {p['pagina']}: nombre repetido {n!r}")
            destino[n] = {'tabla': int(p['tabla']), 'pagina': p['pagina'], 'v': vals, 's': src}
    rep['sara2_filas_A'] = len(A)
    rep['sara2_filas_B'] = len(B)
    rep['sara2_solo_A'] = [n for n in A if n not in B]
    rep['sara2_solo_B'] = [n for n in B if n not in A]
    rep['sara2_errores'] = errores
    out = []
    cnt = collections.Counter()
    for n, a in A.items():
        b = B.get(n, {'v': {}, 's': {}, 'tabla': None})
        cnt[a['tabla']] += 1
        tabla = a['tabla']
        if b.get('tabla') and b['tabla'] != tabla:  # p. ej. 12.B impresa como "Tabla 16.B"
            pass
        v = {**a['v'], **b['v']}
        s = {**a['s'], **b['s']}
        por, ext, org = {}, {}, {}
        for k, x in v.items():
            if x is None:
                continue
            (ext if k in NUCLEO else por)[k] = x
            org[k] = s[k]
        out.append({'id': f'sara2:{tabla}-{cnt[tabla]}', 'n': n, 'grupo': GRUPOS_SARA.get(tabla, str(tabla)),
                    'base': 'SARA 2', 'pag': a['pagina'], 'por100g': por, 'extra': ext, 'origen': org})
    return out


# ---------- ARGENFOODS ----------
TAG = {'ENERC': None, 'WATER': 'agua', 'PROTCNT': 'prot', 'FAT': 'gras', 'CHOCDF': 'hc', 'CHOAVLDF': 'hcd',
       'FIBTG': 'fibra', 'ASH': 'cenizas', 'NA': 'na', 'K': 'k', 'CA': 'ca', 'P': 'p', 'FE': 'fe', 'ZN': 'zn',
       'THIA': 'b1', 'RIBF': 'b2', 'NIA': 'b3', 'VITC': 'vitc', 'FASAT': 'sat', 'FAMS': 'mono', 'FAPU': 'poli',
       'FAPUN6': 'n6', 'FAPUN3': 'n3', 'CHOLE': 'col', 'F18D3': 'ala', 'F20D5': 'epa', 'F22D6': 'dha'}
GRUPOS_AF = {'Cereales': 'cereales', 'Vegetales': 'verduras', 'Frutas': 'frutas', 'Grasas': 'grasas y aceites',
             'Pescados': 'pescados y mariscos', 'Carnes': 'carnes', 'Leche': 'leche y derivados', 'Huevo': 'huevos',
             'ProdAz': 'productos azucarados', 'Misc': 'misceláneas'}


def argenfoods(d, rep):
    fil = {}
    celdas = 0
    for g in ['Cereales', 'Vegetales', 'Frutas', 'Grasas', 'Pescados', 'PescadosAG', 'Carnes', 'CarnesAG', 'Leche',
              'Huevo', 'ProdAz', 'Misc']:
        sh = xlrd.open_workbook(f'{d}/{g}.xls').sheet_by_index(0)
        tr = [r for r in range(12) if any(str(c.value).strip().startswith('<') for c in sh.row(r))][0]
        hdr = [str(c.value) for c in sh.row(tr - 1)]
        tags = [str(c.value).strip().strip('<>').strip() for c in sh.row(tr)]
        sub = ''
        n_g = 0
        for r in range(tr + 1, sh.nrows):
            c0 = sh.cell_value(r, 0)
            c1 = str(sh.cell_value(r, 1)).strip()
            if not isinstance(c0, float):
                if c1 and not c1[0].isdigit() and len(c1) < 80 and not c1.startswith('(') and ':' not in c1[:4]:
                    sub = c1
                continue
            n_g += 1
            cod = int(c0)
            e = fil.setdefault(cod, {'cod': cod, 'n': c1, 'sub': '', 'cient': '', 'grupo': GRUPOS_AF.get(g.replace('AG', ''), g), 'v': {}})
            if g.endswith('AG'):
                pass
            else:
                e['n'] = c1
                e['sub'] = sub
                e['cient'] = str(sh.cell_value(r, 2)).strip()
            for j, t in enumerate(tags):
                if not t or t not in TAG and not t.startswith('F'):
                    continue
                x = sh.cell_value(r, j)
                if not isinstance(x, float):
                    continue
                celdas += 1
                if t == 'ENERC':
                    u = hdr[j].lower()
                    e['v']['energia' if 'kcal' in u else 'energia_kj'] = x
                    continue
                k = TAG.get(t)
                if k is None:
                    k = 'fa_' + t.lower()  # otros ácidos grasos individuales (PescadosAG)
                if k in e['v'] and e['v'][k] != x:
                    rep.setdefault('af_conflictos', []).append(f'{cod} {k}: {e["v"][k]} vs {x} ({g})')
                e['v'][k] = x
        rep.setdefault('af_filas_por_hoja', {})[g] = n_g
    rep['af_alimentos'] = len(fil)
    rep['af_celdas'] = celdas
    out = []
    for cod, e in sorted(fil.items()):
        nom = e['n']  # el nombre final (con el subgrupo cuando hace falta) lo arma armar_app.py
        por = {k: v for k, v in e['v'].items() if k not in ('hcd', 'cenizas', 'n6', 'n3', 'energia_kj') and not k.startswith('fa_')}
        ext = {k: v for k, v in e['v'].items() if k not in por}
        out.append({'id': f'af:{cod}', 'n': nom, 'grupo': e['grupo'], 'base': 'ARGENFOODS', 'cient': e['cient'] or None,
                    'sub': e['sub'] or None, 'por100g': por, 'extra': ext, 'origen': {k: 'ARGENFOODS' for k in e['v']}})
    return out, celdas


if __name__ == '__main__':
    rep = {}
    s2 = sara2(json.load(open(sys.argv[1])), rep)
    af, _ = argenfoods(sys.argv[2], rep)
    json.dump({'sara2': s2, 'argenfoods': af}, open(sys.argv[3], 'w'), ensure_ascii=False)
    json.dump(rep, open(sys.argv[4], 'w'), ensure_ascii=False, indent=1)
    print('SARA2', len(s2), 'ARGENFOODS', len(af), 'errores', len(rep['sara2_errores']))
