import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/db.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const migrationsDirectory = path.resolve(scriptDirectory, '../../db/migrations');

async function runMigrations() {
    const client = await pool.connect();
    try {
        await client.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version TEXT PRIMARY KEY,
                applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        `);

        const migrationFiles = (await readdir(migrationsDirectory))
            .filter((name) => /^\d+_[\w-]+\.sql$/.test(name))
            .sort();

        for (const fileName of migrationFiles) {
            const alreadyApplied = await client.query(
                'SELECT 1 FROM schema_migrations WHERE version = $1',
                [fileName]
            );
            if (alreadyApplied.rowCount) continue;

            const sql = await readFile(path.join(migrationsDirectory, fileName), 'utf8');
            await client.query('BEGIN');
            try {
                await client.query(sql);
                await client.query(
                    'INSERT INTO schema_migrations (version) VALUES ($1)',
                    [fileName]
                );
                await client.query('COMMIT');
                console.log(`Applied migration ${fileName}`);
            } catch (error) {
                await client.query('ROLLBACK');
                throw error;
            }
        }
    } finally {
        client.release();
        await pool.end();
    }
}

runMigrations().catch((error) => {
    console.error('Migration failed:', error.message);
    process.exitCode = 1;
});
