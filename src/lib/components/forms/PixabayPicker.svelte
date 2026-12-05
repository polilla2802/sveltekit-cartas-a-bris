<script lang="ts" module>
  export interface PixabayImage {
    id: number;
    pageUrl: string;
    previewUrl: string;
    webformatUrl: string;
    largeImageUrl: string;
    user: string;
    tags: string;
    width: number;
    height: number;
  }
</script>

<script lang="ts">
  import { apiFetch, readApiError } from "#lib/api.ts";

  // Buscador de imágenes de Pixabay (vía /api/pixabay). Al elegir una se llama a `onselect`;
  // el formulario envía su URL y el servidor guarda una copia en Storage.
  // Va dentro de otro <form>: por eso no usa <form> propio y Enter se intercepta.

  interface Props {
    onselect: (image: PixabayImage) => void;
    selectedId?: number | null;
  }

  let { onselect, selectedId = null }: Props = $props();

  let query = $state("");
  let type = $state("all");
  // Vertical por defecto: el diseño se recorta a 9:16.
  let orientation = $state("vertical");
  let hits: PixabayImage[] = $state([]);
  let total = $state(0);
  let page = $state(1);
  let loading = $state(false);
  let searched = $state(false);
  let error: string | undefined = $state();

  async function search(nextPage = 1) {
    if (!query.trim()) return;
    loading = true;
    error = undefined;
    try {
      const params = new URLSearchParams({
        q: query.trim(),
        type,
        orientation,
        page: String(nextPage),
      });
      const response = await apiFetch(`/api/pixabay?${params}`);
      if (!response.ok) throw new Error(await readApiError(response));
      const result = await response.json();
      hits = nextPage === 1 ? result.hits : [...hits, ...result.hits];
      total = result.total;
      page = nextPage;
      searched = true;
    } catch (e) {
      error = (e as Error).message;
    } finally {
      loading = false;
    }
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Enter") {
      event.preventDefault();
      search();
    }
  }
</script>

<div class="pixabay">
  <div class="search">
    <input
      type="search"
      bind:value={query}
      onkeydown={onKeydown}
      placeholder="Ej. flores, corazones, galaxia"
      aria-label="Buscar en Pixabay"
    />
    <select bind:value={type} aria-label="Tipo de imagen">
      <option value="all">Todo</option>
      <option value="photo">Fotos</option>
      <option value="illustration">Ilustraciones</option>
      <option value="vector">Vectores</option>
    </select>
    <select bind:value={orientation} aria-label="Orientación">
      <option value="vertical">Verticales</option>
      <option value="all">Cualquier forma</option>
      <option value="horizontal">Horizontales</option>
    </select>
    <button type="button" onclick={() => search()} disabled={loading}
      >Buscar</button
    >
  </div>

  {#if hits.length > 0}
    <div class="results">
      {#each hits as hit (hit.id)}
        <button
          type="button"
          class="hit"
          class:selected={hit.id === selectedId}
          onclick={() => onselect(hit)}
          title={`${hit.tags} — ${hit.user}`}
        >
          <img src={hit.previewUrl} alt={hit.tags} loading="lazy" />
        </button>
      {/each}
    </div>
    {#if hits.length < total}
      <button
        type="button"
        class="more"
        onclick={() => search(page + 1)}
        disabled={loading}>{loading ? "Cargando…" : "Más resultados"}</button
      >
    {/if}
  {:else if searched && !loading}
    <small>Sin resultados. Prueba con otras palabras.</small>
  {/if}

  {#if loading && hits.length === 0}
    <small>Buscando…</small>
  {/if}
  {#if error}
    <small class="text-red-500">{error}</small>
  {/if}

  <small class="attribution">
    Imágenes de <a
      href="https://pixabay.com/"
      target="_blank"
      rel="noopener noreferrer">Pixabay</a
    >, libres de uso. Al guardar se copia la imagen recortada a 9:16 (1080 × 1920)
    y se cita a su autor; las verticales son las que mejor quedan.
  </small>
</div>

<style>
  .pixabay {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .search {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .search input {
    flex: 1 1 160px;
  }

  .search button,
  .more {
    padding: 0.25rem 0.75rem;
    font-size: 0.9rem;
  }

  .results {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
    gap: 6px;
    max-height: 320px;
    overflow-y: auto;
  }

  .hit {
    padding: 0;
    border: 2px solid transparent;
    border-radius: 6px;
    overflow: hidden;
    aspect-ratio: 1;
    background: #f3f3f3;
  }

  .hit.selected {
    border-color: #2f4858;
  }

  .hit img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  small {
    font-size: 0.75rem;
    line-height: 1.3;
  }

  .attribution a {
    text-decoration: underline;
  }
</style>
