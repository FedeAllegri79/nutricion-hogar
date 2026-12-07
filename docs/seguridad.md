# Seguridad y privacidad

## Dónde está cada cosa

| Qué | Dónde | Quién lo puede ver |
|---|---|---|
| Código de la app | `nutricion-hogar` (público) y GitHub Pages | Cualquiera. No contiene datos ni claves |
| Datos de salud y alimentación | IndexedDB de cada teléfono | Quien tenga el teléfono desbloqueado |
| Copia sincronizada | `nutricion-datos/datos/nutricion.enc.json` (privado) | Solo ustedes, y **cifrada**: sin la contraseña es ilegible |
| Token de GitHub | `localStorage` de cada teléfono | Nunca se sube a ningún lado |
| Contraseña de datos | `localStorage` de cada teléfono | Nunca se sube a ningún lado |
| API key de USDA | Dentro de los datos (cifrada) | Igual que los datos |

## Cifrado

- **AES-256-GCM** con clave derivada de la contraseña por **PBKDF2-SHA256, 310 000 iteraciones** y sal aleatoria de 16 bytes.
- Vector de inicialización nuevo en cada escritura. GCM además detecta si el archivo fue alterado.
- Todo ocurre en el teléfono con la Web Crypto API del navegador. GitHub solo recibe el resultado cifrado.
- Implementación: [`app/js/crypto.js`](../app/js/crypto.js).

## Capas de protección

1. **Repositorio privado:** el archivo no es accesible por URL (a diferencia de un gist "secreto", que cualquiera con el enlace puede leer). La app se niega a sincronizar si el repositorio de datos es público.
2. **Token mínimo:** acceso solo a `nutricion-datos`, solo permiso *Contents*. No puede tocar otros repositorios ni la cuenta.
3. **Cifrado de extremo a extremo:** aunque alguien obtuviera el archivo o el token, sin la contraseña no lee nada.

## Servicios externos que usa la app

| Servicio | Qué recibe |
|---|---|
| GitHub (api.github.com) | El archivo cifrado |
| api.nal.usda.gov (USDA) | El texto que se busca (nombre de alimento) y la API key |
| world.openfoodfacts.org | El código de barras que se busca |

## Límites conocidos

- Quien tenga un teléfono **desbloqueado** puede abrir la app. Usen bloqueo del teléfono.
- El token y la contraseña quedan guardados en el teléfono para no pedirlos en cada uso. Si se pierde un teléfono, borrá el token (ver la guía).
- La contraseña no se puede recuperar.

