"""Extrae las tablas de SARA 2 (Ministerio de Salud de la Nación, 2022) del PDF.

Las páginas de tablas están rotadas 90°: cada alimento es una banda vertical (x) y cada
nutriente una banda horizontal (y). Cada celda tiene un rectángulo de fondo cuyo color indica
la fuente del dato (Tabla 1 del documento, p. 13). Salida: JSON crudo con texto y color por celda.
Uso: python3 -I importar_sara2.py SARA2.pdf salida.json
"""
import json, re, sys, collections
import pdfplumber

COLORES = {  # SARA 2, p. 13, Tabla 1 (nombre del color → fuente). Valores RGB medidos en el PDF.
}

def r1(v):
    return round(v, 1)

def texto(chars):
    """Texto rotado: las líneas están separadas en x; dentro de cada línea se lee de abajo hacia arriba."""
    if not chars:
        return ''
    lineas = collections.defaultdict(list)
    for c in chars:
        lineas[round(c['x0'] / 2.5)].append(c)
    partes = []
    for k in sorted(lineas):
        cs = sorted(lineas[k], key=lambda c: -c['top'])
        s = ''
        prev = None
        for c in cs:
            if prev is not None and prev['top'] - c['bottom'] > 1.2:
                s += ' '
            s += c['text']
            prev = c
        partes.append(s.strip())
    return ' '.join(p for p in partes if p)

def color(rc):
    c = rc['non_stroking_color']
    return tuple(round(x, 3) for x in c) if isinstance(c, (list, tuple)) else c

def bandas(p):
    """Bandas de la grilla a partir de las líneas del borde de la tabla."""
    v = [l for l in p.lines if abs(l['x0'] - l['x1']) < 0.1]
    h = [l for l in p.lines if abs(l['top'] - l['bottom']) < 0.1]
    if not v or not h:
        return [], []
    xi = min(l['x0'] for l in v)
    yb = sorted({(r1(l['top']), r1(l['bottom'])) for l in v if abs(l['x0'] - xi) < 0.2})
    ti = min(l['top'] for l in h)
    xb = sorted({(r1(l['x0']), r1(l['x1'])) for l in h if abs(l['top'] - ti) < 0.2})
    return xb, yb


def dentro(c, x0, x1, y0, y1):
    xm = (c['x0'] + c['x1']) / 2
    ym = (c['top'] + c['bottom']) / 2
    return x0 - 0.5 <= xm <= x1 + 0.5 and y0 - 0.5 <= ym <= y1 + 0.5


def procesar(pdf_path):
    pdf = pdfplumber.open(pdf_path)
    paginas = []
    for i, pagina in enumerate(pdf.pages):
        if not pagina.lines:
            continue
        # Algunas páginas (p. ej. 92 y 139) traen dos grillas (A y B) una al lado de la otra: se separan por huecos en x.
        hs = sorted((l['x0'], l['x1']) for l in pagina.lines if abs(l['top'] - l['bottom']) < 0.1)
        regiones = []
        for a, b in hs:
            if regiones and a <= regiones[-1][1] + 15:
                regiones[-1][1] = max(regiones[-1][1], b)
            else:
                regiones.append([a, b])
        regiones = [r for r in regiones if r[1] - r[0] > 100]
        cortes = []
        ini = 0
        for a, b in regiones:
            cortes.append(pagina.crop((ini, 0, min(b + 1, pagina.width), pagina.height)))
            ini = b + 1
        for p in cortes:
          if True:
            rects = [r for r in p.rects if r['width'] < 60 and r['height'] < 60]
            xb, yb = bandas(p)
            if not xb:
                continue
            # Columnas de encabezado: hasta la de unidades (g, mg, µg, Kcal) inclusive; después, un alimento por columna.
            UNI = {'g', 'mg', 'µg', 'Kcal', 'kcal', ''}
            iu = None
            for k, (x0, x1) in enumerate(xb):
                ts = [texto([c for c in p.chars if dentro(c, x0, x1, y0, y1)]) for (y0, y1) in yb[:-1]]
                if ts and all(t.replace(' ', '') in UNI for t in ts) and any(ts):
                    iu = k
                    break
            if iu is None:
                continue
            cabx = xb[:iu]
            fx = xb[iu + 1:]
            rx = xb[iu][1]
            titulo = texto([c for c in p.chars if c['x1'] < cabx[0][0] - 0.5]) if cabx else ''
            m = re.search(r'Tabla\s*(\d+)\s*\.?\s*([AB])', titulo, re.I)
            if not m:
                continue
            cab = [texto([c for c in p.chars if c['x1'] <= rx and c['x0'] >= cabx[0][0] - 0.5 and y0 - 0.5 <= (c['top'] + c['bottom']) / 2 <= y1 + 0.5]) for (y0, y1) in yb]
            filas = []
            for (x0, x1) in fx:
                celdas = []
                for (y0, y1) in yb:
                    cs = [c for c in p.chars if dentro(c, x0, x1, y0, y1)]
                    rc = [r for r in rects if abs(r['x0'] - x0) < 0.8 and abs(r['top'] - y0) < 0.8]
                    celdas.append({'t': texto(cs), 'c': color(rc[0]) if rc else None})
                filas.append({'celdas': celdas})
            notas = texto([c for c in p.chars if c['x0'] > fx[-1][1] + 0.5]) if fx else ''
            h = ''.join(cab).replace(' ', '')
            # El título impreso a veces dice A en páginas B (p. ej. p. 23, 29, 85): manda el encabezado.
            u0 = cab[0].replace(' ', '') if cab else ''
            parte = 'B' if u0.endswith('µg') else ('A' if u0.endswith('g') else '?')  # 1.ª fila: Vitamina D (µg) en B, Alcohol (g) en A
            paginas.append({'pagina': i + 1, 'tabla': m.group(1), 'parte': parte, 'parte_titulo': m.group(2).upper(), 'titulo': titulo[:160],
                            'encabezados': cab, 'filas': filas, 'notas': notas})
    return paginas

if __name__ == '__main__':
    out = procesar(sys.argv[1])
    json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=0)
    print(len(out), 'páginas de tablas;', sum(len(p['filas']) for p in out), 'filas')
