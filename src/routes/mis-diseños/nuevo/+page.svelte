<script lang="ts">
  import { goto } from "$app/navigation";
  import DesignForm from "#lib/components/forms/DesignForm.svelte";
  import Welcome from "#lib/components/messages/Welcome.svelte";
  import { authState } from "#lib/firebase/session.ts";
</script>

<svelte:head>
  <title>Nuevo diseño</title>
</svelte:head>

<Welcome title="Nuevo diseño" />

{#if !$authState.ready}
  <p>Cargando…</p>
{:else if $authState.user == null}
  <p>Inicia Sesión para crear diseños</p>
{:else}
  <DesignForm onsaved={(design) => goto(`/diseños/${design.id}`)} />
{/if}
