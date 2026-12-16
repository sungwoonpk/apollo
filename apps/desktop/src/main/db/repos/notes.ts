import { docToPlainText, newId, nowMs, parseDoc, truncateGraphemes, type NoteDoc, type NoteListItem, type TrashedNote } from '@apollo/shared';
import { type Db } from '../connection';

export interface NoteRow {
  id: string; content: string; tags: string[]; pinned: boolean;
  /** L4: portable TipTap document JSON; null on rows not yet converted. */
  doc: string | null;
  createdAt: number; updatedAt: number; deletedAt: number | null;
}

/**
 * Notes that stand in for something else carry a tag, and the Notes list leaves them out:
 *   todo-folder   a folder of the To Do page
 *   todo-list     a To Do "file" inside such a folder
 *   notes-folder  a folder of the Notes page
 * A note or To Do file that lives in a folder also carries `in:<folder id>`.
 */
export const TODO_FOLDER_TAG = 'todo-folder';
export const TODO_LIST_TAG = 'todo-list';
export const NOTES_FOLDER_TAG = 'notes-folder';
const IN_PREFIX = 'in:';
export const inFolderTag = (folderId: string): string => `${IN_PREFIX}${folderId}`;
/** The folder a note lives in, from its tags. */
export function folderOf(tags: string[]): string | null {
  const t = tags.find((x) => x.startsWith(IN_PREFIX));
  return t ? t.slice(IN_PREFIX.length) : null;
}
const HIDDEN_TAGS = [TODO_FOLDER_TAG, TODO_LIST_TAG, NOTES_FOLDER_TAG];
const HIDDEN_SQL = HIDDEN_TAGS.map(() => 'tags NOT LIKE ?').join(' AND ');
const HIDDEN_SQL_N = HIDDEN_TAGS.map(() => 'n.tags NOT LIKE ?').join(' AND ');
const HIDDEN_ARGS = HIDDEN_TAGS.map((t) => `%"${t}"%`);

export interface NoteHit { id: string; snippet: string; content: string }

interface Raw {
  id: string; content: string; tags: string | null; pinned: number; doc: string | null;
  created_at: number; updated_at: number; deleted_at: number | null;
}

function toRow(r: Raw): NoteRow {
  return {
    id: r.id, content: r.content, tags: r.tags ? (JSON.parse(r.tags) as string[]) : [],
    pinned: r.pinned === 1, doc: r.doc ?? null,
    createdAt: r.created_at, updatedAt: r.updated_at, deletedAt: r.deleted_at,
  };
}

/** Escape a user query into quoted FTS5 terms so raw input can't break MATCH syntax. */
function ftsQuery(q: string): string {
  return q
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => `"${t.replace(/"/g, '')}"`)
    .join(' ');
}

/** E2: title = first non-empty line trimmed to 80 chars (fallback "Untitled"); snippet = next 120 chars. */
export function deriveTitleSnippet(content: string): { title: string; snippet: string } {
  const lines = content.split('\n');
  const firstIdx = lines.findIndex((l) => l.trim().length > 0);
  if (firstIdx === -1) return { title: 'Untitled', snippet: '' };
  const title = truncateGraphemes((lines[firstIdx] as string).trim(), 80);
  const rest = lines.slice(firstIdx + 1).join('\n').trim();
  return { title, snippet: truncateGraphemes(rest, 120) }; // J4: never split a surrogate pair

}

function toListItem(r: Raw): NoteListItem {
  const { title, snippet } = deriveTitleSnippet(r.content);
  const folderId = r.tags ? folderOf(JSON.parse(r.tags) as string[]) : null;
  return { id: r.id, title, snippet, updatedAt: r.updated_at, pinned: r.pinned === 1, folderId };
}

// FTS sync is owned by the 0002 triggers (notes_ai/notes_au/notes_ad); this repo
// never writes notes_fts directly. Soft-deleted rows keep their FTS entry and
// are filtered out by the deleted_at IS NULL join in search queries.
export function createNotesRepo(db: Db) {
  const byId = db.prepare('SELECT * FROM notes WHERE id = ?');

  function get(id: string): NoteRow | null {
    const r = byId.get(id) as Raw | undefined;
    return r ? toRow(r) : null;
  }

  return {
    save(input: { content: string; tags?: string[] }): NoteRow {
      const id = newId();
      const ts = nowMs();
      db.prepare('INSERT INTO notes(id,content,tags,created_at,updated_at) VALUES (?,?,?,?,?)').run(
        id, input.content, input.tags && input.tags.length ? JSON.stringify(input.tags) : null, ts, ts,
      );
      const row = get(id);
      if (!row) throw new Error('insert failed');
      return row;
    },
    get,

    /**
     * L4: the note's document. Stored JSON when present, otherwise the plain
     * mirror wrapped on read, which also turns the 0008 "- [ ]" To-dos lines
     * into real checklist items.
     */
    getDoc(id: string): NoteDoc | null {
      const row = get(id);
      return row && !row.deletedAt ? parseDoc(row.doc, row.content) : null;
    },

    /**
     * L4 save path: persist the doc and regenerate the plain-text mirror from
     * it, so FTS, chunking/embedding, and title/snippet stay in step. This is
     * the only place the two can diverge, so it is the only place that writes
     * both.
     */
    saveDoc(id: string, doc: NoteDoc): NoteRow | null {
      const cur = get(id);
      if (!cur || cur.deletedAt) return null;
      db.prepare('UPDATE notes SET doc=?, content=?, updated_at=? WHERE id=?')
        .run(JSON.stringify(doc), docToPlainText(doc), nowMs(), id);
      return get(id);
    },

    /** All non-deleted notes with full content (H2 export). */
    allFull(): NoteRow[] {
      return (db.prepare('SELECT * FROM notes WHERE deleted_at IS NULL ORDER BY updated_at DESC').all() as Raw[]).map(toRow);
    },
    /** H2 import: insert preserving id; returns false if the id already exists. */
    importRow(row: { id: string; content: string; tags?: string[]; createdAt?: number; updatedAt?: number; pinned?: boolean }): boolean {
      if (db.prepare('SELECT 1 FROM notes WHERE id=?').get(row.id)) return false;
      const ts = nowMs();
      db.prepare('INSERT INTO notes(id,content,tags,pinned,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(
        row.id, row.content, row.tags && row.tags.length ? JSON.stringify(row.tags) : null,
        row.pinned ? 1 : 0, row.createdAt ?? ts, row.updatedAt ?? ts,
      );
      return true;
    },
    update(id: string, content: string): NoteRow | null {
      const cur = get(id);
      if (!cur || cur.deletedAt) return null;
      db.prepare('UPDATE notes SET content=?, updated_at=? WHERE id=?').run(content, nowMs(), id);
      return get(id);
    },
    /** Replaces a note's tags without counting as an edit. */
    setTags(id: string, tags: string[]): boolean {
      return db.prepare('UPDATE notes SET tags=? WHERE id=? AND deleted_at IS NULL').run(tags.length ? JSON.stringify(tags) : null, id).changes > 0;
    },
    setPinned(id: string, pinned: boolean): boolean {
      return db.prepare('UPDATE notes SET pinned=?, updated_at=? WHERE id=? AND deleted_at IS NULL').run(pinned ? 1 : 0, nowMs(), id).changes > 0;
    },
    /** Workspace list (E1 notes.list): pinned first then updated desc; FTS when query given. */
    list(opts: { query?: string; limit?: number } = {}): NoteListItem[] {
      const limit = opts.limit ?? 50;
      if (opts.query && opts.query.trim()) {
        const query = ftsQuery(opts.query);
        if (!query) return [];
        return (
          db
            .prepare(
              `SELECT n.* FROM notes_fts JOIN notes n ON n.rowid = notes_fts.rowid
               WHERE notes_fts MATCH ? AND n.deleted_at IS NULL AND (n.tags IS NULL OR (${HIDDEN_SQL_N}))
               ORDER BY n.pinned DESC, rank LIMIT ?`,
            )
            .all(query, ...HIDDEN_ARGS, limit) as Raw[]
        ).map(toListItem);
      }
      return (
        db
          .prepare(`SELECT * FROM notes WHERE deleted_at IS NULL AND (tags IS NULL OR (${HIDDEN_SQL})) ORDER BY pinned DESC, updated_at DESC LIMIT ?`)
          .all(...HIDDEN_ARGS, limit) as Raw[]
      ).map(toListItem);
    },
    search(q: string, limit = 10): NoteHit[] {
      const query = ftsQuery(q);
      if (!query) return [];
      return db
        .prepare(
          `SELECT n.id AS id, n.content AS content, snippet(notes_fts, 0, '[', ']', '…', 10) AS snippet
           FROM notes_fts JOIN notes n ON n.rowid = notes_fts.rowid
           WHERE notes_fts MATCH ? AND n.deleted_at IS NULL
           ORDER BY rank LIMIT ?`,
        )
        .all(query, limit) as NoteHit[];
    },
    softDelete(id: string): boolean {
      const cur = get(id);
      if (!cur || cur.deletedAt) return false;
      return db.prepare('UPDATE notes SET deleted_at=?, updated_at=? WHERE id=?').run(nowMs(), nowMs(), id).changes > 0;
    },
    restore(id: string): boolean {
      return db.prepare('UPDATE notes SET deleted_at=NULL, updated_at=? WHERE id=? AND deleted_at IS NOT NULL').run(nowMs(), id).changes > 0;
    },
    /** The trash: deleted notes, most recently deleted first. */
    listTrash(): TrashedNote[] {
      return (db.prepare('SELECT * FROM notes WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC').all() as Raw[]).map((r) => {
        const { title, snippet } = deriveTitleSnippet(r.content);
        const tags = toRow(r).tags;
        return { id: r.id, title, snippet, deletedAt: r.deleted_at as number, todo: tags.includes(TODO_LIST_TAG) || tags.includes(TODO_FOLDER_TAG) };
      });
    },
    /** Remove a trashed note for good. A note that is not in the trash is left alone. */
    purge(id: string): boolean {
      return db.prepare('DELETE FROM notes WHERE id=? AND deleted_at IS NOT NULL').run(id).changes > 0;
    },
    /** Remove every trashed note deleted before `cutoffMs`; returns how many went. */
    purgeTrashedBefore(cutoffMs: number): number {
      return db.prepare('DELETE FROM notes WHERE deleted_at IS NOT NULL AND deleted_at < ?').run(cutoffMs).changes;
    },
  };
}

export type NotesRepo = ReturnType<typeof createNotesRepo>;
