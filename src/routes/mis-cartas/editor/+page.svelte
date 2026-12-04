<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import CardEditor from "#lib/components/editor/CardEditor.svelte";
  import Welcome from "#lib/components/messages/Welcome.svelte";
  import { authState } from "#lib/firebase/session.ts";

  // /mis-cartas/editor?designId=123 abre el editor con ese diseño de fondo.
  const designId = page.url.searchParams.get("designId") ?? "";
</script>

<svelte:head>
  <title>Editor de cartas</title>
</svelte:head>

<Welcome title="Editor de cartas" />

{#if !$authState.ready}
  <p>Cargando…</p>
{:else if $authState.user == null}
  <p>Inicia Sesión para crear cartas</p>
{:else}
  <CardEditor {designId} onsaved={(card) => goto(`/finalizado/${card.id}`)} />
{/if}
