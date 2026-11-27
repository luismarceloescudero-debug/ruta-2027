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
-- Login con GitHub + cookie de sesion (docs/specs/login-github-cookie.md, F0/F1). Solo se guarda el HASH del token (th), nunca el token.
-- gh = id numerico de GitHub; u NULL = sesion pendiente (todavia sin vincular al codigo). emitida = cuando se emitio ESTE token (rotacion cada 30 dias);
-- rota = cuando se reemplazo por otro token (gracia de 2 min; si reaparece despues se asume robo); ua/red = hash del navegador y de la red /64 que lo rotó.
CREATE TABLE IF NOT EXISTS sesiones (th TEXT PRIMARY KEY, gh INTEGER NOT NULL, u TEXT, creada INTEGER NOT NULL, ultimo INTEGER NOT NULL, vence INTEGER NOT NULL, emitida INTEGER NOT NULL, rota INTEGER, ua TEXT, red TEXT);
CREATE INDEX IF NOT EXISTS sesiones_gh ON sesiones (gh);
CREATE INDEX IF NOT EXISTS sesiones_vence ON sesiones (vence);
-- Vinculo unico github -> codigo: la base garantiza que un gh tenga un solo u y un u un solo gh (sin carreras).
CREATE TABLE IF NOT EXISTS vinculos (gh INTEGER PRIMARY KEY, u TEXT NOT NULL UNIQUE, creado INTEGER NOT NULL);
-- Inicios de login en curso (state de OAuth, de un solo uso): solo hashes, vencen a los 10 minutos.
CREATE TABLE IF NOT EXISTS oauth_estados (sh TEXT PRIMARY KEY, verif TEXT NOT NULL, nh TEXT NOT NULL, vence INTEGER NOT NULL);
