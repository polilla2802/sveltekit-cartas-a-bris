<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import CartaForm from "#lib/components/carta/CartaForm.svelte";
  import Welcome from "#lib/components/messages/Welcome.svelte";
  import { authState } from "#lib/firebase/session.ts";

  // /mis-cartas/escribir?designId=123 empieza una carta con ese diseño de fondo.
  // /mis-cartas/escribir?cardId=456 vuelve a abrir una carta hecha con este formulario.
  const designId = page.url.searchParams.get("designId") ?? "";
  const cardId = page.url.searchParams.get("cardId") ?? "";
  const title = cardId ? "Editar carta" : "Escribir carta";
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
    <CartaForm
      {designId}
      {cardId}
      uid={$authState.user.uid}
      onsaved={(card) => goto(`/finalizado/${card.id}`)}
    />
  {/key}
{/if}
