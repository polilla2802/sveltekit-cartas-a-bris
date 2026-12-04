<script lang="ts">
  // Imagen de un diseño o carta: un archivo del dispositivo o la URL de una imagen de otra web
  // (el servidor descarga una copia). Solo una de las dos cosas.
  interface Props {
    file?: File | null;
    url?: string;
    label?: string;
    /** Imagen actual al editar: se muestra mientras no se elija otra. */
    currentUrl?: string | null;
    required?: boolean;
  }

  let {
    file = $bindable(null),
    url = $bindable(""),
    label = "Imagen",
    currentUrl = null,
    required = false,
  }: Props = $props();

  let mode: "file" | "url" = $state("file");
  let filePreview: string | null = $state(null);
  let urlPreviewFailed = $state(false);

  const ACCEPT = "image/jpeg,image/png,image/gif,image/webp,image/avif";

  function setMode(next: "file" | "url") {
    mode = next;
    if (next === "file") {
      url = "";
    } else {
      file = null;
      if (filePreview) URL.revokeObjectURL(filePreview);
      filePreview = null;
    }
  }

  function onFileChange(event: Event) {
    const selected =
      (event.currentTarget as HTMLInputElement).files?.[0] ?? null;
    file = selected;
    if (filePreview) URL.revokeObjectURL(filePreview);
    filePreview = selected ? URL.createObjectURL(selected) : null;
  }

  let urlPreview = $derived(
    url.trim().startsWith("https://") ? url.trim() : null,
  );
  let preview = $derived(mode === "file" ? filePreview : urlPreview);

  $effect(() => {
    // Nueva URL: se vuelve a intentar mostrar la vista previa.
    void urlPreview;
    urlPreviewFailed = false;
  });
</script>

<fieldset class="image-input">
  <legend
    >{label}{#if required}<span class="text-red-500"> *</span>{/if}</legend
  >

  <div class="modes" role="tablist">
    <button
      type="button"
      role="tab"
      aria-selected={mode === "file"}
      class:active={mode === "file"}
      onclick={() => setMode("file")}
    >
      Archivo
    </button>
    <button
      type="button"
      role="tab"
      aria-selected={mode === "url"}
      class:active={mode === "url"}
      onclick={() => setMode("url")}
    >
      URL
    </button>
  </div>

  {#if mode === "file"}
    <input type="file" accept={ACCEPT} onchange={onFileChange} />
    <small>JPEG, PNG, GIF, WebP o AVIF de hasta 10 MB.</small>
  {:else}
    <input
      type="url"
      inputmode="url"
      placeholder="https://…"
      bind:value={url}
    />
    <small>
      Se guardará una copia en Cartas a Bris. En Pinterest: abre el pin, clic
      derecho en la imagen → «Copiar dirección de la imagen».
    </small>
  {/if}

  {#if preview && !(mode === "url" && urlPreviewFailed)}
    <img
      class="preview"
      src={preview}
      alt="Vista previa"
      referrerpolicy="no-referrer"
      onerror={() => (urlPreviewFailed = true)}
    />
  {:else if mode === "url" && urlPreview && urlPreviewFailed}
    <small
      >No se puede mostrar la vista previa, pero el servidor intentará
      descargarla al guardar.</small
    >
  {:else if currentUrl}
    <img class="preview" src={currentUrl} alt="Imagen actual" />
  {/if}
</fieldset>

<style>
  .image-input {
    display: flex;
    flex-direction: column;
    gap: 10px;
    border: 1px solid #2f4858;
    border-radius: 12px;
    padding: 12px;
  }

  legend {
    font-family: Apple, sans-serif;
    padding: 0 6px;
  }

  .modes {
    display: flex;
    gap: 8px;
  }

  .modes button {
    flex: 1;
    padding: 0.25rem 0.75rem;
    font-size: 0.9rem;
  }

  .modes button.active {
    background-color: #2f4858;
    color: white;
  }

  small {
    font-size: 0.75rem;
    line-height: 1.3;
  }

  .preview {
    max-height: 260px;
    width: 100%;
    object-fit: contain;
    border-radius: 8px;
  }
</style>
