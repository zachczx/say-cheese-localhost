/** A saved image that can be copied into a project under the name the project uses. */
export interface ProjectImage {
  shotId: string;
  label: string;
  filename: string;
  blob: Blob;
  /** Object URL for showing the image. */
  url: string;
}

/** The file in the project folder with this name, or undefined when there is none. */
export async function readProjectFile(
  folder: FileSystemDirectoryHandle,
  filename: string,
): Promise<File | undefined> {
  try {
    return await (await folder.getFileHandle(filename)).getFile();
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') {
      // A missing folder also reports NotFoundError, so a new file is only new in a folder that is there.
      await (folder as unknown as { keys(): AsyncIterator<string> }).keys().next();
      return undefined;
    }
    throw error;
  }
}

/** The image's size as shown to the user, or undefined if it cannot be read. */
export async function imageSize(blob: Blob): Promise<string | undefined> {
  try {
    const bitmap = await createImageBitmap(blob);
    const size = `${bitmap.width} × ${bitmap.height}`;
    bitmap.close();
    return size;
  } catch {
    return undefined;
  }
}

/**
 * Writes one image into the folder. `expected` is the file the user was shown,
 * so a file added or edited since then is not overwritten. Chrome replaces the
 * old file only once the new one is complete.
 */
export async function copyToProject(
  folder: FileSystemDirectoryHandle,
  image: Pick<ProjectImage, 'filename' | 'blob'>,
  expected: File | undefined,
): Promise<void> {
  const current = await readProjectFile(folder, image.filename);
  if (current?.lastModified !== expected?.lastModified || current?.size !== expected?.size) {
    throw new Error('This file changed after the list was loaded. Check it, then copy again.');
  }
  const file = await folder.getFileHandle(image.filename, { create: true });
  try {
    const writable = await file.createWritable();
    try {
      await writable.write(image.blob);
      await writable.close();
    } catch (error) {
      await writable.abort().catch(() => undefined);
      throw error;
    }
  } catch (error) {
    // Creating the file leaves it empty, so do not keep one that never got its image.
    if (!current) await folder.removeEntry(image.filename).catch(() => undefined);
    throw error;
  }
}
