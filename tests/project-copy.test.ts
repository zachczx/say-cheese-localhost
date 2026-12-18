import { describe, expect, it, vi } from 'vitest';

import { copyToProject, readProjectFile } from '../src/storage/project-copy';

/** An in-memory folder. `failWrite` makes every write fail, as a full disk would. */
function folderWith(files: Record<string, File>, options: { failWrite?: boolean } = {}) {
  const missing = () => new DOMException('Not found', 'NotFoundError');
  return {
    files,
    keys: () => Object.keys(files)[Symbol.iterator](),
    removeEntry: vi.fn(async (name: string) => void delete files[name]),
    async getFileHandle(name: string, { create = false } = {}) {
      if (!files[name]) {
        if (!create) throw missing();
        files[name] = new File([], name);
      }
      return {
        getFile: async () => files[name],
        async createWritable() {
          let next: Blob | undefined;
          return {
            async write(blob: Blob) {
              if (options.failWrite) throw new Error('No space left.');
              next = blob;
            },
            close: async () => void (files[name] = new File([next!], name, { lastModified: 99 })),
            abort: async () => undefined,
          };
        },
      };
    },
  };
}
const asFolder = (folder: object) => folder as unknown as FileSystemDirectoryHandle;
const image = { filename: 'home.webp', blob: new Blob(['new']) };

describe('copying to a project', () => {
  it('adds a new file and replaces one the user was shown', async () => {
    const folder = folderWith({});
    await copyToProject(asFolder(folder), image, undefined);
    expect(await folder.files['home.webp']!.text()).toBe('new');
    const shown = await readProjectFile(asFolder(folder), 'home.webp');
    await copyToProject(asFolder(folder), { ...image, blob: new Blob(['newer']) }, shown);
    expect(await folder.files['home.webp']!.text()).toBe('newer');
  });

  it('keeps a file that was added or edited after the list loaded', async () => {
    const edited = new File(['edited'], 'home.webp', { lastModified: 2 });
    const folder = folderWith({ 'home.webp': edited });
    const shown = new File(['before'], 'home.webp', { lastModified: 1 });
    await expect(copyToProject(asFolder(folder), image, undefined)).rejects.toThrow('changed');
    await expect(copyToProject(asFolder(folder), image, shown)).rejects.toThrow('changed');
    expect(folder.files['home.webp']).toBe(edited);
  });

  it('removes the empty file when a new image fails, but keeps an existing one', async () => {
    const empty = folderWith({}, { failWrite: true });
    await expect(copyToProject(asFolder(empty), image, undefined)).rejects.toThrow('No space');
    expect(empty.files).toEqual({});
    const old = new File(['old'], 'home.webp');
    const existing = folderWith({ 'home.webp': old }, { failWrite: true });
    await expect(copyToProject(asFolder(existing), image, old)).rejects.toThrow('No space');
    expect(existing.files['home.webp']).toBe(old);
  });

  it('reports a missing folder instead of calling every image new', async () => {
    const gone = {
      getFileHandle: async () => {
        throw new DOMException('Not found', 'NotFoundError');
      },
      keys: () => ({
        next: async () => {
          throw new DOMException('Not found', 'NotFoundError');
        },
      }),
    };
    await expect(readProjectFile(asFolder(gone), 'home.webp')).rejects.toThrow('Not found');
  });
});
