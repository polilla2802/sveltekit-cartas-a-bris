<script lang="ts">
  import { page } from "$app/state";
  import FrameDesign from "#lib/components/frames/FrameDesign.svelte";
  import Welcome from "#lib/components/messages/Welcome.svelte";
  import { apiFetch, readApiError } from "#lib/api.ts";
  import { authState } from "#lib/firebase/session.ts";
  import { getUserByUid } from "#utils/getUserByUid.ts";
  import type {
    FrameDesignsData,
    FrameDesign as Item,
  } from "#lib/types/frame.ts";

  const title: string = "Mis Diseños";
  const baseUrl: string = page.url.origin;
  let sortedDesigns: Item[] = $state([]);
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

      const response = await apiFetch(`/api/users/designs/${user.id}`);
      if (!response.ok) throw new Error(await readApiError(response));

      const data: FrameDesignsData = await response.json();
      sortedDesigns = data.frameDesigns; // la API ya las devuelve ordenadas por fecha (más recientes primero)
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
          sortedDesigns = [];
          loading = false;
        }
      }
    }
  });
</script>

<Welcome {title}></Welcome>

{#if $authState.user}
  <div class="page-actions">
    <a href="/mis-diseños/nuevo">Nuevo diseño</a>
  </div>
{/if}

{#if !$authState.ready}
  <p>Cargando Diseños...</p>
{:else if $authState.user == null}
  <p>Inicia Sesión para ver tus diseños</p>
{:else if loading}
  <p>Cargando Diseños...</p>
{:else if sortedDesigns && sortedDesigns.length > 0}
  <!-- TODO:Render a grid col 1 if there is only one new Frame -->
  <!-- Render frames if frames is defined and not empty -->
  <div class="grid grid-cols-2 gap-4 pt-4 md:grid-cols-3 lg:grid-cols-5">
    {#each sortedDesigns as design}
      <FrameDesign
        frameDesign={design}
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
