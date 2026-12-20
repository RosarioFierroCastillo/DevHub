export const F104_SAMPLE_TEXT_A = `server.port=8080
db.host=pg-internal.sandbox.local
db.pool.max=15
feature.auditLog=true
cache.ttlSeconds=300`;

export const F104_SAMPLE_TEXT_B = `server.port=8080
db.host=pg-replica.sandbox.local
db.pool.max=25
feature.auditLog=true
feature.metrics=false
cache.ttlSeconds=300`;
