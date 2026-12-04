<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import DesignForm from "#lib/components/forms/DesignForm.svelte";
  import Welcome from "#lib/components/messages/Welcome.svelte";
  import { apiFetch, readApiError } from "#lib/api.ts";
  import { getAppUser } from "#lib/firebase/appUser.ts";
  import { authState } from "#lib/firebase/session.ts";
  import type { FrameDesign } from "#lib/types/frame.ts";

  const id = page.params.id;
  let item: FrameDesign | null = $state(null);
  let isOwner = $state(false);
  let loading = $state(true);
  let deleting = $state(false);
  let error: string | undefined = $state();
  let loadedFor: string | null | undefined = undefined; // solo control, no se pinta

  async function load(uid: string) {
    loading = true;
    error = undefined;
    try {
      const [response, user] = await Promise.all([
        apiFetch(`/api/frames/designs/${id}`),
        getAppUser(uid),
      ]);
      if (!response.ok) throw new Error(await readApiError(response));
      item = (await response.json()).frameDesign;
      isOwner = !!user && item?.createdBy === user.id;
    } catch (e) {
      error = (e as Error).message;
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    if (!$authState.ready) return;
    const uid = $authState.user?.uid ?? null;
    if (uid === loadedFor) return;
    loadedFor = uid;
    if (uid) load(uid);
    else loading = false;
  });

  async function remove() {
    if (
      !confirm("¿Seguro que quieres borrar este diseño? No se puede deshacer.")
    )
      return;
    deleting = true;
    error = undefined;
    try {
      const response = await apiFetch(`/api/frames/designs/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error(await readApiError(response));
      await goto("/mis-diseños");
    } catch (e) {
      error = (e as Error).message;
      deleting = false;
    }
  }
</script>

<svelte:head>
  <title>Editar diseño</title>
</svelte:head>

<Welcome title={item?.name ? `Editar «${item.name}»` : "Editar diseño"} />

{#if !$authState.ready || loading}
  <p>Cargando…</p>
{:else if $authState.user == null}
  <p>Inicia Sesión para editar</p>
{:else if !item}
  <p class="text-center text-red-500">{error ?? "No se encontró"}</p>
{:else if !isOwner}
  <p class="text-center">Solo el autor puede editar este diseño.</p>
{:else}
  <DesignForm design={item} onsaved={(saved) => goto(`/diseños/${saved.id}`)} />

  <div class="danger-zone">
    <button type="button" class="danger" onclick={remove} disabled={deleting}>
      {deleting ? "Borrando…" : "Borrar diseño"}
    </button>
    <small>Si alguna carta usa este diseño no se podrá borrar.</small>
    {#if error}
      <p class="text-center text-red-500">{error}</p>
    {/if}
  </div>
{/if}
