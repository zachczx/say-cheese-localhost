<script lang="ts">
  import {
    copyToProject,
    imageSize,
    readProjectFile,
    type ProjectImage,
  } from '../../storage/project-copy';
  import {
    canWriteTo,
    loadProjectFolder,
    pickProjectFolder,
    requestWriteTo,
    saveProjectFolder,
  } from '../../storage/project-folder';

  interface Props {
    profileId: string;
    profileLabel: string;
    /** Images saved this session that have a project file name, in shot order. */
    images: ProjectImage[];
  }

  interface Row {
    /** The project's current file, when it has one. */
    existing?: File;
    size?: string;
    existingSize?: string;
    copied?: boolean;
    error?: string;
  }

  let { profileId, profileLabel, images }: Props = $props();

  let dialog = $state<HTMLDialogElement>();
  let folder = $state.raw<FileSystemDirectoryHandle>();
  let allowed = $state(false);
  let rows = $state.raw<Record<string, Row>>({});
  let chosen = $state<string[]>([]);
  let loading = $state(false);
  let copying = $state(false);
  let message = $state('');
  let error = $state('');
  // Ignores results that arrive after the dialog was reopened or the folder changed.
  let loadId = 0;

  const listed = $derived(folder !== undefined && allowed && !loading);
  const selectable = $derived(images.filter((image) => rows[image.shotId]));
  const unfamiliarFolder = $derived(
    listed && selectable.length > 0 && selectable.every((image) => !rows[image.shotId]?.existing),
  );

  export function isOpen(): boolean {
    return dialog?.open ?? false;
  }

  export async function show(): Promise<void> {
    if (!dialog || dialog.open) return;
    const id = ++loadId;
    folder = undefined;
    allowed = false;
    rows = {};
    chosen = [];
    message = '';
    error = '';
    loading = true;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    try {
      const saved = await loadProjectFolder(profileId);
      const writable = saved ? await canWriteTo(saved) : false;
      if (id !== loadId) return;
      folder = saved;
      allowed = writable;
    } catch {
      // Without the saved folder, the user picks it again.
    }
    if (id !== loadId) return;
    await loadRows();
  }

  function hide(): void {
    if (copying) return;
    loadId += 1;
    if (typeof dialog?.close === 'function') dialog.close();
    else dialog?.removeAttribute('open');
  }

  function describe(problem: unknown): string {
    if (problem instanceof DOMException && problem.name === 'NotFoundError') {
      return 'The folder could not be found. It may have moved, so choose it again.';
    }
    if (problem instanceof DOMException && problem.name === 'NotAllowedError') {
      return 'Chrome did not allow access to the folder.';
    }
    return problem instanceof Error ? problem.message : String(problem);
  }

  async function readRow(target: FileSystemDirectoryHandle, image: ProjectImage): Promise<Row> {
    const existing = await readProjectFile(target, image.filename);
    const [size, existingSize] = await Promise.all([
      imageSize(image.blob),
      existing ? imageSize(existing) : undefined,
    ]);
    return { existing, size, existingSize };
  }

  async function loadRows(): Promise<void> {
    const id = ++loadId;
    rows = {};
    chosen = [];
    if (!folder || !allowed) {
      loading = false;
      return;
    }
    const target = folder;
    loading = true;
    try {
      // One at a time: full-size images are large once decoded.
      const loaded: Record<string, Row> = {};
      for (const image of images) {
        loaded[image.shotId] = await readRow(target, image);
        if (id !== loadId) return;
      }
      rows = loaded;
    } catch (problem) {
      if (id === loadId) error = describe(problem);
    } finally {
      if (id === loadId) loading = false;
    }
  }

  async function chooseFolder(): Promise<void> {
    message = '';
    error = '';
    try {
      const picked = await pickProjectFolder();
      if (!picked) return;
      folder = picked;
      allowed = true;
      await saveProjectFolder(profileId, picked).catch(() => {
        message = 'This folder could not be remembered, so you will need to choose it next time.';
      });
      await loadRows();
    } catch (problem) {
      error = describe(problem);
    }
  }

  async function allowFolder(): Promise<void> {
    if (!folder) return;
    message = '';
    error = '';
    try {
      allowed = await requestWriteTo(folder);
      if (allowed) await loadRows();
      else error = 'Chrome did not allow access to the folder.';
    } catch (problem) {
      error = describe(problem);
    }
  }

  function toggle(shotId: string, checked: boolean): void {
    chosen = checked ? [...chosen, shotId] : chosen.filter((id) => id !== shotId);
  }

  async function copyChosen(): Promise<void> {
    if (!folder || copying) return;
    const target = folder;
    const picked = images.filter((image) => chosen.includes(image.shotId));
    copying = true;
    message = '';
    error = '';
    let copied = 0;
    for (const image of picked) {
      let problem: string | undefined;
      try {
        await copyToProject(target, image, rows[image.shotId]?.existing);
        copied += 1;
        chosen = chosen.filter((id) => id !== image.shotId);
      } catch (cause) {
        problem = describe(cause);
      }
      // Read the file again either way, so another copy starts from what is there now.
      const fresh = await readRow(target, image).catch(() => ({}) as Row);
      rows = { ...rows, [image.shotId]: { ...fresh, copied: !problem, error: problem } };
    }
    copying = false;
    if (copied > 0) message = `Copied ${copied} ${copied === 1 ? 'image' : 'images'}.`;
    const failed = picked.length - copied;
    if (failed > 0) error = `${failed} ${failed === 1 ? 'image was' : 'images were'} not copied.`;
  }
</script>

<dialog
  class="copy-dialog"
  bind:this={dialog}
  aria-labelledby="copy-title"
  oncancel={(event) => {
    if (copying) event.preventDefault();
  }}
  onclose={() => (loadId += 1)}
>
  <header class="preview-header">
    <div>
      <h2 id="copy-title">Copy to project</h2>
      <p>{profileLabel}</p>
    </div>
    <button
      class="quiet-button btn btn-ghost btn-sm"
      type="button"
      disabled={copying}
      onclick={hide}
    >
      Close
    </button>
  </header>

  <div class="copy-body">
    <div class="copy-folder">
      <p>
        {#if folder}
          Folder: <strong>{folder.name}</strong>
        {:else if loading}
          Finding the project folder…
        {:else}
          Choose the folder in your project that holds these images. Say Cheese remembers it for
          this profile.
        {/if}
      </p>
      <div class="copy-folder-actions">
        {#if folder && !allowed && !loading}
          <button class="btn btn-primary btn-sm" type="button" onclick={() => void allowFolder()}>
            Allow access
          </button>
        {/if}
        <button
          class={['btn btn-sm', folder ? 'btn-ghost' : 'btn-primary']}
          type="button"
          disabled={loading || copying}
          onclick={() => void chooseFolder()}
        >
          {folder ? 'Change folder…' : 'Choose folder…'}
        </button>
      </div>
    </div>

    {#if folder && !allowed && !loading}
      <p class="field-help">Chrome needs your permission to use this folder again.</p>
    {/if}
    {#if unfamiliarFolder}
      <p class="copy-note">
        None of these images are in this folder yet. Check it’s the right one.
      </p>
    {/if}

    {#if folder && allowed}
      {#if loading}
        <p class="field-help" role="status">Checking the folder…</p>
      {:else if selectable.length > 0}
        <div class="copy-select">
          <button
            class="btn btn-ghost btn-sm"
            type="button"
            disabled={copying || chosen.length === selectable.length}
            onclick={() => (chosen = selectable.map((image) => image.shotId))}
          >
            Select all
          </button>
          <button
            class="btn btn-ghost btn-sm"
            type="button"
            disabled={copying || chosen.length === 0}
            onclick={() => (chosen = [])}
          >
            Select none
          </button>
        </div>
        <ul class="copy-list">
          {#each selectable as image (image.shotId)}
            {@const row = rows[image.shotId]!}
            <li>
              <label>
                <input
                  class="checkbox checkbox-sm checkbox-primary"
                  type="checkbox"
                  aria-label={`Copy ${image.label}`}
                  aria-describedby={`copy-detail-${image.shotId}`}
                  checked={chosen.includes(image.shotId)}
                  disabled={copying}
                  onchange={(event) => toggle(image.shotId, event.currentTarget.checked)}
                />
                <img src={image.url} alt="" />
                <span class="copy-text" id={`copy-detail-${image.shotId}`}>
                  <strong>{image.label}</strong>
                  <span>{image.filename}{row.size ? ` · ${row.size}` : ''}</span>
                  {#if row.error}
                    <span class="copy-error">{row.error}</span>
                  {:else if !row.copied && row.existingSize && row.size && row.existingSize !== row.size}
                    <span class="copy-error">The current file is {row.existingSize}.</span>
                  {/if}
                </span>
                <span class="copy-state" data-state={row.copied ? 'copied' : undefined}>
                  {row.copied ? 'Copied' : row.existing ? 'Replaces file' : 'New file'}
                </span>
              </label>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </div>

  <footer class="copy-footer">
    <div aria-live="polite">
      {#if error}<p class="copy-error">{error}</p>{/if}
      {#if message}<p>{message}</p>{/if}
    </div>
    <button
      class="btn btn-primary"
      type="button"
      disabled={!listed || copying || chosen.length === 0}
      onclick={() => void copyChosen()}
    >
      {#if copying}
        Copying…
      {:else if chosen.length === 0}
        Select images to copy
      {:else}
        Copy {chosen.length}
        {chosen.length === 1 ? 'image' : 'images'}
      {/if}
    </button>
  </footer>
</dialog>
