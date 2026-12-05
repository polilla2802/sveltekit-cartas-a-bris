<script lang="ts">
  import { page } from "$app/state";
  import { afterNavigate, beforeNavigate } from "$app/navigation";
  import Icon from "@iconify/svelte";
  import FrameDesign from "#lib/components/frames/FrameDesign.svelte";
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
  // Vista previa al compartir: la imagen de la diseño (antes era el QR).
  let previewImage = $derived(
    data.frameDesign?.url ?? `${baseUrl}/images/carta-final.png`,
  );

  // Botón "Editar" solo para el autor (el servidor vuelve a comprobarlo al guardar).
  let isOwner = $state(false);
  $effect(() => {
    const uid = $authState.user?.uid;
    const createdBy = data.frameDesign?.createdBy;
    isOwner = false;
    if (uid && createdBy) {
      getAppUser(uid)
        .then((user) => (isOwner = user?.id === createdBy))
        .catch(() => {});
    }
  });

  // Enlace que se comparte: en una privado, el secreto (el del autor o el ?k= con el que se entró).
  let pageLink = $derived(
    data.frameDesign ? `${baseUrl}/diseños/${data.frameDesign.id}` : baseUrl,
  );
  let shareKey = $derived(
    data.frameDesign && !data.frameDesign.isPublic
      ? (data.frameDesign.shareToken ?? page.url.searchParams.get("k"))
      : null,
  );
  let keyQuery = $derived(shareKey ? `?k=${encodeURIComponent(shareKey)}` : "");
  let shareNote = $derived(
    !data.frameDesign || data.frameDesign.isPublic
      ? null
      : shareKey
        ? "Es un enlace secreto: cualquiera que lo tenga puede verlo."
        : "Es privado: el enlace solo funciona para quien ya puede verlo, con la sesión iniciada.",
  );

  // Atribución de la imagen si viene de otra web (p. ej. Pixabay): "Imagen de <autor> en pixabay.com".
  let sourceSite = $derived.by(() => {
    const sourceUrl = data.frameDesign?.sourceUrl;
    if (!sourceUrl) return null;
    try {
      return new URL(sourceUrl).hostname.replace(/^www\./, "");
    } catch {
      return null;
    }
  });
</script>

<svelte:head>
  <title>{data.frameDesign?.name ?? "Diseño"}</title>
  <meta
    name="description"
    content="Un diseño personalizado creado en Cartas a Bris."
  />

  <!-- Open Graph / Facebook -->
  <meta property="og:type" content="website" />

  <meta property="og:title" content={data.frameDesign?.name ?? "Diseño"} />

  <meta
    property="og:description"
    content="Un diseño personalizado creado en Cartas a Bris."
  />
  <meta property="og:image" content={previewImage} />
  <meta property="og:url" content={page.url.href} />

  <!-- Twitter -->
  <meta name="twitter:card" content="summary_large_image" />

  <meta name="twitter:title" content={data.frameDesign?.name ?? "Diseño"} />

  <meta
    name="twitter:description"
    content="Un diseño personalizado creado en Cartas a Bris."
  />
  <meta name="twitter:image" content={previewImage} />
</svelte:head>

<section>
  {#if loading || syncing}
    <p class="mt-4 text-center text-gray-500">Cargando diseño...</p>
  {:else if data.forbidden}
    <!-- 🔒 Access Denied View -->
    <p class="mt-4 font-semibold text-center text-red-600">
      No tienes permiso para ver este diseño.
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
  {:else if data.frameDesign}
    <Welcome title={data.frameDesign.name ?? "Diseño"} />
    <div class="page-actions">
      {#if $authState.user}
        <a href={`/mis-cartas/escribir?designId=${data.frameDesign.id}`}
          >Escribir carta</a
        >
        <a href={`/mis-cartas/editor?designId=${data.frameDesign.id}`}
          >Crear carta en el editor</a
        >
        <a href={`/mis-cartas/nueva?designId=${data.frameDesign.id}`}
          >Subir carta con este diseño</a
        >
      {/if}
      {#if isOwner}
        <a href={`/diseños/${data.frameDesign.id}/editar`}>Editar</a>
      {/if}
    </div>
    <div class="frame-single-container">
      <FrameDesign
        frameDesign={data.frameDesign}
        {baseUrl}
        isSingle={true}
        qrCode={data.qrCode}
      />
    </div>
    {#if sourceSite && data.frameDesign.sourceUrl}
      <p class="image-credit">
        Imagen{data.frameDesign.sourceCredit
          ? ` de ${data.frameDesign.sourceCredit}`
          : ""} en
        <a
          href={data.frameDesign.sourceUrl}
          target="_blank"
          rel="noopener noreferrer nofollow">{sourceSite}</a
        >
      </p>
    {/if}
    <ShareBar
      url={`${pageLink}${keyQuery}`}
      title={data.frameDesign.name ?? "Diseño"}
      text={`Mira este diseño en Cartas a Bris: ${data.frameDesign.name ?? ""}`}
      downloadHref={`/api/frames/designs/${data.frameDesign.id}/image${keyQuery}`}
      qrCode={data.qrCode}
      fileName={`diseno-${data.frameDesign.id}`}
      note={shareNote}
    />
    {#if isOwner}
      <AccessPanel
        kind="designs"
        id={data.frameDesign.id}
        link={pageLink}
        shareToken={data.frameDesign.shareToken}
        isPublic={!!data.frameDesign.isPublic}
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
  .image-credit {
    margin-top: 8px;
    text-align: center;
    font-size: 0.8rem;
  }

  .image-credit a {
    text-decoration: underline;
  }
</style>
