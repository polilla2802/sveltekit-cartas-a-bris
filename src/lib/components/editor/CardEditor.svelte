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
  import {
    AREA,
    CARTA_HEIGHT,
    CARTA_WIDTH,
    CONTRASTE_MINIMO,
    FECHA,
    JPEG_QUALITY,
    OVERLAY_MAX,
    OVERLAY_MIN,
    TEMA_POR_DEFECTO,
    TEXTO_SOMBRA,
    formatoFecha,
    nombreArchivo,
    slug,
  } from "#lib/carta/formato.ts";
  import {
    cargarFondo,
    cargarFuentes,
    contraste,
    pintarFondo,
    type FondoOpciones,
  } from "#lib/carta/render.ts";

  // Editor de cartas con Fabric.js en el formato estándar (docs/formato-cartas.md): lienzo de
  // 1080 × 1920 con el diseño a sangre, overlay, guías del área útil, textos en DM Sans o Lora con
  // sombra, pegatinas, imágenes propias, plantillas, capas, deshacer/rehacer y borradores. Guarda la
  // carta (POST, o PUT si se está volviendo a editar una) con la imagen exportada y el estado del editor.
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

  // Fuentes del formato (app.css). Un texto de una carta antigua con otra fuente la conserva.
  const FONTS = [
    { family: "DM Sans", label: "DM Sans" },
    { family: "Lora", label: "Lora (títulos)" },
  ];
  /** Ancho máximo del lienzo en pantalla: así la carta entera (9:16) cabe sin hacer scroll. */
  const MAX_DISPLAY_WIDTH = 480;
  /** Zona donde pueden ir los textos: el área útil y, abajo, hasta la línea de la fecha. */
  const TEXT_ZONE = {
    left: AREA.x,
    top: AREA.y,
    right: AREA.x + AREA.width,
    bottom: CARTA_HEIGHT - FECHA.bottom,
  };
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
  let stage: HTMLDivElement;
  /** Imagen del diseño y el fondo ya pintado (imagen + overlay), para el contraste. */
  let designImage: ImageBitmap | null = null;
  let backgroundCanvas: HTMLCanvasElement | null = null;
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
  let font = $state("DM Sans");
  let color = $state("#ffffff");
  let size = $state(48);
  let bold = $state(false);
  let italic = $state(false);
  let align = $state("center");

  let layers: Layer[] = $state([]);
  let showStickers = $state(false);
  let showGuides = $state(true);

  // Fondo: ajuste de la imagen y overlay (van en el estado del editor).
  let ajuste: FondoOpciones["ajuste"] = $state("cover");
  let relleno = $state(TEMA_POR_DEFECTO.fondoRelleno);
  let overlayColor = $state(TEMA_POR_DEFECTO.overlayColor);
  let overlayOpacidad = $state(TEMA_POR_DEFECTO.overlayOpacidad);
  let sinOverlay = $state(false);
  let lowContrast: { label: string; ratio: number }[] = $state([]);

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
        width: CARTA_WIDTH,
        height: CARTA_HEIGHT,
      });
      canvas.on("object:moving", ({ target }) => keepInside(target));
      canvas.on("object:scaling", ({ target }) => keepInside(target));
      canvas.on("object:rotating", ({ target }) => keepInside(target));
      canvas.on("object:modified", snapshot);
      canvas.on("text:editing:exited", snapshot);
      canvas.on("text:changed", ({ target }) => {
        keepInside(target);
        refreshLayers();
      });
      canvas.on("selection:created", syncSelection);
      canvas.on("selection:updated", syncSelection);
      canvas.on("selection:cleared", syncSelection);

      resizeObserver = new ResizeObserver(fitToWrapper);
      resizeObserver.observe(wrapper);

      fitToWrapper();
      // Precarga de las fuentes para que el primer texto ya se mida bien.
      await cargarFuentes();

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

  /** El lienzo trabaja a tamaño real (1080 × 1920) y se muestra escalado (solo CSS). */
  function fitToWrapper() {
    if (!canvas) return;
    const width = Math.min(wrapper.clientWidth, MAX_DISPLAY_WIDTH);
    const height = (width * CARTA_HEIGHT) / CARTA_WIDTH;
    canvas.setDimensions(
      { width: `${width}px`, height: `${height}px` },
      { cssOnly: true },
    );
    stage.style.width = `${width}px`;
    stage.style.height = `${height}px`;
  }

  function fondoOpciones(): FondoOpciones {
    return {
      ajuste,
      relleno,
      overlayColor,
      overlayOpacidad: sinOverlay ? 0 : overlayOpacidad,
    };
  }

  /** Pinta el fondo (diseño a sangre o entero + overlay) en un lienzo auxiliar y lo pone de fondo. */
  function applyBackground() {
    if (!fabric || !canvas) return;
    const offscreen = document.createElement("canvas");
    offscreen.width = CARTA_WIDTH;
    offscreen.height = CARTA_HEIGHT;
    pintarFondo(offscreen.getContext("2d")!, designImage, fondoOpciones());
    backgroundCanvas = offscreen;
    canvas.backgroundImage = new fabric.FabricImage(offscreen, {
      originX: "left",
      originY: "top",
      left: 0,
      top: 0,
      selectable: false,
      evented: false,
    });
    canvas.requestRenderAll();
    checkContrast();
  }

  function onBackgroundChange() {
    applyBackground();
    scheduleDraftSave();
  }

  /** Los textos no pueden salir del área útil (ni bajar de la línea de la fecha). */
  function keepInside(object: FabricObject | undefined) {
    if (!object || !isText(object)) return;
    object.setCoords();
    let box = object.getBoundingRect();
    const maxWidth = TEXT_ZONE.right - TEXT_ZONE.left;
    const maxHeight = TEXT_ZONE.bottom - TEXT_ZONE.top;
    if (box.width > maxWidth || box.height > maxHeight) {
      const factor = Math.min(maxWidth / box.width, maxHeight / box.height);
      object.set({
        scaleX: object.scaleX * factor,
        scaleY: object.scaleY * factor,
      });
      object.setCoords();
      box = object.getBoundingRect();
    }
    let dx = 0;
    let dy = 0;
    if (box.left < TEXT_ZONE.left) dx = TEXT_ZONE.left - box.left;
    else if (box.left + box.width > TEXT_ZONE.right)
      dx = TEXT_ZONE.right - box.left - box.width;
    if (box.top < TEXT_ZONE.top) dy = TEXT_ZONE.top - box.top;
    else if (box.top + box.height > TEXT_ZONE.bottom)
      dy = TEXT_ZONE.bottom - box.top - box.height;
    if (dx || dy) {
      object.set({ left: object.left + dx, top: object.top + dy });
      object.setCoords();
    }
  }

  /** Contraste de cada texto con el fondo que tiene detrás (WCAG AA: 4,5:1). */
  function checkContrast() {
    if (!canvas || !backgroundCanvas) return;
    const result: { label: string; ratio: number }[] = [];
    for (const object of canvas.getObjects()) {
      if (!isText(object) || !object.visible) continue;
      const fill = String(object.fill);
      if (!/^#[0-9a-f]{6}$/i.test(fill)) continue;
      const box = object.getBoundingRect();
      const x = Math.max(0, Math.floor(box.left));
      const y = Math.max(0, Math.floor(box.top));
      const zona = {
        x,
        y,
        width: Math.max(1, Math.min(CARTA_WIDTH - x, Math.ceil(box.width))),
        height: Math.max(1, Math.min(CARTA_HEIGHT - y, Math.ceil(box.height))),
      };
      const ratio = contraste(backgroundCanvas, fill, zona);
      if (ratio < CONTRASTE_MINIMO)
        result.push({ label: labelOf(object), ratio });
    }
    lowContrast = result;
  }

  async function loadDesign(id: string) {
    if (!fabric || !canvas || !id) return;
    loadingDesign = true;
    editorError = undefined;
    try {
      // La imagen se pide a nuestro dominio (?inline=1): con una imagen de otro origen sin CORS,
      // el lienzo no se podría exportar.
      designImage = await cargarFondo(id);
      applyBackground();
      resetHistory();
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

  /**
   * Coloca los objetos de un estado guardado. Los de cartas o borradores anteriores al formato
   * (lienzo de otro tamaño) se escalan al ancho de 1080 y los textos se meten en el área útil.
   */
  async function loadState(state: EditorState) {
    if (!fabric || !canvas) return;
    const objects = await fabric.util.enlivenObjects<FabricObject>(
      state.objects,
    );
    const scale = CARTA_WIDTH / state.width;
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
    if (state.fondo) {
      ({ ajuste, relleno, overlayColor } = state.fondo);
      sinOverlay = state.fondo.overlayOpacidad === 0;
      overlayOpacidad = sinOverlay
        ? TEMA_POR_DEFECTO.overlayOpacidad
        : state.fondo.overlayOpacidad;
      applyBackground();
    }
    canvas.discardActiveObject();
    canvas.remove(...canvas.getObjects());
    canvas.add(...objects);
    for (const object of objects) keepInside(object);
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

  /** Sombra del formato: `0 2px 8px rgba(0,0,0,.35)`. */
  function textShadow() {
    return new fabric!.Shadow({
      color: TEXTO_SOMBRA.color,
      blur: TEXTO_SOMBRA.blur,
      offsetX: TEXTO_SOMBRA.offsetX,
      offsetY: TEXTO_SOMBRA.offsetY,
    });
  }

  function addText() {
    if (!fabric || !canvas) return;
    const text = new fabric.IText("Escribe aquí", {
      textAlign: "center",
      fontFamily: font,
      fill: color,
      fontWeight: bold ? "bold" : "normal",
      fontStyle: italic ? "italic" : "normal",
      fontSize: size,
      lineHeight: 1.35,
      shadow: textShadow(),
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

    await cargarFuentes();
    canvas.discardActiveObject();
    canvas.remove(...canvas.getObjects());
    for (const item of template.items) {
      const options = {
        left: item.left,
        top: item.top,
        originX: item.originX ?? ("center" as const),
        originY: item.originY ?? ("center" as const),
        fontSize: item.size,
        fontFamily: item.sticker ? "Arial" : item.font,
        fontWeight: item.weight ?? 400,
        lineHeight: item.lineHeight ?? 1.35,
        fill: item.color ?? "#ffffff",
        textAlign: item.align ?? "center",
        ...(item.sticker ? {} : { shadow: textShadow() }),
      };
      const text = item.text.replace(
        "{fecha}",
        formatoFecha(new Date().toISOString().slice(0, 10)),
      );
      const object = item.sticker
        ? new fabric.Text(text, options)
        : new fabric.IText(text, options);
      if (item.sticker) (object as Tagged).layerName = `Pegatina ${item.text}`;
      canvas.add(object);
      keepInside(object);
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
    keepInside(selected);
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
      width: CARTA_WIDTH,
      height: CARTA_HEIGHT,
      fondo: fondoOpciones(),
      objects: serializeObjects(),
    };
  }

  function snapshot() {
    if (!canvas || restoring) return;
    refreshLayers();
    checkContrast();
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
      checkContrast();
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
    // El lienzo ya mide 1080 × 1920: se exporta a tamaño real aunque se vea más pequeño.
    return canvas.toDataURL({ format, quality: JPEG_QUALITY, multiplier: 1 });
  }

  function downloadPng() {
    const link = document.createElement("a");
    link.href = exportDataUrl("png");
    link.download = nombreArchivo(
      editingCardId || slug(name),
      new Date().toISOString().slice(0, 10),
    );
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
    if (
      lowContrast.length > 0 &&
      !confirm(
        `Hay textos con poco contraste con el fondo (mínimo ${CONTRASTE_MINIMO}:1) que pueden leerse mal. ¿Guardar igualmente?`,
      )
    )
      return;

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
      // Al volver a guardar, el estado del editor sustituye a un posible contenido de «Escribir carta».
      if (editingCardId) form.set("content", "");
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
      {#if !FONTS.some((f) => f.family === font)}
        <option value={font}>{font} (antigua)</option>
      {/if}
    </select>
    <input
      type="color"
      bind:value={color}
      onchange={() => applyStyle({ fill: color })}
      aria-label="Color del texto"
    />
    <label class="size">
      <span>Tamaño {size} px</span>
      <input
        type="range"
        min="36"
        max="88"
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

  <div class="toolbar" role="toolbar" aria-label="Fondo">
    <select
      bind:value={ajuste}
      onchange={onBackgroundChange}
      aria-label="Ajuste del fondo"
    >
      <option value="cover">Fondo a sangre (recorta)</option>
      <option value="contain">Fondo entero (con relleno)</option>
    </select>
    {#if ajuste === "contain"}
      <input
        type="color"
        bind:value={relleno}
        onchange={onBackgroundChange}
        aria-label="Color de relleno"
      />
    {/if}
    <input
      type="color"
      bind:value={overlayColor}
      onchange={onBackgroundChange}
      disabled={sinOverlay}
      aria-label="Color del overlay"
    />
    <label class="size">
      <span>Overlay {Math.round(overlayOpacidad * 100)} %</span>
      <input
        type="range"
        min={OVERLAY_MIN}
        max={OVERLAY_MAX}
        step="0.01"
        bind:value={overlayOpacidad}
        onchange={onBackgroundChange}
        disabled={sinOverlay}
        aria-label="Opacidad del overlay"
      />
    </label>
    <label class="size">
      <input
        type="checkbox"
        bind:checked={sinOverlay}
        onchange={onBackgroundChange}
      />
      <span>Sin overlay</span>
    </label>
    <label class="size">
      <input type="checkbox" bind:checked={showGuides} />
      <span>Guías</span>
    </label>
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
    <div class="stage" bind:this={stage}>
      <canvas bind:this={canvasEl}></canvas>
      {#if showGuides}
        <!-- Área útil de texto (920 × 1560) y línea de la fecha; no salen en la imagen. -->
        <div class="guide area" aria-hidden="true"></div>
        <div class="guide fecha" aria-hidden="true"></div>
      {/if}
    </div>
    {#if !designId}
      <p class="placeholder">Elige un diseño para empezar</p>
    {:else if loadingDesign}
      <p class="placeholder">Cargando diseño…</p>
    {/if}
  </div>
  <small class="hint"
    >Carta de 1080 × 1920 (9:16). Doble clic en un texto para editarlo. Los
    textos se quedan dentro de las guías (márgenes de 80 px y zonas seguras).
    Los cambios se guardan como borrador en este navegador.</small
  >
  {#each lowContrast as item (item.label)}
    <small class="text-center text-red-500"
      >Poco contraste en {item.label} ({item.ratio.toFixed(1)}:1, mínimo {CONTRASTE_MINIMO}:1):
      sube el overlay o cambia el color.</small
    >
  {/each}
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

  .stage {
    position: relative;
  }

  .guide {
    position: absolute;
    pointer-events: none;
    z-index: 2;
  }

  /* 80/1080, 160/1920, 920/1080 y 1560/1920 */
  .guide.area {
    left: 7.407%;
    top: 8.333%;
    width: 85.185%;
    height: 81.25%;
    outline: 1px dashed rgba(255, 255, 255, 0.8);
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35);
  }

  /* Línea de la fecha: 120 px sobre el borde inferior */
  .guide.fecha {
    left: 7.407%;
    width: 85.185%;
    top: 93.75%;
    border-top: 1px dotted rgba(255, 255, 255, 0.8);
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
