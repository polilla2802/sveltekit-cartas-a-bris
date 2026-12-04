<script lang="ts">
  import { onMount } from "svelte";
  import { apiFetch, readApiError } from "#lib/api.ts";

  // Selector de usuario de la app (p. ej. el destinatario de una carta), con buscador por nombre.
  interface Props {
    value?: string;
    label?: string;
    required?: boolean;
  }

  interface DirectoryUser {
    id: string;
    userName: string;
    name: string;
  }

  let {
    value = $bindable(""),
    label = "Para",
    required = false,
  }: Props = $props();

  let users: DirectoryUser[] = $state([]);
  let query = $state("");
  let loadError: string | undefined = $state();

  onMount(async () => {
    try {
      const response = await apiFetch("/api/users");
      if (!response.ok) throw new Error(await readApiError(response));
      users = (await response.json()).users;
    } catch (e) {
      loadError = (e as Error).message;
    }
  });

  // El usuario elegido se queda en la lista aunque no coincida con la búsqueda.
  let filtered = $derived(
    users.filter(
      (user) =>
        user.id === value ||
        `${user.userName} ${user.name}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    ),
  );
</script>

<label>
  {label}{#if required}<span class="text-red-500"> *</span>{/if}
  <input
    type="search"
    placeholder="Buscar por nombre o usuario"
    bind:value={query}
  />
</label>
<select bind:value {required} aria-label={label}>
  <option value="" disabled>Elige un usuario</option>
  {#each filtered as user (user.id)}
    <option value={user.id}>{user.userName} — {user.name}</option>
  {/each}
</select>
{#if loadError}
  <small class="text-red-500"
    >No se pudieron cargar los usuarios: {loadError}</small
  >
{/if}
