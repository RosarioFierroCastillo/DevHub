# Guía de Despliegue en VPS, Respaldos y Operación

**Arquitectura:** Docker Compose + Caddy (HTTPS automático) + Frontend Estático + ASP.NET Core 8 API + PostgreSQL 16

---

## 1. Requisitos Recomendados del VPS

- **Dimensionamiento orientativo inicial (MVP):** 2 vCPU, 4 GB RAM, 40–60 GB SSD NVMe, Ubuntu Server 24.04 LTS o Debian 12.
- **Software requerido:** Docker Engine `>= 26.x` y Docker Compose Plugin `>= 2.27.x`, `curl`, `tar`, `sha256sum`, `ufw` (o firewall equivalente del proveedor).
- **Firewall y Red:**
  - Publicar únicamente puertos TCP `80` (HTTP/ACME), TCP/UDP `443` (HTTPS/HTTP3) y puerto SSH restringido por llaves Ed25519 e IP administrativa.
  - **Nunca** publicar el puerto `5432` de PostgreSQL ni el puerto `8080` interno de `api`/`web`.
- **DNS:** Configurar registros `A` y `AAAA` del dominio definitivo apuntando a la IP pública del VPS antes de activar HTTPS en producción.

---

## 2. Configuración Inicial y Secretos en Producción

Desde la raíz del repositorio en el VPS (`/opt/platform` o ruta elegida):

```bash
# 1. Crear archivo de variables de producción a partir de la plantilla
cp .env.example .env.prod

# 2. Editar APP_DOMAIN y TLS_EMAIL con el dominio y correo reales
# Ejemplo en .env.prod:
# APP_DOMAIN=herramientas.tudominio.com
# TLS_EMAIL=operaciones@tudominio.com
# POSTGRES_DB=platform_meta
# POSTGRES_USER=platform_app

# 3. Generar secreto fuerte para PostgreSQL fuera de Git con permisos 0600
mkdir -p infra/secrets
openssl rand -base64 36 | tr -d '\n' > infra/secrets/postgres_password.txt
chmod 600 infra/secrets/postgres_password.txt
chmod +x infra/postgres/init-app-role.sh infra/scripts/*.sh
```

---

## 3. Personalización de Identidad Comercial sin Recompilar (White-Label)

La identidad de marca se monta en producción como volumen de solo lectura (`:ro`) sobre el contenedor `web`:
- Configuración: `apps/web/public/config/brand.json`
- Logotipo y favicon: `apps/web/public/branding/logo.svg` y `favicon.svg`

Para cambiar nombre comercial, colores, tipografía permitida o enlaces legales en caliente:
1. Edita `apps/web/public/config/brand.json` y/o reemplaza los archivos SVG en `apps/web/public/branding/`.
2. Recarga la página en el navegador (`brand.json` se sirve con `Cache-Control: no-cache, must-revalidate`). **No requiere reconstruir imágenes Docker.**

### 3.1 Fases visibles y uso sin conexión

- `features.maxEnabledPhase` en `brand.json` decide hasta qué fase se muestra (`1`, `2` o `3`). `features.overrides` permite ocultar una herramienta, por ejemplo `{ "F3-08": false }`.
- `/sw.js`, `/manifest.webmanifest` y `/config/brand.json` se sirven con `no-cache` (`Caddyfile.web`). Si otro proxy los guarda, los usuarios no recibirán versiones nuevas.
- El uso sin conexión requiere HTTPS.

### 3.2 Anuncios, contacto y buscador

La versión actual muestra anuncios inventados (`ads.mode: "preview"`). Antes de publicar, usa `"off"` o completa estos pasos. Decisiones en el [ADR 0014](decisions/0014-ads-and-content.md).

1. En `brand.json`, escribe `brand.siteUrl` (`https://tudominio.com`) y `brand.contactUrl` (`mailto:correo@tudominio.com`).
2. Publica con `ads.mode: "off"` y solicita la revisión en AdSense. Al recibir el identificador, ponlo en `ads.client` (`ca-pub-` y 16 números) y vuelve a compilar: así se crea `/ads.txt`.
3. En AdSense crea cuatro bloques de anuncios de display y copia sus números en `ads.slots` (`home`, `sides`, `sidebar` y `guide`). No actives los anuncios automáticos: Google los pondría junto a los botones.
4. En AdSense, abre *Privacidad y mensajes* y activa el mensaje de consentimiento para Europa, Reino Unido y Suiza.
5. Ajusta la política CSP. La actual bloquea todo lo externo, incluidos los anuncios. Google [solo admite una política con `nonce`](https://support.google.com/adsense/answer/16283098), un código distinto en cada visita que también debe aparecer en cada `<script>` del HTML. **Este paso no está hecho ni ensayado:** depende del servidor definitivo y debe probarse ahí, junto con el uso sin conexión.
6. Cambia `ads.mode` a `"live"` y comprueba una herramienta con anuncios y otra sin ellos, como Firmar PDF.

`brand.json` se lee al abrir la página, pero `sitemap.xml`, `ads.txt` y los HTML de cada herramienta se crean al compilar. Después de cambiar `siteUrl`, `client`, el nombre o las herramientas visibles, compila de nuevo.

---

## 4. Despliegue Controlado y Orden de Migraciones

En `infra/compose.prod.yml`, el servicio `api` declara `depends_on` sobre el contenedor efímero `migrator` (`service_completed_successfully`), y `caddy` espera a los *healthchecks* de `api` y `web`. Esto garantiza que **ningún tráfico externo llegue al API antes de completar las migraciones de PostgreSQL**.

```bash
# Validar sintaxis y variables antes de aplicar cambios
docker compose --env-file .env.prod -f infra/compose.prod.yml config -q

# Ejecutar flujo completo (respaldo -> build -> migración -> arranque -> smoke tests)
./infra/scripts/deploy.sh

# Verificar estado de contenedores y healthchecks
docker compose --env-file .env.prod -f infra/compose.prod.yml ps
```

---

## 5. Entorno Local con Docker Compose

```bash
cp .env.example .env
# Ajustar POSTGRES_PASSWORD en .env con una contraseña local de desarrollo
docker compose up -d --build
BASE_URL=http://127.0.0.1:8088 ./infra/scripts/smoke-test.sh
```

---

## 6. Respaldos, Restauración y Rollback

### 6.1 Respaldo Automatizable (`pg_dump` + Marca + SHA-256)
```bash
./infra/scripts/backup.sh
```
Genera en `./backups/<UTC_TIMESTAMP>/`:
- `postgres_meta.dump` (volcado binario personalizado `pg_dump --format=custom`)
- `branding_config.tar.gz` (`brand.json` + carpeta `branding/`)
- `SHA256SUMS`

> **Política recomendada:** Cifrar el directorio generado con `age` o `gpg` y sincronizarlo a almacenamiento externo fuera del VPS. No existen datos de usuarios que respaldar porque las herramientas locales no persisten entradas.

### 6.2 Restauración Verificada
```bash
./infra/scripts/restore.sh ./backups/<UTC_TIMESTAMP>
```

### 6.3 Procedimiento de Rollback de Release
1. Identificar el commit o etiqueta estable anterior (`git checkout <tag-anterior>`).
2. Si la versión fallida introdujo migraciones de esquema incompatibles, restaurar el respaldo previo mediante `./infra/scripts/restore.sh ./backups/<TIMESTAMP_PREVIO>`.
3. Reconstruir y levantar la versión estable:
   ```bash
   docker compose --env-file .env.prod -f infra/compose.prod.yml up -d --build
   ./infra/scripts/smoke-test.sh
   ```

---

## 7. Herramientas de Red (`F3-01` a `F3-04`), opcionales

Están apagadas. Actívalas primero en un servidor de ensayo, no en producción.

```bash
# 1. En .env.prod: servidores DNS que recibirán los dominios consultados, y la IP pública del propio VPS
# NETWORK_DNS_SERVERS=1.1.1.1,9.9.9.9
# NETWORK_BLOCKED_CIDRS=<IP_DEL_VPS>/32

# 2. Cortafuegos, como root. Repetir en cada arranque del VPS y después de reiniciar Docker
NETWORK_DNS_SERVERS=1.1.1.1,9.9.9.9 ./infra/scripts/network-egress-firewall.sh apply

# 3. Desplegar con el servicio aislado (se detiene si falta el cortafuegos)
NETWORK_TOOLS=true ./infra/scripts/deploy.sh
```

Comprueba el aislamiento desde dentro del contenedor. **Los tres primeros deben fallar** y el último debe funcionar:

```bash
NT="docker compose --env-file .env.prod -f infra/compose.prod.yml -f infra/compose.network.yml exec network-tools"
$NT wget -T 5 -q -O- http://169.254.169.254/
$NT wget -T 5 -q -O- http://api:8080/health/live
$NT nc -w 5 -z postgres 5432
$NT wget -T 5 -q -O /dev/null http://1.1.1.1/ && echo "internet: correcto"
```

Abre `https://<dominio>/api/v1/network/ip` desde dos conexiones distintas (por ejemplo, casa y celular): cada una debe mostrar su propia IP. Si todo es correcto, cambia `networkTools` a `true` en `brand.json` para mostrar las herramientas.

**Para apagarlas:** regresa `networkTools` a `false` y despliega sin `NETWORK_TOOLS`, agregando `--remove-orphans` para retirar el servicio.
