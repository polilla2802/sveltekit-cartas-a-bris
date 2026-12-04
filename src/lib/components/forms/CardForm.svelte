<script lang="ts">
  import { onMount } from "svelte";
  import { apiFetch, readApiError } from "#lib/api.ts";
  import type { FrameDesign, FrameFinalized } from "#lib/types/frame.ts";
  import ImageInput from "./ImageInput.svelte";
  import UserPicker from "./UserPicker.svelte";

  // Subir (sin `card`) o editar (con `card`) una carta ya hecha. Llama a `onsaved` con la carta guardada.
  interface Props {
    card?: FrameFinalized | null;
    /** Diseño elegido de antemano (p. ej. desde ?designId= en la URL). */
    designId?: string;
    onsaved: (card: FrameFinalized) => void;
  }

  let {
    card = null,
    designId: initialDesignId = "",
    onsaved,
  }: Props = $props();
  const editing = card !== null;

  let designs: FrameDesign[] = $state([]);
  let file: File | null = $state(null);
  let url = $state("");
  let name = $state(card?.name ?? "");
  let designId = $state(card?.designId ?? initialDesignId);
  let createdForId = $state(card?.createdFor ?? "");
  let track = $state("");
  let isPublic = $state(card?.isPublic ?? false);
  let saving = $state(false);
  let error: string | undefined = $state();

  onMount(async () => {
    // Diseños que el usuario puede usar: los públicos y los suyos.
    const response = await apiFetch("/api/frames/designs");
    if (response.ok) designs = (await response.json()).frameDesigns;
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();
    error = undefined;
    const imageUrl = url.trim();
    if (!editing && !file && !imageUrl) {
      error = "Elige la imagen de la carta: un archivo o una URL";
      return;
    }

    const form = new FormData();
    if (file) form.set("file", file);
    else if (imageUrl) form.set("url", imageUrl);
    form.set("name", name.trim());
    form.set("designId", designId);
    form.set("createdForId", createdForId);
    form.set("isPublic", String(isPublic));
    if (track.trim()) form.set("trackId", track.trim());

    saving = true;
    try {
      const response = await apiFetch(
        editing ? `/api/frames/finalized/${card!.id}` : "/api/frames/finalized",
        {
          method: editing ? "PUT" : "POST",
          body: form,
        },
      );
      if (!response.ok) throw new Error(await readApiError(response));
      const { frameFinalized } = await response.json();
      onsaved(frameFinalized);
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
    currentUrl={card?.url}
    required={!editing}
    label={editing ? "Cambiar imagen de la carta" : "Imagen de la carta"}
  />

  <label>
    Nombre<span class="text-red-500"> *</span>
    <input
      type="text"
      maxlength="255"
      bind:value={name}
      required
      placeholder="Ej. Feliz aniversario"
    />
  </label>

  <label>
    Diseño<span class="text-red-500"> *</span>
    <select bind:value={designId} required>
      <option value="" disabled>Elige el diseño</option>
      {#each designs as design (design.id)}
        <option value={design.id}
          >{design.name ?? `Diseño ${design.id}`}{design.isPublic
            ? ""
            : " (privado)"}</option
        >
      {/each}
    </select>
  </label>

  <UserPicker bind:value={createdForId} label="Para" required />

  <label>
    Canción de Spotify
    <input
      type="text"
      bind:value={track}
      placeholder={card?.trackId
        ? `Actual: ${card.trackId}`
        : "Enlace de la canción (opcional)"}
    />
  </label>

  <label class="checkbox">
    <input type="checkbox" bind:checked={isPublic} />
    Pública (aparece en la galería)
  </label>

  <button class="form-btn" type="submit" disabled={saving}>
    {saving ? "Guardando…" : editing ? "Guardar cambios" : "Subir carta"}
  </button>
  {#if saving && (file || url.trim())}
    <small>Subiendo la imagen, puede tardar unos segundos…</small>
  {/if}
  {#if error}
    <p class="text-center text-red-500">{error}</p>
  {/if}
</form>
