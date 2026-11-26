import type { AppSettings, AssetRecord, Project } from './types';

// Minimal promise wrapper around IndexedDB. Projects, media blobs and settings all stay in the browser.

const DB_NAME = 'lyricflow';
const DB_VERSION = 1;
const PROJECTS = 'projects';
const ASSETS = 'assets';
const KV = 'kv';

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
	dbPromise ??= new Promise((resolve, reject) => {
		if (typeof indexedDB === 'undefined') {
			reject(new Error('IndexedDB is not available in this browser.'));
			return;
		}
		const req = indexedDB.open(DB_NAME, DB_VERSION);
		req.onupgradeneeded = () => {
			const db = req.result;
			if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS, { keyPath: 'id' });
			if (!db.objectStoreNames.contains(ASSETS)) {
				db.createObjectStore(ASSETS, { keyPath: 'id' }).createIndex('projectId', 'projectId');
			}
			if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error ?? new Error('Could not open the local database.'));
		req.onblocked = () => reject(new Error('The local database is blocked by another tab.'));
	});
	dbPromise.catch(() => (dbPromise = null));
	return dbPromise;
}

/** Runs `fn` inside one transaction and resolves with its request result once the transaction commits. */
function tx<T>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
	return open().then(
		(db) =>
			new Promise<T>((resolve, reject) => {
				const t = db.transaction(stores, mode);
				const req = fn(t);
				t.oncomplete = () => resolve((req ? req.result : undefined) as T);
				t.onerror = () => reject(t.error ?? new Error('Storage error.'));
				t.onabort = () => reject(t.error ?? new Error('Storage transaction aborted (is the disk quota exceeded?).'));
			})
	);
}

export const db = {
	async listProjects(): Promise<Project[]> {
		const all = await tx<Project[]>([PROJECTS], 'readonly', (t) => t.objectStore(PROJECTS).getAll());
		return all.sort((a, b) => b.updatedAt - a.updatedAt);
	},
	getProject: (id: string) => tx<Project | undefined>([PROJECTS], 'readonly', (t) => t.objectStore(PROJECTS).get(id)),
	putProject: (project: Project) => tx([PROJECTS], 'readwrite', (t) => t.objectStore(PROJECTS).put(project)),

	/** Deletes a project together with every media blob that belongs to it. */
	deleteProject: (id: string) =>
		tx<void>([PROJECTS, ASSETS], 'readwrite', (t) => {
			t.objectStore(PROJECTS).delete(id);
			const cursor = t.objectStore(ASSETS).index('projectId').openKeyCursor(IDBKeyRange.only(id));
			cursor.onsuccess = () => {
				const c = cursor.result;
				if (!c) return;
				t.objectStore(ASSETS).delete(c.primaryKey);
				c.continue();
			};
		}),

	/** Every media blob of one project. */
	assetsOf: (projectId: string) => tx<AssetRecord[]>([ASSETS], 'readonly', (t) => t.objectStore(ASSETS).index('projectId').getAll(IDBKeyRange.only(projectId))),
	getAsset: (id: string) => tx<AssetRecord | undefined>([ASSETS], 'readonly', (t) => t.objectStore(ASSETS).get(id)),
	putAsset: (asset: AssetRecord) => tx([ASSETS], 'readwrite', (t) => t.objectStore(ASSETS).put(asset)),
	deleteAsset: (id: string) => tx([ASSETS], 'readwrite', (t) => t.objectStore(ASSETS).delete(id)),

	getSettings: () => tx<AppSettings | undefined>([KV], 'readonly', (t) => t.objectStore(KV).get('settings')),
	putSettings: (settings: AppSettings) => tx([KV], 'readwrite', (t) => t.objectStore(KV).put(settings, 'settings'))
};

/** Browser storage estimate, when the browser exposes one. */
export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
	try {
		const e = await navigator.storage?.estimate?.();
		return e && e.quota ? { usage: e.usage ?? 0, quota: e.quota } : null;
	} catch {
		return null;
	}
}
