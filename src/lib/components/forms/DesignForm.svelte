<script lang="ts">
  import { onMount } from "svelte";
  import { apiFetch, readApiError } from "#lib/api.ts";
  import type { FrameDesign, FrameType } from "#lib/types/frame.ts";
  import ImageInput from "./ImageInput.svelte";

  // Crear (sin `design`) o editar (con `design`) un diseño. Llama a `onsaved` con el diseño guardado.
  interface Props {
    design?: FrameDesign | null;
    onsaved: (design: FrameDesign) => void;
  }

  let { design = null, onsaved }: Props = $props();
  const editing = design !== null;

  let types: FrameType[] = $state([]);
  let file: File | null = $state(null);
  let url = $state("");
  let source: { url: string; credit: string } | null = $state(null);
  let name = $state(design?.name ?? "");
  let typeId = $state(design?.typeId ?? "");
  let isPublic = $state(design?.isPublic ?? false);
  let saving = $state(false);
  let error: string | undefined = $state();

  onMount(async () => {
    const response = await fetch("/api/frames/types");
    if (response.ok) types = (await response.json()).frameData;
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();
    error = undefined;
    const imageUrl = url.trim();
    if (!editing && !file && !imageUrl) {
      error = "Elige una imagen: un archivo o una URL";
      return;
    }

    const form = new FormData();
    if (file) form.set("file", file);
    else if (imageUrl) form.set("url", imageUrl);
    if (source) {
      form.set("sourceUrl", source.url);
      form.set("sourceCredit", source.credit);
    }
    form.set("name", name.trim());
    form.set("typeId", typeId);
    form.set("isPublic", String(isPublic));

    saving = true;
    try {
      const response = await apiFetch(
        editing ? `/api/frames/designs/${design!.id}` : "/api/frames/designs",
        {
          method: editing ? "PUT" : "POST",
          body: form,
        },
      );
      if (!response.ok) throw new Error(await readApiError(response));
      const { frameDesign } = await response.json();
      onsaved(frameDesign);
    } catch (e) {
      error = (e as Error).message;
      saving = false;
    }
  }
</script>

<form class="wide-form" onsubmit={save}>
  <ImageInput
    bind:file
    bind:url
    bind:source
    pixabay
    currentUrl={design?.url}
    required={!editing}
    label={editing ? "Cambiar imagen" : "Imagen"}
  />

  <label>
    Nombre
    <input
      type="text"
      maxlength="255"
      bind:value={name}
      placeholder="Ej. San Valentín"
    />
  </label>

  <label>
    Tipo<span class="text-red-500"> *</span>
    <select bind:value={typeId} required>
      <option value="" disabled>Elige un tipo</option>
      {#each types as type (type.id)}
        <option value={type.id}>{type.type}</option>
      {/each}
    </select>
  </label>

  <label class="checkbox">
    <input type="checkbox" bind:checked={isPublic} />
    Público (aparece en la galería y cualquiera puede usarlo)
  </label>

  <button class="form-btn" type="submit" disabled={saving}>
    {saving ? "Guardando…" : editing ? "Guardar cambios" : "Crear diseño"}
  </button>
  {#if saving && (file || url.trim())}
    <small>Subiendo la imagen, puede tardar unos segundos…</small>
  {/if}
  {#if error}
    <p class="text-center text-red-500">{error}</p>
  {/if}
</form>
