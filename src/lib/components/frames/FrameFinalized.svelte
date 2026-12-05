<script lang="ts">
  import type { FrameFinalized } from "#lib/types/frame.ts";
  import { formatToEST } from "#utils/getESTTime.ts";
  import { isNew } from "#utils/isNew.ts";
  interface Props {
    frameFinalized: FrameFinalized;
    baseUrl: string;
    isSingle?: boolean;
    qrCode: string | null;
  }

  let { frameFinalized, baseUrl, isSingle = false, qrCode }: Props = $props();
  const pageCount = $derived(1 + (frameFinalized.extraPageUrls?.length ?? 0));

  let audio: HTMLAudioElement;

  function playSound(): void {
    audio = new Audio("/sounds/page-4.mp3");

    if (audio) {
      audio.currentTime = 0; // Reset audio to start
      audio.play();
    }
  }
</script>

<!-- Map frames to display images -->
<div
  class="relative flex flex-col items-center mt-16 md:mt-20 lg:mt-16 xl:mt-24 2xl:mt-32"
>
  {#if isSingle}
    <div class="relative w-full xs:w-2/4 md:w-3/4 lg:w-2/4">
      <!-- Check if the frame is new and conditionally render "Nuevo!" -->
      {#if isNew(frameFinalized.createdAt)}
        <img
          class="absolute new-logo-single"
          src={"/images/new-styled.png"}
          alt="new"
          loading="lazy"
        />
      {/if}

      <a href={frameFinalized.url} class="frame-link"
        ><img
          class="w-full h-auto"
          src={frameFinalized.url}
          alt={pageCount > 1 ? `Página 1 de ${pageCount}` : "Frame"}
          loading="lazy"
        /></a
      >
      <!-- Cartas de varias páginas: el resto de páginas, debajo. -->
      {#each frameFinalized.extraPageUrls ?? [] as pageUrl, i (pageUrl)}
        <a href={pageUrl} class="frame-link extra-page"
          ><img
            class="w-full h-auto"
            src={pageUrl}
            alt={`Página ${i + 2} de ${pageCount}`}
            loading="lazy"
          /></a
        >
      {/each}
    </div>
  {:else}
    <a
      class="relative flex flex-col justify-end letter"
      onclick={playSound}
      href={baseUrl + "/finalizado/" + frameFinalized.id}
    >
      {#if isNew(frameFinalized.createdAt)}
        <img
          class="absolute new-logo"
          src={"/images/new-styled.png"}
          alt="new"
          loading="lazy"
        />
      {/if}
      <div class="absolute bottom-0 half-image-vertical">
        <!-- 9:16 como el formato estándar, para que todas las cartas se vean iguales en las listas. -->
        <img
          class="w-full aspect-[9/16] object-cover"
          src={frameFinalized.url}
          alt="Frame"
          loading="lazy"
        />
      </div>

      <img
        class="relative w-full h-auto"
        src="/images/carta-final.png"
        alt="Carta"
        loading="lazy"
      />
    </a>
  {/if}
  <p class="mt-2 text-center">Nombre:</p>
  <b class="mb-3 text-center"><i>"{frameFinalized.name}"</i></b>
  {#if frameFinalized.userCreator}
    <p class="text-center">
      Autor: <b>{frameFinalized.userCreator.userName}</b>
    </p>
  {:else}
    <div>
      <p class="text-center">Autor: <b>Desconocido</b></p>
    </div>
  {/if}
  {#if frameFinalized.userFor}
    <p class="text-center">Para: <b>{frameFinalized.userFor.userName}</b></p>
  {/if}
  {#if frameFinalized.frame_designs}
    <p class="text-center">
      Diseño: <a
        href={baseUrl + "/diseños/" + frameFinalized.frame_designs.id}
        class="text-blue-500 underline">{frameFinalized.frame_designs.name}</a
      >
    </p>
  {/if}
  <b>{formatToEST(frameFinalized.createdAt)}</b>
</div>
{#if isSingle}
  {#if qrCode !== null && qrCode !== ""}
    <div class="qr-container">
      <img src={qrCode} alt="Código QR con el enlace a esta página" />
    </div>
  {/if}
{/if}

<style>
  .extra-page {
    display: block;
    margin-top: 16px;
  }
</style>
