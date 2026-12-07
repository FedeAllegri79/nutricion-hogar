"""Regenera la lista SHELL de app/sw.js con todos los archivos de app/ (correr después de agregar o quitar archivos)."""
import os, re, sys
APP = os.path.join(os.path.dirname(__file__), '..', 'app')
files = sorted(os.path.relpath(os.path.join(r, f), APP).replace(os.sep, '/') for r, _, fs in os.walk(APP) for f in fs)
files = [f for f in files if f not in ('sw.js', 'icons/icon-512.png')]
sw = open(os.path.join(APP, 'sw.js')).read()
lista = "const SHELL = [\n  " + ",\n  ".join(f"'{f}'" for f in ['./'] + files) + "];"
sw = re.sub(r"const SHELL = \[.*?\];", lambda m: lista, sw, flags=re.S)
open(os.path.join(APP, 'sw.js'), 'w').write(sw)
print(len(files), 'archivos')
