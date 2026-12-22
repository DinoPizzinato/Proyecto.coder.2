import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

export type TaskStatus = 'pending' | 'in_progress' | 'waiting' | 'completed' | 'cancelled';
export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export interface OrviaTask {
  id: number;
  title: string;
  description: string;
  due_date: string | null;
  due_time: string | null;
  priority: Priority;
  category: string;
  status: TaskStatus;
  completed_at: string | null;
  procedure_id: number | null;
  alarm_id: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Procedure {
  id: number;
  title: string;
  description: string;
  status: 'active' | 'completed' | 'archived';
  parent_id: number | null;
  completed_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Note {
  id: number;
  title: string;
  body: string;
  task_id: number | null;
  procedure_id: number | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceEntry {
  id: number;
  concept: string;
  amount: number;
  currency: string;
  kind: 'expense' | 'income';
  due_date: string | null;
  category: string;
  paid: number;
  deleted_at: string | null;
  created_at: string;
}

export interface DocumentRecord {
  id: number;
  name: string;
  uri: string;
  mime_type: string;
  size: number;
  procedure_id: number | null;
  deleted_at: string | null;
  created_at: string;
}

const isWeb = Platform.OS === 'web';
const db = isWeb ? null : SQLite.openDatabaseSync('orvia.db');

const webKeys = {
  tasks: 'orvia-web-tasks',
  procedures: 'orvia-web-procedures',
  notes: 'orvia-web-notes',
  finance_entries: 'orvia-web-finance',
  document_records: 'orvia-web-documents',
  settings: 'orvia-web-settings',
  history: 'orvia-web-history',
};

function webRead<T>(key: string): T[] {
  if (typeof localStorage === 'undefined') return [];
  const value = localStorage.getItem(key);
  if (!value) return [];
  try {
    return JSON.parse(value) as T[];
  } catch {
    return [];
  }
}

function webWrite<T>(key: string, value: T[]) {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(key, JSON.stringify(value));
  }
}

export function initializeDatabase() {
  if (isWeb) {
    Object.values(webKeys).forEach((key) => {
      if (typeof localStorage !== 'undefined' && !localStorage.getItem(key)) {
        localStorage.setItem(key, '[]');
      }
    });
    return;
  }
  if (!db) return;
  db.execSync(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      due_date TEXT,
      due_time TEXT,
      priority TEXT NOT NULL DEFAULT 'medium',
      category TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      completed_at TEXT,
      procedure_id INTEGER,
      alarm_id TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS procedures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      parent_id INTEGER,
      completed_at TEXT,
      deleted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(parent_id) REFERENCES procedures(id)
    );

    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      task_id INTEGER,
      procedure_id INTEGER,
      deleted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS finance_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      concept TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'ARS',
      kind TEXT NOT NULL DEFAULT 'expense',
      due_date TEXT,
      category TEXT NOT NULL DEFAULT '',
      paid INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS document_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      uri TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT '',
      size INTEGER NOT NULL DEFAULT 0,
      procedure_id INTEGER,
      deleted_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      details TEXT,
      created_at TEXT NOT NULL
    );
  `);
}

const now = () => new Date().toISOString();

function history(entityType: string, entityId: number, action: string, details = '') {
  if (isWeb) {
    const entries = webRead<Record<string, unknown>>(webKeys.history);
    entries.unshift({ id: entries.length + 1, entity_type: entityType, entity_id: entityId, action, details, created_at: now() });
    webWrite(webKeys.history, entries);
    return;
  }
  if (!db) return;
  db.runSync('INSERT INTO history(entity_type,entity_id,action,details,created_at) VALUES(?,?,?,?,?)',
    [entityType, entityId, action, details, now()]);
}

export function getTasks(includeDeleted = false) {
  if (isWeb) {
    const tasks = webRead<OrviaTask>(webKeys.tasks);
    return includeDeleted ? tasks : tasks.filter((task) => !task.deleted_at);
  }
  if (!db) return [];
  const sql = includeDeleted
    ? 'SELECT * FROM tasks ORDER BY due_date IS NULL, due_date, due_time'
    : "SELECT * FROM tasks WHERE deleted_at IS NULL ORDER BY due_date IS NULL, due_date, due_time";
  return db.getAllSync<OrviaTask>(sql);
}

export function getTask(id: number) {
  if (isWeb) return getTasks(true).find((task) => task.id === id) ?? null;
  if (!db) return null;
  return db.getFirstSync<OrviaTask>('SELECT * FROM tasks WHERE id = ?', [id]);
}

export function saveTask(input: Partial<OrviaTask> & { title: string }) {
  const timestamp = now();
  if (isWeb) {
    const tasks = webRead<OrviaTask>(webKeys.tasks);
    if (input.id) {
      const index = tasks.findIndex((task) => task.id === input.id);
      if (index >= 0) tasks[index] = { ...tasks[index], ...input, updated_at: timestamp };
      webWrite(webKeys.tasks, tasks);
      history('task', input.id, 'edit', input.title);
      return input.id;
    }
    const id = tasks.reduce((max, task) => Math.max(max, task.id), 0) + 1;
    tasks.unshift({
      id, title: input.title, description: input.description ?? '', due_date: input.due_date ?? null,
      due_time: input.due_time ?? null, priority: input.priority ?? 'medium', category: input.category ?? '',
      status: input.status ?? 'pending', completed_at: null, procedure_id: input.procedure_id ?? null,
      alarm_id: null, deleted_at: null, created_at: timestamp, updated_at: timestamp,
    });
    webWrite(webKeys.tasks, tasks);
    history('task', id, 'create', input.title);
    return id;
  }
  if (!db) return 0;
  if (input.id) {
    db.runSync(`UPDATE tasks SET title=?,description=?,due_date=?,due_time=?,priority=?,category=?,
      status=?,procedure_id=?,updated_at=? WHERE id=?`,
      [input.title, input.description ?? '', input.due_date ?? null, input.due_time ?? null,
       input.priority ?? 'medium', input.category ?? '', input.status ?? 'pending',
       input.procedure_id ?? null, timestamp, input.id]);
    history('task', input.id, 'edit', input.title);
    return input.id;
  }
  const result = db.runSync(`INSERT INTO tasks(title,description,due_date,due_time,priority,category,status,
    procedure_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)`,
    [input.title, input.description ?? '', input.due_date ?? null, input.due_time ?? null,
     input.priority ?? 'medium', input.category ?? '', input.status ?? 'pending',
     input.procedure_id ?? null, timestamp, timestamp]);
  history('task', result.lastInsertRowId, 'create', input.title);
  return result.lastInsertRowId;
}

export function completeTask(id: number) {
  const timestamp = now();
  if (isWeb) {
    const tasks = webRead<OrviaTask>(webKeys.tasks);
    const task = tasks.find((item) => item.id === id);
    if (task) { task.status = 'completed'; task.completed_at = timestamp; task.updated_at = timestamp; webWrite(webKeys.tasks, tasks); }
    history('task', id, 'complete');
    return;
  }
  if (!db) return;
  db.runSync("UPDATE tasks SET status='completed',completed_at=?,updated_at=? WHERE id=?", [timestamp, timestamp, id]);
  history('task', id, 'complete');
}

export function reopenTask(id: number) {
  const timestamp = now();
  if (isWeb) {
    const tasks = webRead<OrviaTask>(webKeys.tasks);
    const task = tasks.find((item) => item.id === id);
    if (task) { task.status = 'pending'; task.completed_at = null; task.updated_at = timestamp; webWrite(webKeys.tasks, tasks); }
    history('task', id, 'reopen');
    return;
  }
  if (!db) return;
  db.runSync("UPDATE tasks SET status='pending',completed_at=NULL,updated_at=? WHERE id=?", [timestamp, id]);
  history('task', id, 'reopen');
}

export function deleteTask(id: number) {
  if (isWeb) {
    const tasks = webRead<OrviaTask>(webKeys.tasks);
    const task = tasks.find((item) => item.id === id);
    if (task) { task.deleted_at = now(); task.updated_at = now(); webWrite(webKeys.tasks, tasks); }
    history('task', id, 'delete');
    return;
  }
  if (!db) return;
  db.runSync('UPDATE tasks SET deleted_at=?,updated_at=? WHERE id=?', [now(), now(), id]);
  history('task', id, 'delete');
}

export function restoreTask(id: number) {
  if (isWeb) {
    const tasks = webRead<OrviaTask>(webKeys.tasks);
    const task = tasks.find((item) => item.id === id);
    if (task) { task.deleted_at = null; task.updated_at = now(); webWrite(webKeys.tasks, tasks); }
    history('task', id, 'restore');
    return;
  }
  if (!db) return;
  db.runSync('UPDATE tasks SET deleted_at=NULL,updated_at=? WHERE id=?', [now(), id]);
  history('task', id, 'restore');
}

export function getProcedures() {
  if (isWeb) return webRead<Procedure>(webKeys.procedures).filter((item) => !item.deleted_at);
  if (!db) return [];
  return db.getAllSync<Procedure>("SELECT * FROM procedures WHERE deleted_at IS NULL ORDER BY created_at DESC");
}

export function saveProcedure(input: Partial<Procedure> & { title: string }) {
  const timestamp = now();
  if (isWeb) {
    const items = webRead<Procedure>(webKeys.procedures);
    if (input.id) {
      const index = items.findIndex((item) => item.id === input.id);
      if (index >= 0) items[index] = { ...items[index], ...input, updated_at: timestamp };
      webWrite(webKeys.procedures, items);
      history('procedure', input.id, 'edit', input.title);
      return input.id;
    }
    const id = items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    items.unshift({ id, title: input.title, description: input.description ?? '', status: 'active', parent_id: input.parent_id ?? null,
      completed_at: null, deleted_at: null, created_at: timestamp, updated_at: timestamp });
    webWrite(webKeys.procedures, items);
    history('procedure', id, 'create', input.title);
    return id;
  }
  if (!db) return 0;
  if (input.id) {
    db.runSync('UPDATE procedures SET title=?,description=?,status=?,parent_id=?,updated_at=? WHERE id=?',
      [input.title, input.description ?? '', input.status ?? 'active', input.parent_id ?? null, timestamp, input.id]);
    history('procedure', input.id, 'edit', input.title);
    return input.id;
  }
  const result = db.runSync('INSERT INTO procedures(title,description,status,parent_id,created_at,updated_at) VALUES(?,?,?,?,?,?)',
    [input.title, input.description ?? '', 'active', input.parent_id ?? null, timestamp, timestamp]);
  history('procedure', result.lastInsertRowId, 'create', input.title);
  return result.lastInsertRowId;
}

export function deleteProcedure(id: number) {
  if (isWeb) {
    const items = webRead<Procedure>(webKeys.procedures);
    const item = items.find((entry) => entry.id === id);
    if (item) { item.deleted_at = now(); item.updated_at = now(); webWrite(webKeys.procedures, items); }
    history('procedure', id, 'delete');
    return;
  }
  if (!db) return;
  db.runSync('UPDATE procedures SET deleted_at=?,updated_at=? WHERE id=?', [now(), now(), id]);
  history('procedure', id, 'delete');
}

export function getNotes() {
  if (isWeb) return webRead<Note>(webKeys.notes).filter((item) => !item.deleted_at);
  if (!db) return [];
  return db.getAllSync<Note>('SELECT * FROM notes WHERE deleted_at IS NULL ORDER BY updated_at DESC');
}

export function saveNote(input: Partial<Note> & { title: string; body: string }) {
  const timestamp = now();
  if (isWeb) {
    const items = webRead<Note>(webKeys.notes);
    if (input.id) {
      const index = items.findIndex((item) => item.id === input.id);
      if (index >= 0) items[index] = { ...items[index], ...input, updated_at: timestamp };
      webWrite(webKeys.notes, items);
      return input.id;
    }
    const id = items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    items.unshift({ id, title: input.title, body: input.body, task_id: input.task_id ?? null,
      procedure_id: input.procedure_id ?? null, deleted_at: null, created_at: timestamp, updated_at: timestamp });
    webWrite(webKeys.notes, items);
    history('note', id, 'create', input.title);
    return id;
  }
  if (!db) return 0;
  if (input.id) {
    db.runSync('UPDATE notes SET title=?,body=?,task_id=?,procedure_id=?,updated_at=? WHERE id=?',
      [input.title, input.body, input.task_id ?? null, input.procedure_id ?? null, timestamp, input.id]);
    return input.id;
  }
  const result = db.runSync('INSERT INTO notes(title,body,task_id,procedure_id,created_at,updated_at) VALUES(?,?,?,?,?,?)',
    [input.title, input.body, input.task_id ?? null, input.procedure_id ?? null, timestamp, timestamp]);
  history('note', result.lastInsertRowId, 'create', input.title);
  return result.lastInsertRowId;
}

export function getFinanceEntries() {
  if (isWeb) return webRead<FinanceEntry>(webKeys.finance_entries).filter((item) => !item.deleted_at);
  if (!db) return [];
  return db.getAllSync<FinanceEntry>('SELECT * FROM finance_entries WHERE deleted_at IS NULL ORDER BY due_date IS NULL,due_date DESC');
}

export function saveFinanceEntry(input: Omit<FinanceEntry, 'id'|'deleted_at'|'created_at'> & { id?: number }) {
  if (isWeb) {
    const items = webRead<FinanceEntry>(webKeys.finance_entries);
    if (input.id) {
      const index = items.findIndex((item) => item.id === input.id);
      if (index >= 0) items[index] = { ...items[index], ...input };
      webWrite(webKeys.finance_entries, items);
      return input.id;
    }
    const id = items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    items.unshift({ ...input, id, deleted_at: null, created_at: now() });
    webWrite(webKeys.finance_entries, items);
    return id;
  }
  if (!db) return 0;
  if (input.id) {
    db.runSync(`UPDATE finance_entries SET concept=?,amount=?,currency=?,kind=?,due_date=?,category=?,paid=? WHERE id=?`,
      [input.concept, input.amount, input.currency, input.kind, input.due_date, input.category, input.paid, input.id]);
    return input.id;
  }
  const result = db.runSync(`INSERT INTO finance_entries(concept,amount,currency,kind,due_date,category,paid,created_at)
    VALUES(?,?,?,?,?,?,?,?)`,
    [input.concept, input.amount, input.currency, input.kind, input.due_date, input.category, input.paid, now()]);
  return result.lastInsertRowId;
}

export function getDocuments() {
  if (isWeb) return webRead<DocumentRecord>(webKeys.document_records).filter((item) => !item.deleted_at);
  if (!db) return [];
  return db.getAllSync<DocumentRecord>('SELECT * FROM document_records WHERE deleted_at IS NULL ORDER BY created_at DESC');
}

export function saveDocument(input: Omit<DocumentRecord, 'id'|'deleted_at'|'created_at'>) {
  if (isWeb) {
    const items = webRead<DocumentRecord>(webKeys.document_records);
    const id = items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    items.unshift({ ...input, id, deleted_at: null, created_at: now() });
    webWrite(webKeys.document_records, items);
    return id;
  }
  if (!db) return 0;
  const result = db.runSync(`INSERT INTO document_records(name,uri,mime_type,size,procedure_id,created_at)
    VALUES(?,?,?,?,?,?)`, [input.name, input.uri, input.mime_type, input.size, input.procedure_id, now()]);
  return result.lastInsertRowId;
}

export function getSetting(key: string, fallback = '') {
  if (isWeb) {
    const items = webRead<{ key: string; value: string }>(webKeys.settings);
    return items.find((item) => item.key === key)?.value ?? fallback;
  }
  if (!db) return fallback;
  return db.getFirstSync<{ value: string }>('SELECT value FROM settings WHERE key=?', [key])?.value ?? fallback;
}

export function setSetting(key: string, value: string) {
  if (isWeb) {
    const items = webRead<{ key: string; value: string }>(webKeys.settings);
    const index = items.findIndex((item) => item.key === key);
    if (index >= 0) items[index].value = value;
    else items.push({ key, value });
    webWrite(webKeys.settings, items);
    return;
  }
  if (!db) return;
  db.runSync('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [key, value]);
}

export function getTrash() {
  if (isWeb) {
    return {
      tasks: webRead<OrviaTask>(webKeys.tasks).filter((item) => item.deleted_at),
      procedures: webRead<Procedure>(webKeys.procedures).filter((item) => item.deleted_at),
    };
  }
  if (!db) return { tasks: [], procedures: [] };
  return {
    tasks: db.getAllSync<OrviaTask>("SELECT * FROM tasks WHERE deleted_at IS NOT NULL"),
    procedures: db.getAllSync<Procedure>("SELECT * FROM procedures WHERE deleted_at IS NOT NULL"),
  };
}

export function getDatabase() {
  return db;
}
