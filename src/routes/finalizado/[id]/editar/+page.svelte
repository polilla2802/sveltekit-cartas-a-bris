<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import CardForm from "#lib/components/forms/CardForm.svelte";
  import Welcome from "#lib/components/messages/Welcome.svelte";
  import { apiFetch, readApiError } from "#lib/api.ts";
  import { getAppUser } from "#lib/firebase/appUser.ts";
  import { authState } from "#lib/firebase/session.ts";
  import type { FrameFinalized } from "#lib/types/frame.ts";

  const id = page.params.id;
  let item: FrameFinalized | null = $state(null);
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
        apiFetch(`/api/frames/finalized/${id}`),
        getAppUser(uid),
      ]);
      if (!response.ok) throw new Error(await readApiError(response));
      item = (await response.json()).frameFinalized;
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
      !confirm("¿Seguro que quieres borrar esta carta? No se puede deshacer.")
    )
      return;
    deleting = true;
    error = undefined;
    try {
      const response = await apiFetch(`/api/frames/finalized/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error(await readApiError(response));
      await goto("/mis-cartas");
    } catch (e) {
      error = (e as Error).message;
      deleting = false;
    }
  }
</script>

<svelte:head>
  <title>Editar carta</title>
</svelte:head>

<Welcome title={item?.name ? `Editar «${item.name}»` : "Editar carta"} />

{#if !$authState.ready || loading}
  <p>Cargando…</p>
{:else if $authState.user == null}
  <p>Inicia Sesión para editar</p>
{:else if !item}
  <p class="text-center text-red-500">{error ?? "No se encontró"}</p>
{:else if !isOwner}
  <p class="text-center">Solo el autor puede editar esta carta.</p>
{:else}
  {#if item.hasEditorState}
    <div class="page-actions">
      <a href={`/mis-cartas/editor?cardId=${item.id}`}>Abrir en el editor</a>
    </div>
    <p class="text-center text-sm">
      Si cambias aquí la imagen, la carta ya no se podrá volver a abrir en el
      editor.
    </p>
  {/if}
  {#if item.hasContent}
    <div class="page-actions">
      <a href={`/mis-cartas/escribir?cardId=${item.id}`}>Editar el texto</a>
    </div>
    <p class="text-center text-sm">
      Si cambias aquí la imagen, la carta ya no se podrá volver a editar con
      «Escribir carta».
    </p>
  {/if}
  <CardForm card={item} onsaved={(saved) => goto(`/finalizado/${saved.id}`)} />

  <div class="danger-zone">
    <button type="button" class="danger" onclick={remove} disabled={deleting}>
      {deleting ? "Borrando…" : "Borrar carta"}
    </button>
    <small></small>
    {#if error}
      <p class="text-center text-red-500">{error}</p>
    {/if}
  </div>
{/if}
