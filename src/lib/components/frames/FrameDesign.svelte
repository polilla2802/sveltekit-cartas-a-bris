<script lang="ts">
  import type { FrameDesign } from "#lib/types/frame.ts";
  import { formatToEST } from "#utils/getESTTime.ts";
  import { isNew } from "#utils/isNew.ts";
  interface Props {
    frameDesign: FrameDesign;
    baseUrl: string;
    isSingle?: boolean;
    qrCode: string | null;
  }

  let { frameDesign, baseUrl, isSingle = false, qrCode }: Props = $props();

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
      {#if isNew(frameDesign.createdAt)}
        <img
          class="absolute new-logo-single"
          src={"/images/new-styled.png"}
          alt="new"
          loading="lazy"
        />
      {/if}

      <!-- Formato estándar: el diseño se ve en 9:16 a sangre, como quedará en la carta. -->
      <a href={frameDesign.url} class="frame-link"
        ><img
          class="w-full aspect-[9/16] object-cover"
          src={frameDesign.url}
          alt="Frame"
          loading="lazy"
        /></a
      >
    </div>
  {:else}
    <a
      class="relative flex flex-col justify-end letter"
      onclick={playSound}
      href={baseUrl + "/diseños/" + frameDesign.id}
    >
      {#if isNew(frameDesign.createdAt)}
        <img
          class="absolute new-logo"
          src={"/images/new-styled.png"}
          alt="new"
          loading="lazy"
        />
      {/if}

      <div class="absolute bottom-0 half-image-vertical">
        <img
          class="w-full aspect-[9/16] object-cover"
          src={frameDesign.url}
          alt="Design"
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
  <b class="mb-3 text-center"><i>"{frameDesign.name}"</i></b>
  {#if frameDesign.user}
    <p class="text-center">Autor: <b>{frameDesign.user.userName}</b></p>
  {:else}
    <div>
      <p class="text-center">Autor: <b>Desconocido</b></p>
    </div>
  {/if}
  {#if frameDesign.frame_types}
    <p class="text-center">
      Tipo de Diseño: <b>{frameDesign.frame_types.type}</b>
    </p>
  {/if}
  <b>{formatToEST(frameDesign.createdAt)}</b>
</div>
{#if isSingle}
  {#if qrCode !== null && qrCode !== ""}
    <div class="qr-container">
      <img src={qrCode} alt="Código QR con el enlace a esta página" />
    </div>
  {/if}
{/if}

<style>
  .half-image-vertical {
    height: 160%; /* Adjust as needed */
    width: 100%;
    overflow: hidden;
    transition: 0.3s all ease-in-out;
  }

  .half-image-vertical:hover {
    bottom: 70px;
  }

  @media only screen and (max-width: 768px) {
    .half-image-vertical:hover {
      bottom: 50px;
    }
  }
</style>
