export const F119_SAMPLE_LOGS = `2026-12-19T14:01:02.110Z [INFO] [Gateway] Servicio iniciado en puerto 8080
2026-12-19T14:01:05.420Z [WARN] [PoolDb] Latencia elevada detectada (420 ms)
2026-12-19T14:01:09.801Z [ERROR] [OrderWorker] Timeout al procesar lote 8812
   at Worker.ProcessBatch(Int32 batchId) in /src/Worker.cs:line 74
{"timestamp":"2026-12-19T14:01:12Z","level":"error","service":"OrderWorker","message":"Timeout al procesar lote 8813"}
192.0.2.44 - - [19/Dec/2026:14:01:15 +0000] "GET /api/v1/tools HTTP/1.1" 200 1840
192.0.2.44 - - [19/Dec/2026:14:01:16 +0000] "GET /health/ready HTTP/1.1" 503 192`;
