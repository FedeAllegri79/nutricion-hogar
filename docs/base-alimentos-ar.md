# Base de alimentos argentina (v0)

`app/data/alimentos_ar_v0.json` reúne, en español y por 100 g de porción comestible:

- **SARA 2** — Ministerio de Salud de la Nación (2022). *SARA 2: Tabla de composición química de alimentos para Argentina. Compilación para ENNyS 2*. ISBN 978-950-38-0313-4. https://ri.conicet.gov.ar/handle/11336/258411 — 906 alimentos (930 menos los 24 suplementos de la Tabla 26), 31 de los 39 nutrientes de la app. Cada dato conserva su fuente según el color de la celda (Tabla 1 del documento): ARGENFOODS, USDA, tabla inglesa, FNDDS, rótulos, cero asumido, agua por diferencia.
- **ARGENFOODS** — Universidad Nacional de Luján. Tabla de Composición de Alimentos, Excel por grupo (17/03/2026). https://www.argenfood.unlu.edu.ar/ — 471 alimentos, con cortes vacunos de novillito y del INTA medidos en Argentina. Uso no comercial, sin recortes, con cita.

Códigos de origen por nutriente (`o`): AF ARGENFOODS · US USDA · UK tabla inglesa · FN FNDDS · RO rótulos y otras fuentes · C0 cero asumido · AD agua por diferencia · H heredado del promedio SARA 2 de la categoría del corte (S-AL3, S-AL4).

Vacío no es cero: si la fuente no informa un nutriente, el alimento no tiene esa clave.

## Cómo se genera y se verifica (`scripts/alimentos/`)
1. `importar_sara2.py SARA2.pdf sara2_crudo.json`: lee las grillas rotadas del PDF celda por celda (texto y color de fondo).
2. `construir_base.py`: une las tablas A (macronutrientes) y B (vitaminas y minerales) por nombre y lee los Excel de ARGENFOODS por código INFOODS.
3. `verificar.py`: compara cada fila de SARA 2 con una extracción independiente (`pdftotext -layout`) y cada celda numérica de los Excel con el JSON.
4. `armar_app.py`: arma el JSON de la app (nombres, herencia de micronutrientes de cortes, sinónimos).

Resultado de la verificación (2026-12-07): SARA 2, 1857 de 1859 filas idénticas a la extracción independiente; las 2 restantes difieren solo por el "10" del nombre "McNuggets x 10". ARGENFOODS: 5397 de 5397 celdas encontradas con el mismo valor. Faltantes de la fuente: "Salmón blanco, crudo" no tiene fila en la tabla 9.B de SARA 2.

Pendiente: completar con USDA los 8 nutrientes que SARA 2 no tiene (Mn, Se, I, vitaminas E, K, B5, B6, colina) eligiendo un equivalente FDC por alimento.
