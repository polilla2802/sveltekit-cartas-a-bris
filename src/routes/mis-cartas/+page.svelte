<script lang="ts">
  import { page } from "$app/state";
  import FrameFinalized from "#lib/components/frames/FrameFinalized.svelte";
  import Welcome from "#lib/components/messages/Welcome.svelte";
  import { apiFetch, readApiError } from "#lib/api.ts";
  import { authState } from "#lib/firebase/session.ts";
  import { getUserByUid } from "#utils/getUserByUid.ts";
  import type {
    FramesFinalizedData,
    FrameFinalized as Item,
  } from "#lib/types/frame.ts";

  const title: string = "Mis Cartas";
  const baseUrl: string = page.url.origin;
  let sortedFinalized: Item[] = $state([]);
  let loading: boolean = $state(true);
  let error: string | undefined = $state();
  let loadedFor: string | null | undefined = undefined; // solo control, no se pinta

  async function load(uid: string) {
    loading = true;
    error = undefined;

    try {
      const user = await getUserByUid(uid);
      if (!user)
        throw new Error("Tu cuenta no está registrada en Cartas a Bris");

      const response = await apiFetch(`/api/users/frames/${user.id}`);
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
  $effect(() => {
    if ($authState.ready) {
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
  });
</script>

<Welcome {title}></Welcome>

{#if $authState.user}
  <div class="page-actions">
    <a href="/mis-cartas/escribir">Escribir carta</a>
    <a href="/mis-cartas/editor">Crear en el editor</a>
    <a href="/mis-cartas/nueva">Subir carta</a>
  </div>
{/if}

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
      <FrameFinalized
        {frameFinalized}
        {baseUrl}
        isSingle={false}
        qrCode={null}
      />
    {/each}
  </div>
{:else if error}
  <p class="text-center text-red-500">{error}</p>
{:else}
  <p class="mt-4 text-center text-gray-500">No hay cartas disponibles</p>
{/if}
