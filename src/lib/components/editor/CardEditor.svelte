<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { Canvas, FabricObject, IText } from "fabric";
  import { apiFetch, readApiError } from "#lib/api.ts";
  import UserPicker from "#lib/components/forms/UserPicker.svelte";
  import type { FrameDesign, FrameFinalized } from "#lib/types/frame.ts";
  import LayersPanel, {
    type Layer,
    type LayerAction,
  } from "./LayersPanel.svelte";
  import { TEMPLATES } from "./templates.ts";
  import { STICKERS } from "./stickers.ts";
  import {
    deleteDraft,
    listDrafts,
    saveDraft,
    type Draft,
    type EditorState,
  } from "./drafts.ts";

  // Editor de cartas con Fabric.js: diseño de fondo, textos con las fuentes de la app, pegatinas,
  // imágenes propias, plantillas, capas, deshacer/rehacer y borradores. Guarda la carta (POST, o
  // PUT si se está volviendo a editar una) con la imagen exportada y el estado del editor.
  interface Props {
    /** Diseño elegido de antemano (p. ej. desde ?designId= en la URL). */
    designId?: string;
    /** Carta hecha con el editor que se vuelve a abrir (?cardId=). */
    cardId?: string;
    /** uid de Firebase: los borradores se guardan por usuario. */
    uid: string;
    onsaved: (card: FrameFinalized) => void;
  }

  let {
    designId: initialDesignId = "",
    cardId: initialCardId = "",
    uid,
    onsaved,
  }: Props = $props();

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
  /** Lado mayor de las imágenes propias: van dentro del estado del editor como data URL. */
  const MAX_IMAGE_SIDE = 800;
  /** Límite del estado del editor que acepta el servidor (1,5 MB), con margen. */
  const MAX_STATE_CHARS = 1_400_000;
  const HISTORY_LIMIT = 50;
  /** Propiedades propias que se guardan además de las de Fabric. */
  const EXTRA_PROPS = ["layerName", "selectable", "evented"];

  type Tagged = FabricObject & { layerName?: string };

  let fabric: typeof import("fabric") | null = null;
  let canvas: Canvas | null = null;
  let canvasEl: HTMLCanvasElement;
  let wrapper: HTMLDivElement;
  let imageInput: HTMLInputElement;
  let resizeObserver: ResizeObserver | null = null;

  let designs: FrameDesign[] = $state([]);
  let designId = $state(initialDesignId);
  let editingCardId = $state(initialCardId);
  let loadingDesign = $state(false);
  let editorError: string | undefined = $state();

  // Texto seleccionado y sus propiedades (se reflejan en la barra de herramientas).
  let selected: IText | null = $state(null);
  let hasSelection = $state(false);
  let font = $state("Dancing");
  let color = $state("#2f4858");
  let size = $state(64);
  let bold = $state(false);
  let italic = $state(false);
  let align = $state("center");

  let layers: Layer[] = $state([]);
  let showStickers = $state(false);

  // Historial para deshacer y rehacer: instantáneas JSON de los objetos (sin el fondo, que no
  // cambia y ocuparía mucho en memoria).
  let history: string[] = [];
  let historyIndex = $state(-1);
  let historyLength = $state(0);
  let restoring = false;

  // Borradores (localStorage).
  let drafts: Draft[] = $state([]);
  let draftId: string = crypto.randomUUID();
  let draftTimer: ReturnType<typeof setTimeout> | undefined;

  // Datos de la carta.
  let name = $state("");
  let createdForId = $state("");
  let track = $state("");
  let currentTrack: string | null = $state(null);
  let isPublic = $state(false);
  let saving = $state(false);
  let saveError: string | undefined = $state();

  onMount(() => {
    drafts = listDrafts(uid);
    // Fabric solo funciona en el navegador: se carga aquí y no en el servidor.
    (async () => {
      fabric = await import("fabric");
      canvas = new fabric.Canvas(canvasEl, {
        preserveObjectStacking: true,
        backgroundColor: "#ffffff",
      });
      canvas.on("object:modified", snapshot);
      canvas.on("text:editing:exited", snapshot);
      canvas.on("text:changed", refreshLayers);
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
      if (editingCardId) await loadCard(editingCardId);
      else if (designId) await loadDesign(designId);
    })().catch((e) => (editorError = (e as Error).message));
  });

  onDestroy(() => {
    clearTimeout(draftTimer);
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

  /** Vuelve a abrir una carta hecha con el editor: su diseño, sus objetos y sus datos. */
  async function loadCard(id: string) {
    try {
      const response = await apiFetch(`/api/frames/finalized/${id}/editor`);
      if (!response.ok) throw new Error(await readApiError(response));
      const { frameFinalized, editorState } = await response.json();
      designId = frameFinalized.designId;
      name = frameFinalized.name ?? "";
      createdForId = frameFinalized.createdFor ?? "";
      currentTrack = frameFinalized.trackId;
      isPublic = !!frameFinalized.isPublic;
      await loadDesign(designId);
      await loadState(editorState);
    } catch (e) {
      editorError = `No se pudo abrir la carta: ${(e as Error).message}`;
      editingCardId = "";
    }
  }

  /** Coloca los objetos de un estado guardado, escalados si el lienzo tiene otro tamaño. */
  async function loadState(state: EditorState) {
    if (!fabric || !canvas) return;
    const objects = await fabric.util.enlivenObjects<FabricObject>(
      state.objects,
    );
    const scale = canvas.getWidth() / state.width;
    if (Math.abs(scale - 1) > 0.001) {
      for (const object of objects) {
        object.set({
          left: object.left * scale,
          top: object.top * scale,
          scaleX: object.scaleX * scale,
          scaleY: object.scaleY * scale,
        });
        object.setCoords();
      }
    }
    canvas.discardActiveObject();
    canvas.remove(...canvas.getObjects());
    canvas.add(...objects);
    canvas.requestRenderAll();
    resetHistory();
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

  // --- Objetos ---

  function isText(object: FabricObject | undefined | null): object is IText {
    return !!object && object.type === "i-text";
  }

  function labelOf(object: Tagged): string {
    if (object.layerName) return object.layerName;
    if (isText(object)) {
      const text = object.text.replace(/\s+/g, " ").trim();
      return `“${text.length > 24 ? `${text.slice(0, 24)}…` : text}”`;
    }
    return object.type === "image" ? "Imagen" : String(object.type);
  }

  function refreshLayers() {
    if (!canvas) return;
    const active = canvas.getActiveObjects();
    layers = canvas
      .getObjects()
      .map((object, index) => ({
        index,
        label: labelOf(object),
        visible: object.visible,
        locked: !object.selectable,
        active: active.includes(object),
      }))
      .reverse();
  }

  function syncSelection() {
    const active = canvas?.getActiveObject();
    hasSelection = !!active;
    selected = isText(active) ? active : null;
    if (selected) {
      font = String(selected.fontFamily);
      color = String(selected.fill);
      size = Math.round(Number(selected.fontSize));
      bold = selected.fontWeight === "bold";
      italic = selected.fontStyle === "italic";
      align = selected.textAlign;
    }
    refreshLayers();
  }

  /** Añade un objeto centrado, lo selecciona y guarda el paso en el historial. */
  function place(object: FabricObject, name?: string) {
    if (!canvas) return;
    object.set({
      left: object.left || canvas.getWidth() / 2,
      top: object.top || canvas.getHeight() / 2,
      originX: "center",
      originY: "center",
    });
    if (name) (object as Tagged).layerName = name;
    canvas.add(object);
    canvas.setActiveObject(object);
    canvas.requestRenderAll();
    snapshot();
  }

  function addText() {
    if (!fabric || !canvas) return;
    const text = new fabric.IText("Escribe aquí", {
      textAlign: "center",
      fontFamily: font,
      fill: color,
      fontWeight: bold ? "bold" : "normal",
      fontStyle: italic ? "italic" : "normal",
      fontSize: Math.round((size * canvas.getWidth()) / 1000) || size,
    });
    place(text);
    text.enterEditing();
    text.selectAll();
  }

  function addSticker(emoji: string) {
    if (!fabric || !canvas) return;
    place(
      new fabric.Text(emoji, {
        fontSize: Math.round(canvas.getWidth() * 0.12),
        fontFamily: "Arial",
      }),
      `Pegatina ${emoji}`,
    );
  }

  /** Imagen del dispositivo: se reduce y se guarda como data URL (va en el estado del editor). */
  async function addImage(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    imageInput.value = "";
    if (!fabric || !canvas || !file) return;
    editorError = undefined;
    try {
      if (!file.type.startsWith("image/") || file.type === "image/svg+xml")
        throw new Error("elige una imagen JPEG, PNG, GIF o WebP");
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(
        1,
        MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height),
      );
      const small = document.createElement("canvas");
      small.width = Math.round(bitmap.width * scale);
      small.height = Math.round(bitmap.height * scale);
      small
        .getContext("2d")!
        .drawImage(bitmap, 0, 0, small.width, small.height);
      bitmap.close();
      // WebP conserva la transparencia y pesa poco; Safari, que no lo genera, devuelve PNG.
      const image = await fabric.FabricImage.fromURL(
        small.toDataURL("image/webp", 0.85),
      );
      image.scaleToWidth(canvas.getWidth() * 0.4);
      place(image, `Imagen: ${file.name.slice(0, 20)}`);
    } catch (e) {
      editorError = `No se pudo añadir la imagen: ${(e as Error).message}`;
    }
  }

  async function applyTemplate(event: Event) {
    const select = event.currentTarget as HTMLSelectElement;
    const template = TEMPLATES.find((t) => t.id === select.value);
    select.value = "";
    if (!fabric || !canvas || !template) return;
    if (
      canvas.getObjects().length > 0 &&
      !confirm(
        "La plantilla sustituye los textos y pegatinas actuales. ¿Seguir?",
      )
    )
      return;

    const width = canvas.getWidth();
    const height = canvas.getHeight();
    canvas.discardActiveObject();
    canvas.remove(...canvas.getObjects());
    for (const item of template.items) {
      const options = {
        left: item.x * width,
        top: item.y * height,
        originX: "center" as const,
        originY: "center" as const,
        fontSize: Math.round(item.size * width),
        fontFamily: item.font,
        fill: item.color,
        textAlign: item.align,
      };
      const object = item.sticker
        ? new fabric.Text(item.text, options)
        : new fabric.IText(item.text, options);
      if (item.sticker) (object as Tagged).layerName = `Pegatina ${item.text}`;
      canvas.add(object);
    }
    canvas.requestRenderAll();
    snapshot();
  }

  async function applyStyle(changes: Partial<IText>) {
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

  function onLayerAction(index: number, action: LayerAction) {
    if (!canvas) return;
    const object = canvas.getObjects()[index];
    if (!object) return;
    switch (action) {
      case "select":
        canvas.setActiveObject(object);
        break;
      case "forward":
        canvas.bringObjectForward(object);
        break;
      case "backward":
        canvas.sendObjectBackwards(object);
        break;
      case "visible":
        object.set({ visible: !object.visible });
        if (!object.visible) canvas.discardActiveObject();
        break;
      case "lock": {
        const locked = object.selectable;
        object.set({ selectable: !locked, evented: !locked });
        if (locked) canvas.discardActiveObject();
        break;
      }
      case "remove":
        canvas.discardActiveObject();
        canvas.remove(object);
        break;
    }
    canvas.requestRenderAll();
    if (action === "select") syncSelection();
    else snapshot();
  }

  function onKeydown(event: KeyboardEvent) {
    // Supr borra lo seleccionado, salvo mientras se escribe en un texto o en un campo.
    const target = event.target as HTMLElement;
    if (event.key !== "Delete" || target.closest("input, textarea, select"))
      return;
    if (selected?.isEditing) return;
    removeSelected();
  }

  // --- Historial y borradores ---

  function serializeObjects(): Record<string, unknown>[] {
    return (canvas?.getObjects() ?? []).map((object) =>
      object.toObject(EXTRA_PROPS),
    );
  }

  function currentState(): EditorState {
    return {
      version: 1,
      width: canvas?.getWidth() ?? 0,
      height: canvas?.getHeight() ?? 0,
      objects: serializeObjects(),
    };
  }

  function snapshot() {
    if (!canvas || restoring) return;
    refreshLayers();
    const state = JSON.stringify(serializeObjects());
    if (state === history[historyIndex]) return;
    history = history.slice(0, historyIndex + 1);
    history.push(state);
    if (history.length > HISTORY_LIMIT) history.shift();
    historyIndex = history.length - 1;
    historyLength = history.length;
    scheduleDraftSave();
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
    scheduleDraftSave();
  }

  const undo = () => restore(historyIndex - 1);
  const redo = () => restore(historyIndex + 1);

  /** Guarda el borrador un segundo después del último cambio (si hay algo que guardar). */
  function scheduleDraftSave() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      if (!canvas || !designId || canvas.getObjects().length === 0) return;
      saveDraft(uid, {
        id: draftId,
        designId,
        cardId: editingCardId || null,
        form: { name, createdForId, track, isPublic },
        state: currentState(),
        updatedAt: Date.now(),
      });
      drafts = listDrafts(uid);
    }, 1000);
  }

  async function openDraft(draft: Draft) {
    if (
      (canvas?.getObjects().length ?? 0) > 0 &&
      !confirm("Se sustituye lo que hay en el editor. ¿Abrir el borrador?")
    )
      return;
    draftId = draft.id;
    editingCardId = draft.cardId ?? "";
    ({ name, createdForId, track, isPublic } = draft.form);
    designId = draft.designId;
    await loadDesign(designId);
    await loadState(draft.state);
  }

  function removeDraft(draft: Draft) {
    if (!confirm("¿Borrar este borrador?")) return;
    deleteDraft(uid, draft.id);
    drafts = listDrafts(uid);
  }

  const designName = (id: string) =>
    designs.find((d) => d.id === id)?.name ?? `Diseño ${id}`;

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

    // El estado permite volver a editarla. Si es demasiado grande (muchas imágenes propias), se
    // puede guardar igualmente sin él.
    let editorState = JSON.stringify(currentState());
    if (editorState.length > MAX_STATE_CHARS) {
      if (
        !confirm(
          "La carta tiene demasiadas imágenes propias para poder volver a editarla después. ¿Guardarla igualmente?",
        )
      )
        return;
      editorState = "";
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
      form.set("editorState", editorState);
      if (track.trim()) form.set("trackId", track.trim());

      const response = await apiFetch(
        editingCardId
          ? `/api/frames/finalized/${editingCardId}`
          : "/api/frames/finalized",
        { method: editingCardId ? "PUT" : "POST", body: form },
      );
      if (!response.ok) throw new Error(await readApiError(response));
      const { frameFinalized } = await response.json();
      clearTimeout(draftTimer);
      deleteDraft(uid, draftId);
      onsaved(frameFinalized);
    } catch (e) {
      saveError = (e as Error).message;
      saving = false;
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="editor">
  {#if drafts.length > 0}
    <details class="drafts">
      <summary>Borradores ({drafts.length})</summary>
      <ul>
        {#each drafts as draft (draft.id)}
          <li>
            <span>
              <b>{draft.form.name || "Sin nombre"}</b>
              <small
                >{designName(draft.designId)} · {new Date(
                  draft.updatedAt,
                ).toLocaleString("es")}{draft.cardId
                  ? " · cambios de una carta guardada"
                  : ""}</small
              >
            </span>
            <button type="button" onclick={() => openDraft(draft)}>Abrir</button
            >
            <button
              type="button"
              class="danger"
              onclick={() => removeDraft(draft)}>Borrar</button
            >
          </li>
        {/each}
      </ul>
    </details>
  {/if}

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

  <div class="toolbar" role="toolbar" aria-label="Añadir">
    <button type="button" onclick={addText} disabled={!designId}>+ Texto</button
    >
    <select
      onchange={applyTemplate}
      disabled={!designId}
      aria-label="Plantillas"
    >
      <option value="">Plantillas…</option>
      {#each TEMPLATES as template (template.id)}
        <option value={template.id}>{template.label}</option>
      {/each}
    </select>
    <button
      type="button"
      onclick={() => (showStickers = !showStickers)}
      disabled={!designId}
      aria-expanded={showStickers}>Pegatinas</button
    >
    <label class="file-button" class:disabled={!designId}>
      Imagen
      <input
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        bind:this={imageInput}
        onchange={addImage}
        disabled={!designId}
      />
    </label>
  </div>

  {#if showStickers}
    <div class="stickers" role="group" aria-label="Pegatinas">
      {#each STICKERS as emoji (emoji)}
        <button
          type="button"
          onclick={() => addSticker(emoji)}
          aria-label={`Añadir ${emoji}`}>{emoji}</button
        >
      {/each}
    </div>
  {/if}

  <div class="toolbar" role="toolbar" aria-label="Estilo del texto">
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
    <button
      type="button"
      class:active={bold}
      aria-pressed={bold}
      onclick={() => {
        bold = !bold;
        applyStyle({ fontWeight: bold ? "bold" : "normal" });
      }}
      title="Negrita"><b>N</b></button
    >
    <button
      type="button"
      class:active={italic}
      aria-pressed={italic}
      onclick={() => {
        italic = !italic;
        applyStyle({ fontStyle: italic ? "italic" : "normal" });
      }}
      title="Cursiva"><i>K</i></button
    >
    <select
      bind:value={align}
      onchange={() => applyStyle({ textAlign: align as IText["textAlign"] })}
      aria-label="Alineación"
    >
      <option value="left">Izquierda</option>
      <option value="center">Centro</option>
      <option value="right">Derecha</option>
    </select>
  </div>

  <div class="toolbar" role="toolbar" aria-label="Edición">
    <button type="button" onclick={removeSelected} disabled={!hasSelection}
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
    >Doble clic en un texto para editarlo. Arrastra para mover y usa las
    esquinas para girar o cambiar el tamaño. Los cambios se guardan como
    borrador en este navegador.</small
  >
  {#if editorError}
    <p class="text-center text-red-500">{editorError}</p>
  {/if}

  <LayersPanel {layers} onaction={onLayerAction} />

  <form class="wide-form" onsubmit={save}>
    <label>
      Nombre<span class="text-red-500"> *</span>
      <input
        type="text"
        maxlength="255"
        bind:value={name}
        oninput={scheduleDraftSave}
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
        placeholder={currentTrack
          ? `Actual: ${currentTrack}`
          : "Enlace de la canción (opcional)"}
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
        {saving
          ? "Guardando…"
          : editingCardId
            ? "Guardar cambios"
            : "Guardar carta"}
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

  .toolbar button,
  .file-button {
    padding: 0.25rem 0.75rem;
    font-size: 0.9rem;
  }

  .toolbar button.active {
    background-color: #2f4858;
    color: white;
  }

  .toolbar input[type="color"] {
    width: 40px;
    height: 32px;
    padding: 0;
  }

  .file-button {
    border: 1px solid #2f4858;
    border-radius: 999px;
    cursor: pointer;
  }

  .file-button.disabled {
    opacity: 0.5;
    cursor: default;
  }

  .file-button input {
    display: none;
  }

  .stickers {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
    gap: 4px;
    max-width: 520px;
    margin: 0 auto;
  }

  .stickers button {
    font-size: 1.5rem;
    padding: 2px;
    border: none;
    background: none;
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

  .drafts {
    border: 1px solid #2f4858;
    border-radius: 12px;
    padding: 8px 12px;
  }

  .drafts summary {
    cursor: pointer;
    font-family: Apple, sans-serif;
  }

  .drafts ul {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 8px;
  }

  .drafts li {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .drafts li span {
    flex: 1;
    display: flex;
    flex-direction: column;
  }

  .drafts small {
    font-size: 0.75rem;
  }

  .drafts button {
    padding: 0.2rem 0.6rem;
    font-size: 0.85rem;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: center;
  }
</style>
