import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA, SCHEMA_VERSION } from './schema.js';
import { seedReference } from './reference.js';
import { isLegacy, backupLegacy, renameLegacy, copyLegacy } from './legacy.js';

export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function migrate(db, { dataDir, isProduction }) {
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > SCHEMA_VERSION) throw new Error(`Database version ${version} is newer than this application.`);
  if (version === SCHEMA_VERSION) return;
  const legacy = isLegacy(db);
  // VACUUM cannot run inside a transaction, so the snapshot is taken first.
  if (legacy) backupLegacy(db, dataDir);
  transaction(db, () => {
    if (legacy) renameLegacy(db);
    db.exec(SCHEMA);
    seedReference(db);
    if (legacy) copyLegacy(db, { isProduction });
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

export function openDatabase({ dataDir, isProduction }) {
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'haorboard.sqlite'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  migrate(db, { dataDir, isProduction });
  seedReference(db);
  return db;
}
