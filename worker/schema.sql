-- D1 `ruta-2027`. Ya aplicado en Cloudflare; se guarda aca como referencia.
CREATE TABLE IF NOT EXISTS docs (u TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (u, id));
-- Pedidos de IA por codigo y por dia (tope diario, ver IA_TOPE_DIA en worker.js).
CREATE TABLE IF NOT EXISTS ia_uso (u TEXT NOT NULL, dia TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (u, dia));
