import { getMigrations } from "better-auth/db/migration";
import fs from "fs";
import path from "path";

function parseEnvFile(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of content.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) continue;

    const key = line.slice(0, separatorIndex).trim();
    let value = line.slice(separatorIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

// Node's own --env-file never overrides a var already present in process.env,
// so the target env file is loaded explicitly here.
function loadEnvFile(envFileName: string) {
  const envPath = path.join(process.cwd(), envFileName);
  if (!fs.existsSync(envPath)) {
    console.error(`❌ ${envFileName} file not found!`);
    process.exit(1);
  }
  Object.assign(process.env, parseEnvFile(fs.readFileSync(envPath, "utf8")));
}

async function migrate() {
  // --from-env: the environment is already set (Vercel deploys); load no file.
  if (!process.argv.includes("--from-env")) {
    const isProd = process.argv.includes("--prod");
    loadEnvFile(isProd ? ".env.production" : ".env");
  }

  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set");
    process.exit(1);
  }

  // Both read the environment when they load, so they can't be imported above.
  const { pool } = await import("../src/lib/db");
  const { auth } = await import("../src/lib/auth");

  try {
    console.log("Running better-auth migrations...");
    const { runMigrations, toBeCreated, toBeAdded, toBeAddedIndexes } =
      await getMigrations(auth.options);
    for (const { table, fields } of [...toBeCreated, ...toBeAdded]) {
      console.log(`Adding to ${table}: ${Object.keys(fields).join(", ")}`);
    }
    for (const { table, name } of toBeAddedIndexes) {
      console.log(`Adding index ${name} to ${table}`);
    }
    await runMigrations();

    const client = await pool.connect();
    console.log("Connected to database");

    // Migration 002 also creates this table, but 001 is recorded in it first.
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    const executed = await client.query("SELECT version FROM schema_migrations");
    const executedMigrations = new Set(executed.rows.map((row) => row.version));

    const migrationsDir = path.join(__dirname, "../migrations");
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      if (executedMigrations.has(file)) {
        console.log(`Skipping ${file} (already executed).`);
        continue;
      }

      console.log(`Running migration ${file}...`);
      const migrationFile = path.join(migrationsDir, file);
      const sql = fs.readFileSync(migrationFile, "utf8");

      try {
        await client.query("BEGIN");
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (version) VALUES ($1)",
          [file]
        );
        await client.query("COMMIT");
        console.log(`Migration ${file} completed successfully`);
      } catch (err) {
        await client.query("ROLLBACK");
        console.error(`Migration ${file} failed:`, err);
        throw err;
      }
    }

    client.release();
  } catch (err) {
    console.error("Migration failed:", err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

migrate();
