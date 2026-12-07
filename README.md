# Nutrición del hogar

App para que **Fede y April** registren lo que comen (pesado en gramos), vean macro y micronutrientes, registren y planifiquen su actividad física, sigan su peso y composición corporal, y **compitan** por quién cumple mejor sus propias metas.

Es una **PWA** con la misma arquitectura que [`finanzas-hogar`](https://github.com/FedeAllegri79/finanzas-hogar): se abre en Safari, se agrega a la pantalla de inicio y funciona sin internet. Los datos viven en cada teléfono y se sincronizan, cifrados, con un repositorio privado.

> **CONTIENE SUPUESTOS A VERIFICAR** — ver [docs/supuestos.md](docs/supuestos.md). El gasto energético y las referencias de nutrientes están **pendientes** de la memoria técnica: hasta entonces la app no calcula objetivos, usa las metas que carga cada uno.

## Qué hace (fase 1)

| Sección | Para qué |
|---|---|
| Hoy | Puntos y racha de los dos, energía y macros, críticos de la dieta vegetariana, metas del día, actividad, suplementos y hábitos |
| Comidas | Desayuno, almuerzo, merienda, cena y colación en gramos; copiar de ayer; totales en kcal y kJ |
| Alimentos | Búsqueda en USDA FoodData Central, código de barras en Open Food Facts, carga manual desde la etiqueta; porciones caseras |
| Recetas | Ingredientes crudos pesados y peso final cocido: composición por 100 g de lo que se come |
| Nutrientes | 39 nutrientes (macros, lípidos, minerales, vitaminas) por día o promedio de 7 y 30 días, con aviso de datos incompletos |
| Actividad | Sesiones (duración, esfuerzo, distancia, kcal del reloj, series × reps × kg) y **plan semanal** con actividades autónomas y que dependen de otros, con alternativa |
| Cuerpo | Peso con tendencia, % de grasa, masa grasa y magra, cintura |
| Competencia | Puntos diarios por cumplimiento de metas propias, metas semanales, desafíos con premio, ranking semanal y mensual, rachas |
| Más | Metas, suplementos, análisis de sangre, perfiles, ajustes y sincronización |

## Documentación

- [Arquitectura](docs/arquitectura.md): modelo de datos, pantallas, cálculo de puntos, integraciones y roadmap
- [Supuestos y pendientes](docs/supuestos.md)
- [Seguridad](docs/seguridad.md)
- [Guía de instalación](docs/guia-instalacion.md)

## Desarrollo

```bash
npm test                 # pruebas de cálculo (Node 18+)
npm run serve            # sirve app/ en http://localhost:8766
npm run e2e              # prueba de punta a punta en Chromium (requiere Playwright)
python3 scripts/sw_lista.py   # regenera la lista de archivos del service worker
```

Cada push a `main` corre las pruebas y, si pasan, publica `app/` en GitHub Pages. Al cambiar archivos, subir `VERSION` en `app/sw.js` y `APP_VERSION` en `app/js/app.js`.

## Fuentes de datos

- USDA FoodData Central: dominio público (U.S. Department of Agriculture, Agricultural Research Service).
- Open Food Facts: Open Database License (ODbL). © colaboradores de Open Food Facts. La app guarda el origen de cada alimento y no redistribuye la base.
