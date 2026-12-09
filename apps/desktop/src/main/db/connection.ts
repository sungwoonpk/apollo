import Database from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';

export type Db = Database.Database;

/**
 * A native library cannot be opened from inside app.asar, since the OS sees the
 * archive as one file. electron-builder unpacks it beside the archive, so a path
 * that require.resolve gave inside app.asar is pointed at app.asar.unpacked.
 */
export function unpackedPath(path: string): string {
  return path.replace(/([\\/])app\.asar([\\/])/, '$1app.asar.unpacked$2');
}

/** Opens the SQLite database (':memory:' for tests) with the C6 pragmas and the
 *  sqlite-vec extension loaded into the same connection (G2). */
export function openDb(path: string): Db {
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 3000');
  try {
    db.loadExtension(unpackedPath(sqliteVec.getLoadablePath()));
  } catch (e) {
    // Logged here; the memory migration needs the extension, so boot stops at it without one.
    console.error(`sqlite-vec load failed: ${e instanceof Error ? e.message : String(e)}`);
  }
  return db;
}

/** True if the vector extension loaded (vec0 virtual tables usable). */
export function vecAvailable(db: Db): boolean {
  try {
    db.prepare('SELECT vec_version()').get();
    return true;
  } catch {
    return false;
  }
}
