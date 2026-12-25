# ADR 0008: Herramientas de red aisladas (F3-01 a F3-04)

- **Estado:** Propuesto (programa probado; falta ensayar el aislamiento en Docker y una revisión de seguridad independiente)
- **Fecha:** 2026-12-24

## Contexto
Estas herramientas hacen que el servidor se conecte a destinos que elige un visitante. Sin protección, servirían para alcanzar la base de datos, otros equipos de la red o los metadatos del proveedor de nube (SSRF).

## Decisión
1. **Proceso aparte.** Con `ENABLE_NETWORK_TOOLS=true` el programa solo atiende `/api/v1/network/*` y `/health/live`. No arranca si recibe datos de PostgreSQL. En Docker es el servicio `network-tools`, que no comparte red con la base ni con el API principal.
2. **Apagadas por omisión en dos lugares:** el servicio (`infra/compose.network.yml` no se usa solo) y la página (`features.networkTools` en `brand.json`).
3. **Destinos:** solo dominios públicos, `http`/`https` en 80/443, sin usuario ni contraseña. No se aceptan IP en ninguna notación.
4. **Direcciones:** se rechaza todo lo que no sea global (IPv4 e IPv6, incluidas las IPv4 dentro de IPv6). Una sola dirección interna invalida el dominio.
5. **Sin segunda resolución:** se conecta a la dirección exacta que se validó, conservando el nombre para TLS. Un DNS que cambia de respuesta no tiene efecto. Cada redirección repite todo; máximo 3.
6. **Certificados:** no se descargan los emisores escritos dentro del certificado, porque podrían apuntar a un servicio interno. Por eso un sitio que no envía su certificado intermedio aparece como incompleto. Tampoco se consulta la revocación.
7. **Límites:** 5 s por paso y 15 s en total; 32 KiB de encabezados; el contenido no se descarga; 20 consultas por minuto por visitante, 30 por dominio y 10 simultáneas (configurables).
8. **Privacidad:** la consulta viaja en el cuerpo, no en la dirección; no hay historial y el registro no incluye dominios.
9. **IP del visitante:** `X-Forwarded-For` solo se acepta de la red de Caddy.
10. **Cortafuegos del VPS:** segunda barrera independiente (`infra/scripts/network-egress-firewall.sh`).

Dependencia nueva: `DnsClient` 1.8.0 (Apache-2.0), para consultar solo a los servidores DNS elegidos y no al DNS interno de Docker.

## Consecuencias
- El proveedor DNS elegido ve los dominios consultados.
- Los límites viven en memoria: se reinician con el servicio y no se comparten entre copias.
- Según la red de Docker, los visitantes por IPv6 podrían verse con una misma dirección y compartir cuota. Hay que comprobarlo en el ensayo.
