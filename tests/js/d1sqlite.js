// D1 de prueba sobre SQLite real (node:sqlite): entiende PRIMARY KEY, UNIQUE, RETURNING y batch (transaccion), a diferencia
// de la D1 falsa de worker.test.js. Carga el mismo worker/schema.sql que se aplica en Cloudflare. No toca ninguna red.
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

function d1() {
  const db = new DatabaseSync(":memory:");
  db.exec(fs.readFileSync(path.join(__dirname, "..", "..", "worker", "schema.sql"), "utf8"));
  const consultas = [];
  const filas = (sql) => /^\s*SELECT/i.test(sql) || /\bRETURNING\b/i.test(sql);
  const sentencia = (sql, args = []) => ({
    sql, args,
    bind: (...a) => sentencia(sql, a),
    first: async () => { consultas.push(sql); const r = db.prepare(sql).get(...args); return r ? { ...r } : null; },
    all: async () => { consultas.push(sql); return { results: db.prepare(sql).all(...args).map((r) => ({ ...r })) }; },
    run: async () => { consultas.push(sql); const r = db.prepare(sql).run(...args); return { success: true, meta: { changes: Number(r.changes) } }; },
  });
  return {
    db, consultas,
    prepare: (sql) => sentencia(sql),
    // Como D1: todas las sentencias van en una sola transaccion; si una falla se deshace todo.
    batch: async (lista) => {
      db.exec("BEGIN");
      try {
        const out = [];
        for (const s of lista) {
          consultas.push(s.sql);
          const p = db.prepare(s.sql);
          if (filas(s.sql)) out.push({ results: p.all(...s.args).map((r) => ({ ...r })), meta: { changes: 0 } });
          else out.push({ results: [], meta: { changes: Number(p.run(...s.args).changes) } });
        }
        db.exec("COMMIT");
        return out;
      } catch (e) { db.exec("ROLLBACK"); throw e; }
    },
  };
}
module.exports = { d1 };
