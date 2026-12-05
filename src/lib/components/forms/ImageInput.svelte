<script lang="ts">
  import PixabayPicker, { type PixabayImage } from "./PixabayPicker.svelte";

  // Imagen de un diseño o carta: un archivo del dispositivo, la URL de una imagen de otra web
  // o, si `pixabay`, una imagen buscada en Pixabay (en los dos últimos casos el servidor descarga
  // una copia). Solo una de las tres cosas.
  interface ImageSource {
    url: string;
    credit: string;
  }

  interface Props {
    file?: File | null;
    url?: string;
    label?: string;
    /** Imagen actual al editar: se muestra mientras no se elija otra. */
    currentUrl?: string | null;
    required?: boolean;
    /** Muestra la pestaña de búsqueda en Pixabay. */
    pixabay?: boolean;
    /** Origen de la imagen elegida en Pixabay (página y autor), para la atribución. */
    source?: ImageSource | null;
  }

  let {
    file = $bindable(null),
    url = $bindable(""),
    label = "Imagen",
    currentUrl = null,
    required = false,
    pixabay = false,
    source = $bindable(null),
  }: Props = $props();

  type Mode = "file" | "url" | "pixabay";
  let mode: Mode = $state("file");
  let picked = $state<PixabayImage | null>(null);
  let filePreview: string | null = $state(null);
  let urlPreviewFailed = $state(false);

  const ACCEPT = "image/jpeg,image/png,image/gif,image/webp,image/avif";

  function setMode(next: Mode) {
    mode = next;
    url = "";
    source = null;
    picked = null;
    if (next !== "file") {
      file = null;
      if (filePreview) URL.revokeObjectURL(filePreview);
      filePreview = null;
    }
  }

  function pick(image: PixabayImage) {
    picked = image;
    url = image.largeImageUrl;
    source = { url: image.pageUrl, credit: image.user };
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
  let preview = $derived(
    mode === "file"
      ? filePreview
      : mode === "pixabay"
        ? (picked?.webformatUrl ?? null)
        : urlPreview,
  );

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
    {#if pixabay}
      <button
        type="button"
        role="tab"
        aria-selected={mode === "pixabay"}
        class:active={mode === "pixabay"}
        onclick={() => setMode("pixabay")}
      >
        Pixabay
      </button>
    {/if}
  </div>

  {#if mode === "file"}
    <input type="file" accept={ACCEPT} onchange={onFileChange} />
    <small>JPEG, PNG, GIF, WebP o AVIF de hasta 10 MB.</small>
  {:else if mode === "pixabay"}
    <PixabayPicker onselect={pick} selectedId={picked?.id ?? null} />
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
    <small
      >Así quedará: se guarda en 1080 × 1920 (9:16), recortada al centro.</small
    >
  {:else if mode === "url" && urlPreview && urlPreviewFailed}
    <small
      >No se puede mostrar la vista previa, pero el servidor intentará
      descargarla al guardar.</small
    >
  {:else if currentUrl}
    <img class="preview" src={currentUrl} alt="Imagen actual" />
  {/if}
  {#if mode === "pixabay" && picked}
    <small
      >Imagen de <a
        href={picked.pageUrl}
        target="_blank"
        rel="noopener noreferrer">{picked.user}</a
      > en Pixabay</small
    >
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

  /* Formato estándar: la imagen se guarda en 9:16 recortada al centro (cover), como se ve aquí. */
  .preview {
    height: 260px;
    aspect-ratio: 9 / 16;
    object-fit: cover;
    align-self: center;
    border-radius: 8px;
  }
</style>
