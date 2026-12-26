import { DatabaseSync } from 'node:sqlite';
export function open(file) {
const sq = new DatabaseSync(file);
sq.exec('PRAGMA journal_mode=WAL');
// نفس شكل D1
const stmt = (q, a = []) => {
  const args = () => /\?\d/.test(q) ? [Object.fromEntries(a.map((v, i) => ['?' + (i + 1), v]))] : a;
  return {
    bind: (...x) => stmt(q, x),
    first: async () => sq.prepare(q).get(...args()) ?? null,
    all: async () => ({ results: sq.prepare(q).all(...args()) }),
    run: async () => { const r = sq.prepare(q).run(...args()); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; }
  };
};
return { prepare: q => stmt(q), batch: async l => { sq.exec('BEGIN'); try { for (const s of l) await s.run(); sq.exec('COMMIT'); } catch (e) { sq.exec('ROLLBACK'); throw e; } } };
}
