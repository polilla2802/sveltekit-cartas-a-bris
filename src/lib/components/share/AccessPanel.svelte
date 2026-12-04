<script lang="ts">
  import { onMount } from "svelte";
  import { refreshAll } from "$app/navigation";
  import { apiFetch, readApiError } from "#lib/api.ts";
  import UserPicker from "#lib/components/forms/UserPicker.svelte";

  // Panel del autor: enlace secreto (cartas y diseños) y, en las cartas, compartir con otros usuarios.
  // Después de cada cambio se recargan los datos de la página (el QR y los botones de compartir
  // dependen del enlace secreto).
  interface Props {
    kind: "finalized" | "designs";
    id: string;
    /** Enlace de la página sin token, p. ej. https://…/finalizado/123 */
    link: string;
    shareToken: string | null | undefined;
    isPublic: boolean;
  }

  interface Share {
    createdAt: string;
    user: { id: string; userName: string; name: string };
  }

  let { kind, id, link, shareToken, isPublic }: Props = $props();

  let busy = $state(false);
  let error: string | undefined = $state();
  let copied = $state(false);
  let shares: Share[] = $state([]);
  let newUserId = $state("");

  let secretLink = $derived(
    shareToken ? `${link}?k=${encodeURIComponent(shareToken)}` : null,
  );
  let base = $derived(`/api/frames/${kind}/${id}`);
  // "verla" (carta) / "verlo" (diseño)
  let it = $derived(kind === "finalized" ? "la" : "lo");

  async function call(path: string, init: RequestInit): Promise<Response> {
    const response = await apiFetch(`${base}${path}`, init);
    if (!response.ok) throw new Error(await readApiError(response));
    return response;
  }

  async function run(action: () => Promise<void>) {
    busy = true;
    error = undefined;
    try {
      await action();
    } catch (e) {
      error = (e as Error).message;
    } finally {
      busy = false;
    }
  }

  const createLink = () =>
    run(async () => {
      if (
        shareToken &&
        !confirm(
          "El enlace actual dejará de funcionar para quien lo tenga. ¿Crear uno nuevo?",
        )
      )
        return;
      await call("/share-link", { method: "POST" });
      await refreshAll();
    });

  const removeLink = () =>
    run(async () => {
      if (!confirm("El enlace dejará de funcionar. ¿Desactivarlo?")) return;
      await call("/share-link", { method: "DELETE" });
      await refreshAll();
    });

  async function copyLink() {
    if (!secretLink) return;
    try {
      await navigator.clipboard.writeText(secretLink);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      window.prompt("Copia el enlace:", secretLink);
    }
  }

  async function loadShares() {
    const response = await call("/shares", { method: "GET" });
    shares = (await response.json()).shares;
  }

  const addShare = () =>
    run(async () => {
      if (!newUserId) return;
      const form = new FormData();
      form.set("userId", newUserId);
      await call("/shares", { method: "POST", body: form });
      newUserId = "";
      await loadShares();
    });

  const removeShare = (userId: string) =>
    run(async () => {
      await call(`/shares/${userId}`, { method: "DELETE" });
      await loadShares();
    });

  onMount(() => {
    if (kind === "finalized") run(loadShares);
  });
</script>

<details class="access-panel">
  <summary>Quién puede ver{it}</summary>

  <section>
    <h3>Enlace secreto</h3>
    {#if isPublic}
      <small
        >Es {kind === "finalized" ? "pública" : "público"}: cualquiera puede ver{it}
        con el enlace normal. El enlace secreto sirve si {it} haces
        {kind === "finalized" ? "privada" : "privado"}.</small
      >
    {:else}
      <small
        >Cualquiera con este enlace {it} puede ver sin iniciar sesión, aunque sea
        {kind === "finalized" ? "privada" : "privado"}.</small
      >
    {/if}

    {#if secretLink}
      <input
        type="text"
        readonly
        value={secretLink}
        aria-label="Enlace secreto"
      />
      <div class="row">
        <button type="button" onclick={copyLink} disabled={busy}
          >{copied ? "¡Copiado!" : "Copiar"}</button
        >
        <button type="button" onclick={createLink} disabled={busy}
          >Cambiar enlace</button
        >
        <button
          type="button"
          class="danger"
          onclick={removeLink}
          disabled={busy}>Desactivar</button
        >
      </div>
    {:else}
      <button type="button" onclick={createLink} disabled={busy}
        >Crear enlace secreto</button
      >
    {/if}
  </section>

  {#if kind === "finalized"}
    <section>
      <h3>Compartida con</h3>
      <small
        >Además del destinatario, estos usuarios la ven en «Compartidas
        conmigo».</small
      >
      {#if shares.length > 0}
        <ul>
          {#each shares as share (share.user.id)}
            <li>
              <span>{share.user.userName} — {share.user.name}</span>
              <button
                type="button"
                class="danger"
                onclick={() => removeShare(share.user.id)}
                disabled={busy}>Quitar</button
              >
            </li>
          {/each}
        </ul>
      {/if}
      <UserPicker bind:value={newUserId} label="Compartir con" />
      <button type="button" onclick={addShare} disabled={busy || !newUserId}
        >Compartir</button
      >
    </section>
  {/if}

  {#if error}
    <p class="text-center text-red-500">{error}</p>
  {/if}
</details>

<style>
  .access-panel {
    margin: 16px auto;
    max-width: 420px;
    border: 1px solid #2f4858;
    border-radius: 12px;
    padding: 12px;
  }

  summary {
    cursor: pointer;
    font-family: Apple, sans-serif;
    text-align: center;
  }

  section {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 14px;
  }

  h3 {
    font-family: Apple, sans-serif;
    font-size: 1rem;
  }

  small {
    font-size: 0.75rem;
    line-height: 1.3;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  button {
    padding: 0.25rem 0.75rem;
    font-size: 0.9rem;
  }

  input[type="text"] {
    font-size: 0.8rem;
  }
</style>
