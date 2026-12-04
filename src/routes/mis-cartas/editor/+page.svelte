<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import CardEditor from "#lib/components/editor/CardEditor.svelte";
  import Welcome from "#lib/components/messages/Welcome.svelte";
  import { authState } from "#lib/firebase/session.ts";

  // /mis-cartas/editor?designId=123 abre el editor con ese diseño de fondo.
  // /mis-cartas/editor?cardId=456 vuelve a abrir una carta hecha con el editor.
  const designId = page.url.searchParams.get("designId") ?? "";
  const cardId = page.url.searchParams.get("cardId") ?? "";
  const title = cardId ? "Editar carta" : "Editor de cartas";
</script>

<svelte:head>
  <title>{title}</title>
</svelte:head>

<Welcome {title} />

{#if !$authState.ready}
  <p>Cargando…</p>
{:else if $authState.user == null}
  <p>Inicia Sesión para crear cartas</p>
{:else}
  {#key $authState.user.uid}
    <CardEditor
      {designId}
      {cardId}
      uid={$authState.user.uid}
      onsaved={(card) => goto(`/finalizado/${card.id}`)}
    />
  {/key}
{/if}
