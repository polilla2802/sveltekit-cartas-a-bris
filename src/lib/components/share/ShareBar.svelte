<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "@iconify/svelte";

  // Botones para compartir una carta o un diseño: menú nativo del móvil (Web Share API),
  // redes, copiar el enlace y descargar la imagen y el QR.
  interface Props {
    /** Enlace a la página que se comparte. */
    url: string;
    title: string;
    /** Texto que acompaña al enlace (por defecto, el título). */
    text?: string;
    /** Endpoint que descarga la imagen (`/api/frames/.../image`). */
    downloadHref?: string | null;
    /** QR en data URL. */
    qrCode?: string | null;
    /** Nombre del archivo del QR, sin extensión. */
    fileName?: string;
    /** Privada: el enlace solo funciona para quien ya tiene acceso. */
    isPrivate?: boolean;
  }

  let {
    url,
    title,
    text,
    downloadHref = null,
    qrCode = null,
    fileName = "carta",
    isPrivate = false,
  }: Props = $props();

  let canShare = $state(false);
  let copied = $state(false);

  onMount(() => {
    canShare = typeof navigator.share === "function";
  });

  let message = $derived(text ?? title);
  let networks = $derived([
    {
      name: "WhatsApp",
      icon: "bi:whatsapp",
      href: `https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`,
    },
    {
      name: "Telegram",
      icon: "bi:telegram",
      href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(message)}`,
    },
    {
      name: "Facebook",
      icon: "bi:facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    },
    {
      name: "X",
      icon: "bi:twitter-x",
      href: `https://x.com/intent/post?text=${encodeURIComponent(message)}&url=${encodeURIComponent(url)}`,
    },
  ]);

  async function shareNative() {
    try {
      // Sin esperas antes de share(): Safari exige que se llame dentro del clic.
      await navigator.share({ title, text: message, url });
    } catch (err) {
      if ((err as Error).name !== "AbortError") await copyLink();
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      window.prompt("Copia el enlace:", url);
    }
  }
</script>

<div class="share-bar">
  <p class="share-title">Compartir</p>

  <div class="share-buttons">
    {#if canShare}
      <button type="button" class="share-btn" onclick={shareNative}>
        <Icon icon="bi:share" width="20" height="20" />
        <span>Compartir</span>
      </button>
    {/if}

    {#each networks as network (network.name)}
      <a
        class="share-btn"
        href={network.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Compartir en ${network.name}`}
        title={network.name}
      >
        <Icon icon={network.icon} width="20" height="20" />
        <span>{network.name}</span>
      </a>
    {/each}

    <button type="button" class="share-btn" onclick={copyLink}>
      <Icon
        icon={copied ? "bi:check2" : "bi:link-45deg"}
        width="20"
        height="20"
      />
      <span>{copied ? "¡Copiado!" : "Copiar enlace"}</span>
    </button>
  </div>

  <div class="share-buttons">
    {#if downloadHref}
      <a class="share-btn" href={downloadHref} download>
        <Icon icon="bi:download" width="20" height="20" />
        <span>Descargar imagen</span>
      </a>
    {/if}
    {#if qrCode}
      <a class="share-btn" href={qrCode} download={`qr-${fileName}.png`}>
        <Icon icon="bi:qr-code" width="20" height="20" />
        <span>Descargar QR</span>
      </a>
    {/if}
  </div>

  {#if isPrivate}
    <small class="share-note">
      Es privada: el enlace solo funciona para quien ya puede verla, con la
      sesión iniciada.
    </small>
  {/if}
</div>

<style>
  .share-bar {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    margin: 16px auto;
    max-width: 520px;
  }

  .share-title {
    font-family: Apple, sans-serif;
    font-size: 1.1rem;
  }

  .share-buttons {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }

  .share-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0.35rem 0.8rem;
    border: 1px solid #2f4858;
    border-radius: 999px;
    background: white;
    color: #2f4858;
    font-size: 0.9rem;
    text-decoration: none;
    cursor: pointer;
  }

  .share-btn:hover {
    background-color: #2f4858;
    color: white;
  }

  .share-note {
    font-size: 0.75rem;
    text-align: center;
  }
</style>
