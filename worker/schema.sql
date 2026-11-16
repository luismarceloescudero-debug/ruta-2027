-- D1 `ruta-2027`. Ya aplicado en Cloudflare; se guarda aca como referencia.
CREATE TABLE IF NOT EXISTS docs (u TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (u, id));
-- Pedidos de IA por codigo y por dia (tope diario, ver IA_TOPE_DIA en worker.js).
CREATE TABLE IF NOT EXISTS ia_uso (u TEXT NOT NULL, dia TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (u, dia));
-- Cada búsqueda en vivo queda auditada (qué se pidió, qué proveedor, cuánto tardó, qué devolvió).
CREATE TABLE IF NOT EXISTS auditoria (id TEXT PRIMARY KEY, u TEXT NOT NULL, ts INTEGER NOT NULL, tipo TEXT, q TEXT, prov TEXT, ms INTEGER, n INTEGER, estado TEXT, urls TEXT);
CREATE INDEX IF NOT EXISTS auditoria_u_ts ON auditoria (u, ts);
-- Revisión diaria del Worker (cron): una fila por chequeo, todas con el mismo ts por corrida.
CREATE TABLE IF NOT EXISTS salud (ts INTEGER NOT NULL, chequeo TEXT NOT NULL, ok INTEGER NOT NULL, ms INTEGER, detalle TEXT);
CREATE INDEX IF NOT EXISTS salud_ts ON salud (ts);
