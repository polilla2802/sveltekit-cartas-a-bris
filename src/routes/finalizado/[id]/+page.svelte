<script lang="ts">
  import { page } from "$app/state";
  import { afterNavigate, beforeNavigate } from "$app/navigation";
  import Icon from "@iconify/svelte";
  import FrameFinalized from "#lib/components/frames/FrameFinalized.svelte";
  import Welcome from "#lib/components/messages/Welcome.svelte";
  import { authState } from "#lib/firebase/session.ts";
  import { getAppUser } from "#lib/firebase/appUser.ts";
  import ShareBar from "#lib/components/share/ShareBar.svelte";
  import AccessPanel from "#lib/components/share/AccessPanel.svelte";
  import type { PageData } from "./$types";

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
  const baseUrl: string = page.url.origin;
  let loading = $state(false);

  beforeNavigate(({ shallow, type }) => {
    if (shallow && type === "goto") return;

    loading = true;
  });

  afterNavigate(({ shallow, type }) => {
    if (shallow && type === "goto") return;

    loading = false;
  });

  // El servidor decide el acceso. Si lo negó pero el navegador tiene otra sesión (p. ej. token caducado),
  // el layout está recargando los datos: se muestra "Cargando" en vez del aviso hasta que termine.
  let syncing = $derived(
    data.forbidden &&
      (!$authState.ready || ($authState.user?.uid ?? null) !== data.sessionUid),
  );
  // Vista previa al compartir: la imagen de la carta (antes era el QR).
  let previewImage = $derived(
    data.frameFinalized?.url ?? `${baseUrl}/images/carta-final.png`,
  );

  // Botón "Editar" solo para el autor (el servidor vuelve a comprobarlo al guardar).
  let isOwner = $state(false);
  $effect(() => {
    const uid = $authState.user?.uid;
    const createdBy = data.frameFinalized?.createdBy;
    isOwner = false;
    if (uid && createdBy) {
      getAppUser(uid)
        .then((user) => (isOwner = user?.id === createdBy))
        .catch(() => {});
    }
  });

  // Enlace que se comparte: en una privada, el secreto (el del autor o el ?k= con el que se entró).
  let pageLink = $derived(
    data.frameFinalized
      ? `${baseUrl}/finalizado/${data.frameFinalized.id}`
      : baseUrl,
  );
  let shareKey = $derived(
    data.frameFinalized && !data.frameFinalized.isPublic
      ? (data.frameFinalized.shareToken ?? page.url.searchParams.get("k"))
      : null,
  );
  let keyQuery = $derived(shareKey ? `?k=${encodeURIComponent(shareKey)}` : "");
  let shareNote = $derived(
    !data.frameFinalized || data.frameFinalized.isPublic
      ? null
      : shareKey
        ? "Es un enlace secreto: cualquiera que lo tenga puede verla."
        : "Es privada: el enlace solo funciona para quien ya puede verla, con la sesión iniciada.",
  );
</script>

<svelte:head>
  <title>{data.frameFinalized?.name ?? "Carta"}</title>
  <meta
    name="description"
    content="Una carta personalizada creada en Cartas a Bris."
  />

  <!-- Open Graph / Facebook -->
  <meta property="og:type" content="website" />

  <meta property="og:title" content={data.frameFinalized?.name ?? "Carta"} />

  <meta
    property="og:description"
    content="Una carta personalizada creada en Cartas a Bris."
  />
  <meta property="og:image" content={previewImage} />
  <meta property="og:url" content={page.url.href} />

  <!-- Twitter -->
  <meta name="twitter:card" content="summary_large_image" />

  <meta name="twitter:title" content={data.frameFinalized?.name ?? "Carta"} />

  <meta
    name="twitter:description"
    content="Una carta personalizada creada en Cartas a Bris."
  />
  <meta name="twitter:image" content={previewImage} />
</svelte:head>

<section>
  {#if loading || syncing}
    <p class="mt-4 text-center text-gray-500">Cargando carta...</p>
  {:else if data.forbidden}
    <!-- 🔒 Access Denied View -->
    <p class="mt-4 font-semibold text-center text-red-600">
      No tienes permiso para ver esta carta.
    </p>
    <div class="invalid-container">
      <Icon
        icon="bi:envelope-exclamation"
        color="#2f4858"
        width="100"
        height="100"
        opacity="1"
      />
    </div>
  {:else if data.frameFinalized}
    {#if data.frameFinalized.trackId != null}
      <iframe
        title="Spotify Player"
        style="border-radius:12px;margin-bottom:15px;"
        src="https://open.spotify.com/embed/track/{data.frameFinalized
          .trackId}?utm_source=generator"
        width="100%"
        height="352"
        frameBorder="0"
        allowfullscreen
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        loading="lazy"
      ></iframe>
    {/if}
    <Welcome title={data.frameFinalized.name ?? "Carta"} />
    <div class="page-actions">
      {#if isOwner}
        <a href={`/finalizado/${data.frameFinalized.id}/editar`}>Editar</a>
      {/if}
    </div>
    <div class="frame-single-container">
      <FrameFinalized
        frameFinalized={data.frameFinalized}
        {baseUrl}
        isSingle={true}
        qrCode={data.qrCode}
      />
    </div>
    <ShareBar
      url={`${pageLink}${keyQuery}`}
      title={data.frameFinalized.name ?? "Carta"}
      text={`Te comparto una carta de Cartas a Bris: ${data.frameFinalized.name ?? ""}`}
      downloadHref={`/api/frames/finalized/${data.frameFinalized.id}/image${keyQuery}`}
      qrCode={data.qrCode}
      fileName={`carta-${data.frameFinalized.id}`}
      note={shareNote}
    />
    {#if (data.frameFinalized.extraPageUrls?.length ?? 0) > 0}
      <!-- Cartas de varias páginas: «Descargar imagen» baja la página 1; el resto, aquí. -->
      <div class="page-downloads">
        {#each data.frameFinalized.extraPageUrls ?? [] as _, i (i)}
          <a
            href={`/api/frames/finalized/${data.frameFinalized.id}/image${keyQuery ? `${keyQuery}&` : "?"}page=${i + 2}`}
            download>Descargar página {i + 2}</a
          >
        {/each}
      </div>
    {/if}
    {#if isOwner}
      <AccessPanel
        kind="finalized"
        id={data.frameFinalized.id}
        link={pageLink}
        shareToken={data.frameFinalized.shareToken}
        isPublic={!!data.frameFinalized.isPublic}
      />
    {/if}
  {:else if data.error}
    <p class="mt-4 text-center text-red-500">{data.error}</p>
    <!-- This block should rarely be reached if we handle errors properly in load -->
    <p class="mt-4 text-center text-red-500">
      Hubo un error, intentalo más tarde
    </p>
  {:else}
    <p class="mt-4 text-center text-gray-500">La carta no esta disponible</p>
  {/if}
</section>

<style>
  .page-downloads {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 12px;
    margin-top: 8px;
    font-size: 0.9rem;
  }

  .page-downloads a {
    text-decoration: underline;
  }
</style>
