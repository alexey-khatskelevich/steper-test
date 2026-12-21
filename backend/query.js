// The console accepts a small SELECT grammar. Only schema identifiers enter SQL.
const pattern =
  /^select\s+(\*|[a-z_, ]+)\s+from\s+(orders|events|ledger|logs)(?:\s+where\s+([a-z_]+)\s*=\s*(?:'([^']*)'|(-?\d+)))?(?:\s+limit\s+(\d+))?\s*;?$/i;
export function query(db, sql) {
  if (typeof sql !== "string" || sql.length > 1500)
    throw Error("Проверьте запрос");
  const parts = pattern.exec(sql.trim());
  if (!parts)
    throw Error("SELECT поля FROM таблица [WHERE поле = 'значение'] [LIMIT n]");
  const [, fields, name, column, text, number, limit] = parts;
  const table = name.toLowerCase();
  const names = db
    .prepare("PRAGMA table_info(" + table + ")")
    .all()
    .map((row) => row.name);
  function identifier(value) {
    const key = value.trim().toLowerCase();
    if (!names.includes(key)) throw Error("Неизвестное поле");
    return '"' + key + '"';
  }
  const keys =
    fields === "*" ? "*" : fields.split(",").map(identifier).join(",");
  const where = column ? " WHERE " + identifier(column) + " = ?" : "";
  const args = column ? [text ?? number] : [];
  const n = Math.min(100, Number(limit ?? 100));
  return db
    .prepare(
      "SELECT " +
        keys +
        " FROM " +
        table +
        where +
        " ORDER BY rowid DESC LIMIT ?",
    )
    .all(...args, n);
}
