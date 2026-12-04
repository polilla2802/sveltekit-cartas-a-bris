<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import CardForm from "#lib/components/forms/CardForm.svelte";
  import Welcome from "#lib/components/messages/Welcome.svelte";
  import { authState } from "#lib/firebase/session.ts";

  // /mis-cartas/nueva?designId=123 preselecciona el diseño.
  const designId = page.url.searchParams.get("designId") ?? "";
</script>

<svelte:head>
  <title>Subir carta</title>
</svelte:head>

<Welcome title="Subir carta" />

{#if !$authState.ready}
  <p>Cargando…</p>
{:else if $authState.user == null}
  <p>Inicia Sesión para subir cartas</p>
{:else}
  <CardForm {designId} onsaved={(card) => goto(`/finalizado/${card.id}`)} />
{/if}
