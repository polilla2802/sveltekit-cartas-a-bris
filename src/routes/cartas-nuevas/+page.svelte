<script lang="ts">
  import { page } from "$app/stores";
  import FrameFinalized from "$lib/components/frames/FrameFinalized.svelte";
  import Welcome from "$lib/components/messages/Welcome.svelte";
  import { apiFetch, readApiError } from "$lib/api";
  import { authState } from "$lib/firebase/session";
  import { getUserByUid } from "$utils/getUserByUid";
  import { isNew } from "$utils/isNew";
  import type { FramesFinalizedData, FrameFinalized as Item } from "$lib/types/frame";

  const title: string = "Cartas Nuevas";
  const baseUrl: string = $page.url.origin;
  let sortedFinalized: Item[] = [];
  let loading: boolean = true;
  let error: string | undefined;
  let loadedFor: string | null | undefined = undefined;

  async function load(uid: string) {
    loading = true;
    error = undefined;

    try {
      const user = await getUserByUid(uid);
      if (!user) throw new Error("Tu cuenta no está registrada en Cartas a Bris");

      const response = await apiFetch(`/api/frames/created-for/${user.id}`);
      if (!response.ok) throw new Error(await readApiError(response));

      const data: FramesFinalizedData = await response.json();
      sortedFinalized = data.framesFinalized; // la API ya las devuelve ordenadas por fecha (más recientes primero)
    } catch (e) {
      error = (e as Error).message;
    } finally {
      loading = false;
    }
  }

  // Carga cuando Firebase confirma la sesión (y vuelve a cargar si cambia el usuario).
  $: if ($authState.ready) {
    const uid = $authState.user?.uid ?? null;
    if (uid !== loadedFor) {
      loadedFor = uid;
      if (uid) {
        load(uid);
      } else {
        sortedFinalized = [];
        loading = false;
      }
    }
  }

  $: newFramesCount = sortedFinalized.filter((frame) => isNew(frame.createdAt)).length;
</script>

<Welcome {title}></Welcome>

{#if !$authState.ready}
  <p>Cargando Cartas...</p>
{:else if $authState.user == null}
  <p>Inicia Sesión para ver tus cartas</p>
{:else if loading}
  <p>Cargando Cartas...</p>
{:else if sortedFinalized && sortedFinalized.length > 0}
  <!-- TODO:Render a grid col 1 if there is only one new Frame -->
  <!-- Render frames if frames is defined and not empty -->
  <div class="grid grid-cols-2 gap-4 pt-4 md:grid-cols-3 lg:grid-cols-5">
    {#each sortedFinalized as frameFinalized}
      {#if isNew(frameFinalized.createdAt)}
        <FrameFinalized
          {frameFinalized}
          {baseUrl}
          isSingle={false}
          qrCode={null}
        />
      {/if}
    {/each}
  </div>
  {#if newFramesCount === 0}
    <p class="text-center text-gray-500">No hay cartas nuevas</p>
  {/if}
{:else if error}
  <p class="text-center text-red-500">{error}</p>
{:else}
  <p class="mt-4 text-center text-gray-500">No hay cartas disponibles</p>
{/if}
