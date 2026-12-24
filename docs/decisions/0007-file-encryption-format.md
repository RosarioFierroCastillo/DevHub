# ADR 0007: Formato de cifrado de archivos (F3-08)

- **Estado:** Propuesto (pendiente de revisión de seguridad independiente)
- **Fecha:** 2026-12-24

## Decisión
Se usa solo Web Crypto, sin algoritmos propios.

| Posición | Bytes | Contenido |
|---|---|---|
| 0 | 5 | `LFENC` |
| 5 | 1 | Versión (`1`) |
| 6 | 4 | Iteraciones, entero sin signo *big-endian* |
| 10 | 16 | Sal aleatoria |
| 26 | 12 | Nonce aleatorio |
| 38 | resto | AES-256-GCM: datos cifrados y etiqueta de 16 bytes |

- **Clave:** PBKDF2-HMAC-SHA-256, 600,000 iteraciones, sobre la contraseña en UTF-8 normalizada (NFC).
- **Encabezado autenticado:** los 38 bytes son datos adicionales de GCM. Cambiar cualquiera impide descifrar.
- **Contenido:** longitud del nombre (2 bytes), nombre en UTF-8 y archivo. El nombre original también queda cifrado.
- Cada archivo usa sal y nonce nuevos, así que no se repite la combinación de clave y nonce.

## Consecuencias
- Sin la contraseña no hay recuperación; la pantalla lo advierte.
- El tamaño del archivo queda visible (aproximado).
- PBKDF2 resiste menos a equipos especializados que Argon2id. Se eligió porque está en todos los navegadores sin código adicional. La contraseña mínima es de 12 caracteres. El byte de versión permite cambiarlo después.
- Pruebas: ida y vuelta, contraseña incorrecta, alteración de datos y encabezado, y archivos truncados. No sustituyen una auditoría externa.
