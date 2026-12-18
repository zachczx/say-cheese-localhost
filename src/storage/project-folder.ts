/**
 * The folder each profile's images are copied to. Chrome only lets a page write
 * to a folder the user picked, through a handle, and handles can be kept in
 * IndexedDB but not in extension storage.
 */
const DATABASE = 'say-cheese-localhost';
const STORE = 'project-folders';

/** Chrome's permission methods and picker, which TypeScript's DOM types leave out. */
interface PermissionMethods {
  queryPermission?: (options: { mode: 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (options: { mode: 'readwrite' }) => Promise<PermissionState>;
}
interface FolderPicker {
  showDirectoryPicker?: (options: {
    id: string;
    mode: 'readwrite';
  }) => Promise<FileSystemDirectoryHandle>;
}

async function withStore<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = operation(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export function loadProjectFolder(
  profileId: string,
): Promise<FileSystemDirectoryHandle | undefined> {
  return withStore<FileSystemDirectoryHandle | undefined>('readonly', (store) =>
    store.get(profileId),
  );
}

export async function saveProjectFolder(
  profileId: string,
  folder: FileSystemDirectoryHandle,
): Promise<void> {
  await withStore('readwrite', (store) => store.put(folder, profileId));
}

export async function forgetProjectFolder(profileId: string): Promise<void> {
  await withStore('readwrite', (store) => store.delete(profileId));
}

/** Opens Chrome's folder picker. Call it straight from a click. Resolves undefined if cancelled. */
export async function pickProjectFolder(): Promise<FileSystemDirectoryHandle | undefined> {
  const picker = globalThis as unknown as FolderPicker;
  if (!picker.showDirectoryPicker) throw new Error('This browser cannot open a folder picker.');
  try {
    return await picker.showDirectoryPicker({ id: 'project-folder', mode: 'readwrite' });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return undefined;
    throw error;
  }
}

/** Whether Chrome still allows writing to a remembered folder, without asking. */
export async function canWriteTo(folder: FileSystemDirectoryHandle): Promise<boolean> {
  const permission = await (folder as unknown as PermissionMethods).queryPermission?.({
    mode: 'readwrite',
  });
  return permission === 'granted';
}

/** Asks for access to a remembered folder again. Call it straight from a click. */
export async function requestWriteTo(folder: FileSystemDirectoryHandle): Promise<boolean> {
  const permission = await (folder as unknown as PermissionMethods).requestPermission?.({
    mode: 'readwrite',
  });
  return permission === 'granted';
}
