<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { Canvas, FabricObject, IText } from "fabric";
  import { apiFetch, readApiError } from "#lib/api.ts";
  import UserPicker from "#lib/components/forms/UserPicker.svelte";
  import type { FrameDesign, FrameFinalized } from "#lib/types/frame.ts";

  // Editor de cartas con Fabric.js: el diseño de fondo, textos con las fuentes de la app,
  // deshacer/rehacer, descargar en PNG y guardar como carta (POST /api/frames/finalized).
  interface Props {
    /** Diseño elegido de antemano (p. ej. desde ?designId= en la URL). */
    designId?: string;
    onsaved: (card: FrameFinalized) => void;
  }

  let { designId: initialDesignId = "", onsaved }: Props = $props();

  // Fuentes de app.css (@font-face) y dos genéricas.
  const FONTS = [
    { family: "Dancing", label: "Dancing Script" },
    { family: "Apple", label: "Apple Chancery" },
    { family: "Cursive", label: "Cedarville Cursive" },
    { family: "Garamond", label: "Cormorant Garamond" },
    { family: "Libre", label: "Libre Baskerville" },
    { family: "Nunito", label: "Nunito" },
    { family: "Georgia", label: "Georgia" },
    { family: "Arial", label: "Arial" },
  ];
  /** Lado mayor del lienzo en píxeles reales (calidad de la carta exportada). */
  const MAX_SIDE = 1600;
  const HISTORY_LIMIT = 50;

  let fabric: typeof import("fabric") | null = null;
  let canvas: Canvas | null = null;
  let canvasEl: HTMLCanvasElement;
  let wrapper: HTMLDivElement;
  let resizeObserver: ResizeObserver | null = null;

  let designs: FrameDesign[] = $state([]);
  let designId = $state(initialDesignId);
  let loadingDesign = $state(false);
  let editorError: string | undefined = $state();

  // Texto seleccionado y sus propiedades (se reflejan en la barra de herramientas).
  let selected: IText | null = $state(null);
  let font = $state("Dancing");
  let color = $state("#2f4858");
  let size = $state(64);

  // Historial para deshacer y rehacer: instantáneas JSON de los objetos (sin el fondo, que no
  // cambia y ocuparía mucho en memoria).
  let history: string[] = [];
  let historyIndex = $state(-1);
  let historyLength = $state(0);
  let restoring = false;

  // Datos de la carta.
  let name = $state("");
  let createdForId = $state("");
  let track = $state("");
  let isPublic = $state(false);
  let saving = $state(false);
  let saveError: string | undefined = $state();

  onMount(() => {
    // Fabric solo funciona en el navegador: se carga aquí y no en el servidor.
    (async () => {
      fabric = await import("fabric");
      canvas = new fabric.Canvas(canvasEl, {
        preserveObjectStacking: true,
        backgroundColor: "#ffffff",
      });
      canvas.on("object:modified", snapshot);
      canvas.on("text:editing:exited", snapshot);
      canvas.on("selection:created", syncSelection);
      canvas.on("selection:updated", syncSelection);
      canvas.on("selection:cleared", syncSelection);

      resizeObserver = new ResizeObserver(fitToWrapper);
      resizeObserver.observe(wrapper);

      // Precarga de las fuentes para que el primer texto ya se mida bien.
      await Promise.all(
        FONTS.map((f) =>
          document.fonts.load(`48px "${f.family}"`).catch(() => []),
        ),
      );

      const response = await apiFetch("/api/frames/designs");
      if (response.ok) designs = (await response.json()).frameDesigns;
      if (designId) await loadDesign(designId);
    })().catch((e) => (editorError = (e as Error).message));
  });

  onDestroy(() => {
    resizeObserver?.disconnect();
    canvas?.dispose();
  });

  /** El lienzo trabaja a tamaño real y se muestra escalado al ancho disponible (solo CSS). */
  function fitToWrapper() {
    if (!canvas) return;
    const width = Math.min(wrapper.clientWidth, canvas.getWidth());
    const scale = width / canvas.getWidth();
    canvas.setDimensions(
      { width: `${width}px`, height: `${canvas.getHeight() * scale}px` },
      { cssOnly: true },
    );
  }

  async function loadDesign(id: string) {
    if (!fabric || !canvas || !id) return;
    loadingDesign = true;
    editorError = undefined;
    try {
      // La imagen se pide a nuestro dominio (?inline=1): con una imagen de otro origen sin CORS,
      // el lienzo no se podría exportar.
      const response = await fetch(`/api/frames/designs/${id}/image?inline=1`);
      if (!response.ok) throw new Error(await readApiError(response));
      const objectUrl = URL.createObjectURL(await response.blob());
      try {
        const image = await fabric.FabricImage.fromURL(objectUrl);
        const scale = Math.min(
          1,
          MAX_SIDE / Math.max(image.width, image.height),
        );
        const width = Math.round(image.width * scale);
        const height = Math.round(image.height * scale);
        // La imagen se pinta en un lienzo auxiliar al tamaño final: así el fondo no depende del
        // objectURL (que se libera) y no hace falta escalarlo.
        const element = image.getElement() as HTMLImageElement;
        const offscreen = document.createElement("canvas");
        offscreen.width = width;
        offscreen.height = height;
        offscreen.getContext("2d")!.drawImage(element, 0, 0, width, height);
        const background = new fabric.FabricImage(offscreen, {
          originX: "left",
          originY: "top",
          left: 0,
          top: 0,
          selectable: false,
          evented: false,
        });

        canvas.setDimensions({ width, height });
        canvas.backgroundImage = background;
        fitToWrapper();
        canvas.requestRenderAll();
        resetHistory();
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (e) {
      editorError = `No se pudo cargar el diseño: ${(e as Error).message}`;
    } finally {
      loadingDesign = false;
    }
  }

  function onDesignChange() {
    const hasObjects = (canvas?.getObjects().length ?? 0) > 0;
    if (
      hasObjects &&
      !confirm("Se mantienen los textos, pero cambia el fondo. ¿Seguir?")
    ) {
      return;
    }
    loadDesign(designId);
  }

  function isText(object: FabricObject | undefined | null): object is IText {
    return !!object && object.type === "i-text";
  }

  function syncSelection() {
    const active = canvas?.getActiveObject();
    selected = isText(active) ? active : null;
    if (selected) {
      font = String(selected.fontFamily);
      color = String(selected.fill);
      size = Math.round(Number(selected.fontSize));
    }
  }

  function addText() {
    if (!fabric || !canvas) return;
    const text = new fabric.IText("Escribe aquí", {
      left: canvas.getWidth() / 2,
      top: canvas.getHeight() / 2,
      originX: "center",
      originY: "center",
      textAlign: "center",
      fontFamily: font,
      fill: color,
      fontSize: Math.round((size * canvas.getWidth()) / 1000) || size,
    });
    canvas.add(text);
    canvas.setActiveObject(text);
    text.enterEditing();
    text.selectAll();
    canvas.requestRenderAll();
    snapshot();
  }

  async function applyStyle(changes: {
    fontFamily?: string;
    fill?: string;
    fontSize?: number;
  }) {
    if (!canvas || !selected) return;
    if (changes.fontFamily) {
      await document.fonts.load(`48px "${changes.fontFamily}"`).catch(() => []);
    }
    selected.set(changes);
    selected.setCoords();
    canvas.requestRenderAll();
    snapshot();
  }

  function removeSelected() {
    if (!canvas) return;
    const objects = canvas.getActiveObjects();
    if (objects.length === 0) return;
    canvas.discardActiveObject();
    for (const object of objects) canvas.remove(object);
    canvas.requestRenderAll();
    snapshot();
  }

  function onKeydown(event: KeyboardEvent) {
    // Supr borra el texto seleccionado, salvo mientras se está escribiendo en él o en un campo.
    const target = event.target as HTMLElement;
    if (event.key !== "Delete" || target.closest("input, textarea, select"))
      return;
    if (selected?.isEditing) return;
    removeSelected();
  }

  // --- Historial ---

  function snapshot() {
    if (!canvas || restoring) return;
    const state = JSON.stringify(
      canvas.getObjects().map((object) => object.toObject()),
    );
    if (state === history[historyIndex]) return;
    history = history.slice(0, historyIndex + 1);
    history.push(state);
    if (history.length > HISTORY_LIMIT) history.shift();
    historyIndex = history.length - 1;
    historyLength = history.length;
  }

  function resetHistory() {
    history = [];
    historyIndex = -1;
    snapshot();
  }

  async function restore(index: number) {
    if (!fabric || !canvas || index < 0 || index >= history.length) return;
    restoring = true;
    try {
      const objects = await fabric.util.enlivenObjects<FabricObject>(
        JSON.parse(history[index]),
      );
      canvas.discardActiveObject();
      canvas.remove(...canvas.getObjects());
      canvas.add(...objects);
      canvas.requestRenderAll();
      historyIndex = index;
      syncSelection();
    } finally {
      restoring = false;
    }
  }

  const undo = () => restore(historyIndex - 1);
  const redo = () => restore(historyIndex + 1);

  // --- Exportar y guardar ---

  function exportDataUrl(format: "png" | "jpeg"): string {
    if (!canvas) throw new Error("El editor no está listo");
    canvas.discardActiveObject();
    canvas.requestRenderAll();
    return canvas.toDataURL({ format, quality: 0.92, multiplier: 1 });
  }

  function downloadPng() {
    const link = document.createElement("a");
    link.href = exportDataUrl("png");
    link.download = `${name.trim() || "carta"}.png`;
    link.click();
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    saveError = undefined;
    if (!canvas?.backgroundImage) {
      saveError = "Elige un diseño de fondo";
      return;
    }

    saving = true;
    try {
      // JPEG: pesa mucho menos que PNG y las subidas a Vercel no pueden pasar de 4,5 MB.
      const blob = await (await fetch(exportDataUrl("jpeg"))).blob();
      const form = new FormData();
      form.set("file", new File([blob], "carta.jpg", { type: "image/jpeg" }));
      form.set("name", name.trim());
      form.set("designId", designId);
      form.set("createdForId", createdForId);
      form.set("isPublic", String(isPublic));
      if (track.trim()) form.set("trackId", track.trim());

      const response = await apiFetch("/api/frames/finalized", {
        method: "POST",
        body: form,
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const { frameFinalized } = await response.json();
      onsaved(frameFinalized);
    } catch (e) {
      saveError = (e as Error).message;
      saving = false;
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="editor">
  <label class="design-picker">
    Diseño de fondo<span class="text-red-500"> *</span>
    <select bind:value={designId} onchange={onDesignChange} required>
      <option value="" disabled>Elige el diseño</option>
      {#each designs as design (design.id)}
        <option value={design.id}
          >{design.name ?? `Diseño ${design.id}`}{design.isPublic
            ? ""
            : " (privado)"}</option
        >
      {/each}
    </select>
  </label>

  <div class="toolbar" role="toolbar" aria-label="Herramientas del editor">
    <button type="button" onclick={addText} disabled={!designId}>+ Texto</button
    >
    <select
      bind:value={font}
      onchange={() => applyStyle({ fontFamily: font })}
      aria-label="Fuente"
    >
      {#each FONTS as f (f.family)}
        <option value={f.family} style={`font-family: "${f.family}"`}
          >{f.label}</option
        >
      {/each}
    </select>
    <input
      type="color"
      bind:value={color}
      onchange={() => applyStyle({ fill: color })}
      aria-label="Color del texto"
    />
    <label class="size">
      <span>Tamaño</span>
      <input
        type="range"
        min="12"
        max="240"
        bind:value={size}
        onchange={() => applyStyle({ fontSize: size })}
        aria-label="Tamaño del texto"
      />
    </label>
    <button type="button" onclick={removeSelected} disabled={!selected}
      >Borrar</button
    >
    <button type="button" onclick={undo} disabled={historyIndex <= 0}
      >Deshacer</button
    >
    <button
      type="button"
      onclick={redo}
      disabled={historyIndex >= historyLength - 1}>Rehacer</button
    >
  </div>

  <div class="canvas-wrapper" bind:this={wrapper}>
    <canvas bind:this={canvasEl}></canvas>
    {#if !designId}
      <p class="placeholder">Elige un diseño para empezar</p>
    {:else if loadingDesign}
      <p class="placeholder">Cargando diseño…</p>
    {/if}
  </div>
  <small class="hint"
    >Doble clic en un texto para editarlo. Arrastra para moverlo y usa las
    esquinas para girarlo o cambiar su tamaño.</small
  >
  {#if editorError}
    <p class="text-center text-red-500">{editorError}</p>
  {/if}

  <form class="wide-form" onsubmit={save}>
    <label>
      Nombre<span class="text-red-500"> *</span>
      <input
        type="text"
        maxlength="255"
        bind:value={name}
        required
        placeholder="Ej. Feliz aniversario"
      />
    </label>

    <UserPicker bind:value={createdForId} label="Para" required />

    <label>
      Canción de Spotify
      <input
        type="text"
        bind:value={track}
        placeholder="Enlace de la canción (opcional)"
      />
    </label>

    <label class="checkbox">
      <input type="checkbox" bind:checked={isPublic} />
      Pública (aparece en la galería)
    </label>

    <div class="actions">
      <button
        type="button"
        onclick={downloadPng}
        disabled={!designId || loadingDesign}>Descargar PNG</button
      >
      <button
        class="form-btn"
        type="submit"
        disabled={saving || !designId || loadingDesign}
      >
        {saving ? "Guardando…" : "Guardar carta"}
      </button>
    </div>
    {#if saveError}
      <p class="text-center text-red-500">{saveError}</p>
    {/if}
  </form>
</div>

<style>
  .editor {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 0 auto;
    max-width: 900px;
  }

  .design-picker {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-width: 420px;
    width: 100%;
    margin: 0 auto;
  }

  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  .toolbar button {
    padding: 0.25rem 0.75rem;
    font-size: 0.9rem;
  }

  .toolbar input[type="color"] {
    width: 40px;
    height: 32px;
    padding: 0;
  }

  .size {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.85rem;
  }

  .canvas-wrapper {
    position: relative;
    width: 100%;
    display: flex;
    justify-content: center;
    min-height: 200px;
    border: 1px dashed #2f4858;
    border-radius: 8px;
    overflow: hidden;
  }

  .placeholder {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #6b7280;
    pointer-events: none;
  }

  .hint {
    font-size: 0.75rem;
    text-align: center;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: center;
  }
</style>
