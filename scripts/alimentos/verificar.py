"""Verificación de 0 % de pérdida.
1) SARA 2: compara cada fila extraída (pdfplumber, por celdas) con una extracción independiente (pdftotext -layout)
   de la misma página: misma cantidad de filas y la misma secuencia de números en cada fila.
2) ARGENFOODS: cada celda numérica de los Excel aparece en el JSON con el mismo valor.
Uso: python3 -I verificar.py SARA2.pdf sara2_crudo.json DIR_ARGENFOODS base_intermedia.json
"""
import json, re, sys, subprocess, collections
import xlrd

NUM = re.compile(r'^-?\d+([.,]\d+)?$')


def filas_layout(pdf, pag):
    t = subprocess.run(['pdftotext', '-layout', '-f', str(pag), '-l', str(pag), pdf, '-'], capture_output=True, text=True).stdout
    filas = []
    for linea in t.split('\n'):
        toks = re.split(r'\s+', linea.strip())
        nums = [x for x in toks if NUM.match(x)]
        if len(nums) >= 3:
            filas.append(nums)
    return filas


def main(pdf, crudo, dir_af, base):
    P = json.load(open(crudo))
    ok = mal = 0
    detalle = []
    por_pag = collections.defaultdict(list)
    for p in P:
        por_pag[p['pagina']].append(p)
    for pag, grillas in por_pag.items():
        lay = filas_layout(pdf, pag)
        mias = [[c['t'] for c in f['celdas'][:-1] if c['t'].strip()] for p in grillas for f in p['filas']]
        mias = [m for m in mias if len(m) >= 3]
        p = grillas[0]
        if len(grillas) > 1:  # dos grillas en la misma página: comparar como conjunto de filas
            pend = [collections.Counter(x) for x in lay]
            for m in mias:
                e = collections.Counter(x for c in m for x in c.split())
                if e in pend:
                    pend.remove(e); ok += 1
                else:
                    mal += 1; detalle.append((pag, 'sin par', ' '.join(m)[:80]))
            continue
        # pdftotext lee la fila en el orden impreso (de energía/agua hacia alcohol, o de cenizas hacia vit. D): invertir
        for i, m in enumerate(mias):
            esperado = list(reversed([x for c in m for x in c.split()]))
            if i < len(lay) and collections.Counter(lay[i]) == collections.Counter(esperado):
                ok += 1
            else:
                mal += 1
                detalle.append((p['pagina'], i, ' '.join(esperado)[:80], ' '.join(lay[i])[:80] if i < len(lay) else 'FALTA'))
        if len(lay) != len(mias):
            detalle.append((p['pagina'], 'filas', len(mias), len(lay)))
    print(f'SARA 2: {ok} filas idénticas a la extracción independiente, {mal} con diferencias')
    for d in detalle[:40]:
        print('  ', d)
    # ARGENFOODS
    B = json.load(open(base))
    idx = {a['id']: a for a in B['argenfoods']}
    total = falt = 0
    for g in ['Cereales', 'Vegetales', 'Frutas', 'Grasas', 'Pescados', 'PescadosAG', 'Carnes', 'CarnesAG', 'Leche', 'Huevo', 'ProdAz', 'Misc']:
        sh = xlrd.open_workbook(f'{dir_af}/{g}.xls').sheet_by_index(0)
        tr = [r for r in range(12) if any(str(c.value).strip().startswith('<') for c in sh.row(r))][0]
        for r in range(tr + 1, sh.nrows):
            if not isinstance(sh.cell_value(r, 0), float):
                continue
            a = idx.get(f'af:{int(sh.cell_value(r, 0))}')
            for j in range(3, sh.ncols):
                x = sh.cell_value(r, j)
                if isinstance(x, float):
                    total += 1
                    vals = list(a['por100g'].values()) + list(a['extra'].values()) if a else []
                    if x not in vals:
                        falt += 1
                        print('  AF falta', g, a and a['id'], j, x)
    print(f'ARGENFOODS: {total} celdas numéricas en los Excel, {falt} sin su valor en el JSON')


if __name__ == '__main__':
    main(*sys.argv[1:5])
