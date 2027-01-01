import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const ADVISORY_LOCK_KEY = 8142293;
const MIGRATIONS_DIR = "db/migrations";

const url = process.env.DATABASE_URL?.trim() ?? "";
const files = (await readdir(MIGRATIONS_DIR).catch(() => []))
  .filter((f) => f.endsWith(".sql"))
  .sort();

if (url === "" || files.length === 0) {
  console.log("migrate: nothing to do");
  process.exit(0);
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL_UNPOOLED?.trim() || url,
});
await client.connect();
try {
  await client.query("set lock_timeout = '60s'");
  await client.query("select pg_advisory_lock($1)", [ADVISORY_LOCK_KEY]);
  await client.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set(
    (await client.query("select name from schema_migrations")).rows.map((r) => r.name),
  );
  for (const file of files.filter((f) => !done.has(f))) {
    await client.query("begin");
    try {
      await client.query(await readFile(`${MIGRATIONS_DIR}/${file}`, "utf8"));
      await client.query("insert into schema_migrations (name) values ($1)", [file]);
      await client.query("commit");
      console.log(`migrate: applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
  if (files.every((file) => done.has(file))) {
    console.log("migrate: already up to date");
  }
} finally {
  try {
    await client.query("select pg_advisory_unlock($1)", [ADVISORY_LOCK_KEY]);
  } catch {
    // Connection close also releases the session lock.
  }
  await client.end();
}
