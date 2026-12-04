<script lang="ts">
  import { page } from "$app/state";
  import FrameDesign from "#lib/components/frames/FrameDesign.svelte";
  import Welcome from "#lib/components/messages/Welcome.svelte";
  import type { PageData } from "./$types";
  import { afterNavigate, beforeNavigate } from "$app/navigation";

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const baseUrl: string = page.url.origin;
  const title: string = "Diseños";
  let loading = $state(false);

  // Set up navigation event listeners
  beforeNavigate(({ shallow, type }) => {
    if (shallow && type === "goto") return;

    loading = true;
  });

  afterNavigate(({ shallow, type }) => {
    if (shallow && type === "goto") return;

    loading = false;
  });
</script>

<Welcome {title} />

<form class="design-search" method="get" data-sveltekit-keepfocus>
  <input
    type="search"
    name="q"
    value={data.q}
    placeholder="Buscar diseños (nombre o tipo)"
    aria-label="Buscar diseños"
  />
  <select
    name="typeId"
    value={data.typeId}
    aria-label="Tipo de diseño"
    onchange={(event) => event.currentTarget.form?.requestSubmit()}
  >
    <option value="">Todos los tipos</option>
    {#each data.types as type (type.id)}
      <option value={type.id}>{type.type}</option>
    {/each}
  </select>
  <button type="submit">Buscar</button>
</form>

{#if loading}
  <!-- Render a loader while fetching data -->
  <p class="mt-4 text-center text-gray-500">Cargando diseños...</p>
{:else if data.frameDesigns && data.frameDesigns.length > 0}
  <div class="grid grid-cols-2 gap-4 pt-4 md:grid-cols-3 lg:grid-cols-5">
    {#each data.frameDesigns as frameDesign}
      <FrameDesign {frameDesign} {baseUrl} isSingle={false} qrCode={null} />
    {/each}
  </div>
{:else if data.error}
  <!-- Render an error message if there is an error -->
  <p class="mt-4 text-center text-red-500">{data.error}</p>
  <!-- This block should rarely be reached if we handle errors properly in load -->
  <p class="mt-4 text-center text-red-500">
    Hubo un error, intentalo más tarde
  </p>
{:else}
  <p class="mt-4 text-center text-gray-500">
    {data.q || data.typeId
      ? "No hay diseños que coincidan con la búsqueda"
      : "No hay diseños disponibles"}
  </p>
{/if}

<style>
  .design-search {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    margin: 12px auto 0;
    max-width: 640px;
  }

  .design-search input {
    flex: 1 1 220px;
  }

  .design-search button {
    padding: 0.25rem 1rem;
  }
</style>
