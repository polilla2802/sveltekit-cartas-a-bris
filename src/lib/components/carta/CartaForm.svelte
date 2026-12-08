<script lang="ts">
  import Icon from "@iconify/svelte";
  import { onDestroy, onMount, tick } from "svelte";
  import { apiFetch, readApiError } from "#lib/api.ts";
  import UserPicker from "#lib/components/forms/UserPicker.svelte";
  import ControlesTipografia from "#lib/components/carta/ControlesTipografia.svelte";
  import type { FrameDesign, FrameFinalized } from "#lib/types/frame.ts";
  import {
    ALINEACIONES,
    CARTA_HEIGHT,
    CARTA_WIDTH,
    COMPONENTE,
    CONTENIDO_MIN,
    CONTRASTE_MINIMO,
    ESCALA_SUBTITULO,
    ETIQUETA,
    LIMITES,
    MARGEN_VELO,
    TEMA_POR_DEFECTO,
    VELO_MAX,
    X_ALINEACION,
    aVersion3,
    estilosCompletos,
    estilosPorDefecto,
    nombreArchivo,
    slug,
    type Alineacion,
    type CartaContenido,
    type ComponenteId,
    type Estilos,
    type Estrofa,
    type TemaCarta,
    type TextoId,
    type Tipografia,
  } from "#lib/carta/formato.ts";
  import { cargarFuentes } from "#lib/carta/google-fonts.ts";
  import {
    cargarFondo,
    contrastes,
    descargarPng,
    dibujarPagina,
    exportarJpeg,
    maquetar,
    variantesUsadas,
    type Caja,
    type Maquetacion,
  } from "#lib/carta/render.ts";

  // «Escribir carta»: autor, título, contenido y fecha en las posiciones del formato estándar
  // (docs/formato-cartas.md). Al elegir un texto en la carta se cambian su fuente (de Google Fonts), su
  // estilo, su tamaño y su color, y con su indicador se mueve. Los subtítulos de las estrofas tienen su
  // propio estilo. Se exporta una imagen 1080 × 1920 por página y se guarda junto con el contenido,
  // para poder volver a editarla.
  interface Props {
    designId?: string;
    /** Carta hecha con este formulario que se vuelve a abrir (?cardId=). */
    cardId?: string;
    /** uid de Firebase: el borrador se guarda por usuario. */
    uid: string;
    onsaved: (card: FrameFinalized) => void;
  }

  let {
    designId: initialDesignId = "",
    cardId: initialCardId = "",
    uid,
    onsaved,
  }: Props = $props();

  interface Borrador {
    version: 3;
    designId: string;
    autor: string;
    titulo: string;
    estrofas: Estrofa[];
    fecha: string;
    tema: Required<TemaCarta>;
    componentes: Estilos;
    form: {
      name: string;
      createdForId: string;
      track: string;
      isPublic: boolean;
    };
  }
  const draftKey = `cartas-a-bris:carta-draft:${uid}`;
  /** Orden de las capas: el contenido (la caja más grande) debajo, para poder elegir los demás. */
  const CAPAS: ComponenteId[] = ["contenido", "autor", "titulo", "fecha"];
  /** Distancia (px de la carta) a la que un texto se pega al centro al arrastrarlo. */
  const IMAN = 12;
  /** «Fuente del título», «Color de los subtítulos»… */
  const DE: Record<TextoId, string> = {
    autor: "del autor",
    titulo: "del título",
    contenido: "del contenido",
    subtitulo: "de los subtítulos",
    fecha: "de la fecha",
  };
  const ALINEACION: Record<Alineacion, { label: string; icon: string }> = {
    left: { label: "A la izquierda", icon: "bi:text-left" },
    center: { label: "Centrado", icon: "bi:text-center" },
    right: { label: "A la derecha", icon: "bi:text-right" },
  };

  function hoy() {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  const clamp = (n: number, min: number, max: number) =>
    Math.min(max, Math.max(min, n));

  let designs: FrameDesign[] = $state([]);
  let designId = $state(initialDesignId);
  let editingCardId = $state(initialCardId);
  let fondo: ImageBitmap | null = $state.raw(null);
  let loadingDesign = $state(false);
  let loadError: string | undefined = $state();
  let ready = $state(false);

  let autor = $state("");
  let titulo = $state("");
  let estrofas: Estrofa[] = $state([{ encabezado: "", texto: "" }]);
  let fecha = $state(hoy());
  let tema: Required<TemaCarta> = $state({ ...TEMA_POR_DEFECTO });
  let estilos: Estilos = $state(estilosPorDefecto());
  let seleccionado: TextoId | null = $state(null);
  let arrastrando: ComponenteId | null = $state(null);
  let redimensionando = $state(false);
  /** Al arrastrar: la línea vertical (px de la carta) a la que se ha pegado el texto. */
  let guia: number | null = $state(null);

  let name = $state("");
  let createdForId = $state("");
  let track = $state("");
  let currentTrack: string | null = $state(null);
  let isPublic = $state(false);
  let saving = $state(false);
  let saveError: string | undefined = $state();

  let maquetacion: Maquetacion | null = $state.raw(null);
  /** Textos con poco contraste con el fondo y su contraste. */
  let bajoContraste: [TextoId, number][] = $state([]);
  /** Fuentes de Google Fonts que no se pudieron cargar (se verían con otra letra). */
  let fuentesFallidas: string[] = $state([]);
  let canvases: HTMLCanvasElement[] = $state([]);
  let pendingDraft: Borrador | null = $state(null);

  let medidorCtx: CanvasRenderingContext2D | null = null;
  const medidor = () =>
    (medidorCtx ??= document.createElement("canvas").getContext("2d")!);
  let frame = 0;
  let draftTimer: ReturnType<typeof setTimeout> | undefined;
  let contrasteTimer: ReturnType<typeof setTimeout> | undefined;
  let fuentesTimer: ReturnType<typeof setTimeout> | undefined;
  let arrastre: {
    id: ComponenteId;
    pointerId: number;
    px: number;
    py: number;
    x: number;
    y: number;
    escala: number;
  } | null = null;
  let redimension: {
    pointerId: number;
    px: number;
    py: number;
    ancho: number;
    alto: number;
    escala: number;
  } | null = null;

  onMount(() => {
    // Si una fuente (o una parte de ella) termina de cargarse después, se vuelve a dibujar.
    document.fonts.addEventListener("loadingdone", pedirRender);
    (async () => {
      await cargarFuentes(variantesUsadas(estilosPorDefecto()));
      const response = await apiFetch("/api/frames/designs");
      if (response.ok) designs = (await response.json()).frameDesigns;
      if (editingCardId) await loadCard(editingCardId);
      else {
        pendingDraft = readDraft();
        if (designId) await loadDesign(designId);
      }
      ready = true;
    })().catch((e) => (loadError = (e as Error).message));
  });

  onDestroy(() => {
    if (typeof document !== "undefined")
      document.fonts.removeEventListener("loadingdone", pedirRender);
    if (frame) cancelAnimationFrame(frame);
    clearTimeout(draftTimer);
    clearTimeout(contrasteTimer);
    clearTimeout(fuentesTimer);
  });

  async function loadDesign(id: string) {
    if (!id) return;
    loadingDesign = true;
    loadError = undefined;
    try {
      fondo = await cargarFondo(id);
    } catch (e) {
      fondo = null;
      loadError = `No se pudo cargar el diseño: ${(e as Error).message}`;
    } finally {
      loadingDesign = false;
    }
  }

  function applyContent(content: CartaContenido) {
    autor = content.autor ?? "";
    titulo = content.titulo;
    estrofas = content.estrofas.length
      ? content.estrofas.map((e) => ({
          encabezado: e.encabezado ?? "",
          texto: e.texto,
        }))
      : [{ encabezado: "", texto: "" }];
    fecha = content.fecha ?? "";
    tema = { ...TEMA_POR_DEFECTO, ...(content.tema ?? {}) };
    estilos = estilosCompletos(content.componentes);
  }

  async function loadCard(id: string) {
    try {
      const response = await apiFetch(`/api/frames/finalized/${id}/editor`);
      if (!response.ok) throw new Error(await readApiError(response));
      const { frameFinalized, content } = await response.json();
      if (!content)
        throw new Error(
          "esta carta se hizo con el editor anterior y su texto no se puede editar aquí",
        );
      designId = frameFinalized.designId;
      name = frameFinalized.name ?? "";
      createdForId = frameFinalized.createdFor ?? "";
      currentTrack = frameFinalized.trackId;
      isPublic = !!frameFinalized.isPublic;
      applyContent(aVersion3(content));
      await loadDesign(designId);
    } catch (e) {
      loadError = `No se pudo abrir la carta: ${(e as Error).message}`;
      editingCardId = "";
    }
  }

  // --- Borrador (uno por usuario, en este navegador) ---

  function readDraft(): Borrador | null {
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey) ?? "null");
      if (!draft || typeof draft !== "object") return null;
      if (draft.version === 3 && Array.isArray(draft.estrofas)) return draft;
      // Borradores de versiones anteriores del formulario: la 2 (fuentes fijas) y la 1 (páginas y firma).
      if (draft.version !== 2 && !Array.isArray(draft.paginas)) return null;
      const content = aVersion3(
        draft.version === 2 ? draft : { ...draft, version: 1 },
      );
      return {
        version: 3,
        designId: draft.designId ?? "",
        autor: content.autor ?? "",
        titulo: content.titulo,
        estrofas: content.estrofas,
        fecha: content.fecha ?? "",
        tema: { ...TEMA_POR_DEFECTO, ...content.tema },
        componentes: estilosCompletos(content.componentes),
        form: draft.form ?? {
          name: "",
          createdForId: "",
          track: "",
          isPublic: false,
        },
      };
    } catch {
      return null;
    }
  }

  function saveDraftSoon() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      if (editingCardId || !ready || pendingDraft) return;
      const hasText =
        autor.trim() || titulo.trim() || estrofas.some((e) => e.texto.trim());
      try {
        if (!hasText) return localStorage.removeItem(draftKey);
        const draft: Borrador = {
          version: 3,
          designId,
          autor,
          titulo,
          estrofas: $state.snapshot(estrofas),
          fecha,
          tema: $state.snapshot(tema),
          componentes: $state.snapshot(estilos),
          form: { name, createdForId, track, isPublic },
        };
        localStorage.setItem(draftKey, JSON.stringify(draft));
      } catch {
        /* sin espacio en localStorage: el borrador es opcional */
      }
    }, 1000);
  }

  async function recoverDraft() {
    const draft = pendingDraft;
    pendingDraft = null;
    if (!draft) return;
    applyContent({
      version: 3,
      autor: draft.autor,
      titulo: draft.titulo,
      estrofas: draft.estrofas,
      fecha: draft.fecha,
      tema: draft.tema,
      componentes: draft.componentes,
    });
    ({ name, createdForId, track, isPublic } = draft.form);
    if (draft.designId && draft.designId !== designId) {
      designId = draft.designId;
      await loadDesign(designId);
    }
  }

  function discardDraft() {
    pendingDraft = null;
    localStorage.removeItem(draftKey);
  }

  // --- Maquetación y vista previa ---

  function contenidoActual(): Omit<CartaContenido, "version"> {
    return {
      autor,
      titulo,
      estrofas: $state.snapshot(estrofas),
      fecha: fecha || null,
      tema: $state.snapshot(tema),
      componentes: $state.snapshot(estilos),
    };
  }

  const textoCompleto = () =>
    [
      autor,
      titulo,
      ...estrofas.flatMap((e) => [e.encabezado ?? "", e.texto]),
    ].join(" ");

  /** Dibuja en el siguiente fotograma (varios cambios seguidos, p. ej. al arrastrar, se juntan). */
  function pedirRender() {
    if (frame || !ready) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      void render();
    });
  }

  async function render() {
    const m = maquetar(medidor(), contenidoActual());
    maquetacion = m;
    await tick();
    m.paginas.forEach((_, i) => {
      if (canvases[i]) dibujarPagina(canvases[i], fondo, m, i);
    });
    programarContraste();
  }

  /** Comprueba el contraste de cada texto con el fondo (no mientras se arrastra). */
  function programarContraste() {
    clearTimeout(contrasteTimer);
    contrasteTimer = setTimeout(() => {
      if (maquetacion && !arrastre && !redimension)
        bajoContraste = contrasteBajo(maquetacion);
    }, 250);
  }

  function contrasteBajo(m: Maquetacion): [TextoId, number][] {
    return (Object.entries(contrastes(fondo, m)) as [TextoId, number][]).filter(
      ([, c]) => c < CONTRASTE_MINIMO,
    );
  }

  $effect(() => {
    // Dependencias: los textos, sus estilos, el tema y el fondo.
    JSON.stringify([autor, titulo, estrofas, fecha, tema, estilos]);
    void fondo;
    if (ready) pedirRender();
  });

  // Carga las fuentes que usan los textos (con sus caracteres) y vuelve a dibujar.
  $effect(() => {
    const variantes = variantesUsadas(estilos);
    const texto = textoCompleto();
    if (!ready) return;
    clearTimeout(fuentesTimer);
    fuentesTimer = setTimeout(async () => {
      fuentesFallidas = await cargarFuentes(variantes, texto);
      pedirRender();
    }, 250);
  });

  $effect(() => {
    JSON.stringify([
      designId,
      autor,
      titulo,
      estrofas,
      fecha,
      tema,
      estilos,
      name,
      createdForId,
      track,
      isPublic,
    ]);
    saveDraftSoon();
  });

  const posicion = (c: Caja) =>
    `left: ${(c.x / CARTA_WIDTH) * 100}%; top: ${(c.y / CARTA_HEIGHT) * 100}%; ` +
    `width: ${(c.width / CARTA_WIDTH) * 100}%; height: ${(c.height / CARTA_HEIGHT) * 100}%`;

  const nombre = (id: TextoId) => ETIQUETA[id].toLowerCase();

  /** Tipografía de un texto: la de los subtítulos va dentro del contenido. */
  const tipografiaDe = (id: TextoId): Tipografia =>
    id === "subtitulo" ? estilos.contenido.subtitulo : estilos[id];

  // --- Mover con el indicador ---

  function empezarArrastre(event: PointerEvent, id: ComponenteId) {
    if (event.button !== 0) return;
    const asa = event.currentTarget as HTMLElement;
    const hoja = asa.closest(".hoja")!.getBoundingClientRect();
    seleccionado = id;
    arrastrando = id;
    arrastre = {
      id,
      pointerId: event.pointerId,
      px: event.clientX,
      py: event.clientY,
      x: estilos[id].x,
      y: estilos[id].y,
      escala: CARTA_WIDTH / hoja.width,
    };
    asa.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function moverArrastre(event: PointerEvent) {
    if (!arrastre || event.pointerId !== arrastre.pointerId) return;
    let x = arrastre.x + (event.clientX - arrastre.px) * arrastre.escala;
    const y = arrastre.y + (event.clientY - arrastre.py) * arrastre.escala;
    // Se pega al centro de la carta o, si va alineado a un lado, a su margen (como el de por defecto).
    const iman = anclaX(arrastre.id);
    guia = Math.abs(x - iman) <= IMAN ? iman : null;
    if (guia !== null) x = guia;
    estilos[arrastre.id].x = clamp(Math.round(x), 0, CARTA_WIDTH);
    estilos[arrastre.id].y = clamp(Math.round(y), 0, CARTA_HEIGHT);
  }

  function terminarArrastre(event: PointerEvent) {
    if (!arrastre || event.pointerId !== arrastre.pointerId) return;
    arrastre = null;
    arrastrando = null;
    guia = null;
    programarContraste();
  }

  /** Flechas: 4 px; con Mayúsculas, 40 px. */
  function moverConTeclado(event: KeyboardEvent, id: ComponenteId) {
    const paso = event.shiftKey ? 40 : 4;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-paso, 0],
      ArrowRight: [paso, 0],
      ArrowUp: [0, -paso],
      ArrowDown: [0, paso],
    };
    const d = delta[event.key];
    if (!d) return;
    event.preventDefault();
    seleccionado = id;
    estilos[id].x = clamp(estilos[id].x + d[0], 0, CARTA_WIDTH);
    estilos[id].y = clamp(estilos[id].y + d[1], 0, CARTA_HEIGHT);
  }

  // --- Tamaño de la caja del contenido ---

  /** Cambia el tamaño de la caja sin que pase del mínimo ni del borde de la carta. */
  function ajustarCaja(ancho: number, alto: number) {
    const caja = estilos.contenido;
    caja.ancho = clamp(Math.round(ancho), CONTENIDO_MIN.ancho, CARTA_WIDTH);
    caja.alto = clamp(
      Math.round(alto),
      CONTENIDO_MIN.alto,
      Math.max(CONTENIDO_MIN.alto, CARTA_HEIGHT - caja.y),
    );
  }

  function empezarRedimension(event: PointerEvent) {
    if (event.button !== 0) return;
    const tirador = event.currentTarget as HTMLElement;
    const hoja = tirador.closest(".hoja")!.getBoundingClientRect();
    seleccionado = "contenido";
    redimensionando = true;
    redimension = {
      pointerId: event.pointerId,
      px: event.clientX,
      py: event.clientY,
      ancho: estilos.contenido.ancho,
      alto: estilos.contenido.alto,
      escala: CARTA_WIDTH / hoja.width,
    };
    tirador.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  /** La caja crece hacia los dos lados (su centro no se mueve) y hacia abajo. */
  function moverRedimension(event: PointerEvent) {
    if (!redimension || event.pointerId !== redimension.pointerId) return;
    const dx = (event.clientX - redimension.px) * redimension.escala;
    const dy = (event.clientY - redimension.py) * redimension.escala;
    ajustarCaja(redimension.ancho + 2 * dx, redimension.alto + dy);
  }

  function terminarRedimension(event: PointerEvent) {
    if (!redimension || event.pointerId !== redimension.pointerId) return;
    redimension = null;
    redimensionando = false;
    programarContraste();
  }

  /** Flechas: 8 px; con Mayúsculas, 40 px. Izquierda y derecha cambian el ancho; arriba y abajo, el alto. */
  function redimensionarConTeclado(event: KeyboardEvent) {
    const paso = event.shiftKey ? 40 : 8;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-paso, 0],
      ArrowRight: [paso, 0],
      ArrowUp: [0, -paso],
      ArrowDown: [0, paso],
    };
    const d = delta[event.key];
    if (!d) return;
    event.preventDefault();
    seleccionado = "contenido";
    ajustarCaja(estilos.contenido.ancho + d[0], estilos.contenido.alto + d[1]);
  }

  // --- Fuente, tamaño, color y posición del texto elegido ---

  function cambiarTipografia(id: TextoId, cambios: Partial<Tipografia>) {
    Object.assign(tipografiaDe(id), cambios);
  }

  function cambiarTamano(id: ComponenteId, value: string) {
    estilos[id].size = Number(value);
  }

  /** Los subtítulos siguen el color del contenido mientras no se les ponga otro. */
  function cambiarColor(id: ComponenteId, color: string) {
    const contenido = estilos.contenido;
    if (id === "contenido" && contenido.subtitulo.color === contenido.color)
      contenido.subtitulo.color = color;
    estilos[id].color = color;
  }

  function cambiarAutomatico(automatico: boolean) {
    estilos.contenido.size = automatico
      ? null
      : (maquetacion?.tamanos.contenido ?? COMPONENTE.contenido.minSize);
  }

  /** Donde se pega un texto al arrastrarlo: el centro (o el margen de su lado, si va alineado a uno). */
  const anclaX = (id: ComponenteId) =>
    id === "contenido" ? CARTA_WIDTH / 2 : X_ALINEACION[estilos[id].alineacion];

  /** Centra el texto (en el contenido, su caja) en la carta. */
  function centrar(id: ComponenteId) {
    if (id !== "contenido") estilos[id].alineacion = "center";
    estilos[id].x = CARTA_WIDTH / 2;
  }

  /**
   * En el contenido, alinea sus líneas dentro de la caja. En el autor, el título y la fecha, coloca el
   * texto a la izquierda, al centro o a la derecha de la carta (a 128 px del borde).
   */
  function alinear(id: ComponenteId, a: Alineacion) {
    estilos[id].alineacion = a;
    if (id !== "contenido") estilos[id].x = X_ALINEACION[a];
  }

  function restablecer(id: TextoId) {
    const defecto = estilosPorDefecto();
    if (id === "subtitulo")
      estilos.contenido.subtitulo = defecto.contenido.subtitulo;
    else if (id === "contenido")
      estilos.contenido = {
        ...defecto.contenido,
        subtitulo: $state.snapshot(estilos.contenido.subtitulo),
      };
    else if (id === "autor") estilos.autor = defecto.autor;
    else estilos[id] = defecto[id];
  }

  function restablecerTodo() {
    estilos = estilosPorDefecto();
  }

  // --- Estrofas ---

  function agregarEstrofa() {
    if (estrofas.length < LIMITES.estrofas)
      estrofas.push({ encabezado: "", texto: "" });
  }

  function quitarEstrofa(e: number) {
    estrofas.splice(e, 1);
    if (estrofas.length === 0) estrofas.push({ encabezado: "", texto: "" });
  }

  // --- Exportar y guardar ---

  /** Maqueta con las fuentes ya cargadas para exportar. */
  async function maquetarFinal(): Promise<Maquetacion> {
    fuentesFallidas = await cargarFuentes(
      variantesUsadas($state.snapshot(estilos)),
      textoCompleto(),
    );
    const m = maquetar(medidor(), contenidoActual());
    maquetacion = m;
    return m;
  }

  function renderAll(m: Maquetacion): HTMLCanvasElement[] {
    return m.paginas.map((_, i) => {
      const canvas = document.createElement("canvas");
      dibujarPagina(canvas, fondo, m, i);
      return canvas;
    });
  }

  function contenidoParaGuardar(): CartaContenido {
    return {
      version: 3,
      autor: autor.trim() || null,
      titulo: titulo.trim(),
      estrofas: estrofas
        .filter((e) => e.texto.trim())
        .map((e) =>
          e.encabezado?.trim()
            ? { encabezado: e.encabezado.trim(), texto: e.texto.trim() }
            : { texto: e.texto.trim() },
        ),
      fecha: fecha || null,
      tema: $state.snapshot(tema),
      componentes: $state.snapshot(estilos),
    };
  }

  async function downloadPng() {
    const m = await maquetarFinal();
    const canvases = renderAll(m);
    const id = editingCardId || slug(titulo);
    for (const [i, canvas] of canvases.entries()) {
      descargarPng(
        canvas,
        nombreArchivo(id, fecha, canvases.length > 1 ? i + 1 : undefined),
      );
      // Algunos navegadores bloquean varias descargas seguidas sin pausa.
      await new Promise((r) => setTimeout(r, 300));
    }
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    saveError = undefined;
    if (!designId || !fondo) {
      saveError = "Elige un diseño de fondo";
      return;
    }
    const m = await maquetarFinal();
    if (m.errores.length > 0) {
      saveError = m.errores.join(". ");
      return;
    }
    if (
      fuentesFallidas.length > 0 &&
      !confirm(
        `No se pudo cargar ${fuentesFallidas.join(", ")} de Google Fonts: la carta se guardaría con otra letra parecida. ¿Guardar igualmente?`,
      )
    )
      return;
    const bajos = contrasteBajo(m);
    if (
      bajos.length > 0 &&
      !confirm(
        `Poco contraste con el fondo (mínimo ${CONTRASTE_MINIMO}:1): ${bajos
          .map(([id, c]) => `${nombre(id)} ${c.toFixed(1)}:1`)
          .join(", ")}. Puede leerse mal. ¿Guardar igualmente?`,
      )
    )
      return;

    saving = true;
    try {
      const blobs = await exportarJpeg(renderAll(m));
      const form = new FormData();
      const base = slug(titulo);
      form.set(
        "file",
        new File([blobs[0]], `${base}.jpg`, { type: "image/jpeg" }),
      );
      blobs
        .slice(1)
        .forEach((blob, i) =>
          form.append(
            "pages",
            new File([blob], `${base}-p${i + 2}.jpg`, { type: "image/jpeg" }),
          ),
        );
      form.set("content", JSON.stringify(contenidoParaGuardar()));
      // Al volver a guardar una carta, el contenido sustituye a un posible estado del editor anterior.
      if (editingCardId) form.set("editorState", "");
      form.set("name", name.trim() || titulo.trim());
      form.set("designId", designId);
      form.set("createdForId", createdForId);
      form.set("isPublic", String(isPublic));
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
      if (!editingCardId) localStorage.removeItem(draftKey);
      onsaved(frameFinalized);
    } catch (e) {
      saveError = (e as Error).message;
      saving = false;
    }
  }
</script>

<div class="carta-form">
  {#if pendingDraft}
    <div class="draft-banner" role="status">
      <span>Tienes una carta sin guardar en este navegador.</span>
      <button type="button" onclick={recoverDraft}>Recuperar</button>
      <button type="button" class="danger" onclick={discardDraft}
        >Descartar</button
      >
    </div>
  {/if}

  <form class="composer" onsubmit={save}>
    <section class="lienzo" aria-label="Vista previa de la carta">
      <div class="barra" role="group" aria-label="Estilo del texto elegido">
        {#if seleccionado}
          {@const sel = seleccionado}
          {@const dibujado = maquetacion?.tamanos[sel]}
          <div class="cabecera">
            <strong>{ETIQUETA[sel]}</strong>
            {#if sel === "contenido" || sel === "subtitulo"}
              <div class="partes" role="group" aria-label="Parte del contenido">
                <button
                  type="button"
                  class="chip"
                  aria-pressed={sel === "contenido"}
                  onclick={() => (seleccionado = "contenido")}>Texto</button
                >
                <button
                  type="button"
                  class="chip"
                  aria-pressed={sel === "subtitulo"}
                  onclick={() => (seleccionado = "subtitulo")}
                  >Subtítulos</button
                >
              </div>
            {/if}
            <span class="acciones">
              {#if sel !== "subtitulo"}
                <button type="button" class="mini" onclick={() => centrar(sel)}
                  >Centrar</button
                >
              {/if}
              <button
                type="button"
                class="mini"
                onclick={() => restablecer(sel)}>Restablecer</button
              >
              <button
                type="button"
                class="mini cerrar"
                aria-label="Dejar de editar este texto"
                onclick={() => (seleccionado = null)}>✕</button
              >
            </span>
          </div>

          <ControlesTipografia
            tipografia={tipografiaDe(sel)}
            de={DE[sel]}
            onchange={(cambios) => cambiarTipografia(sel, cambios)}
          />

          <div class="fila">
            {#if sel === "subtitulo"}
              {@const sub = estilos.contenido.subtitulo}
              <label class="tamano">
                Tamaño
                <input
                  type="range"
                  min={ESCALA_SUBTITULO.min}
                  max={ESCALA_SUBTITULO.max}
                  step="0.05"
                  bind:value={sub.escala}
                />
                <span class="valor"
                  >{Math.round(sub.escala * 100)} % del contenido{dibujado
                    ? ` (${dibujado} px)`
                    : ""}</span
                >
              </label>
              <label class="color">
                Color
                <input type="color" bind:value={sub.color} />
              </label>
            {:else}
              {@const def = COMPONENTE[sel]}
              {@const elegido = estilos[sel].size}
              <label class="tamano">
                Tamaño
                <input
                  type="range"
                  min={def.minSize}
                  max={def.maxSize}
                  step="1"
                  value={elegido ?? dibujado ?? def.minSize}
                  oninput={(e) => cambiarTamano(sel, e.currentTarget.value)}
                />
                <span class="valor"
                  >{elegido ?? dibujado ?? def.minSize} px</span
                >
              </label>
              {#if sel === "contenido"}
                <label class="checkbox">
                  <input
                    type="checkbox"
                    checked={estilos.contenido.size === null}
                    onchange={(e) => cambiarAutomatico(e.currentTarget.checked)}
                  />
                  Automático
                </label>
              {/if}
              <label class="color">
                Color
                <input
                  type="color"
                  value={estilos[sel].color}
                  oninput={(e) => cambiarColor(sel, e.currentTarget.value)}
                />
              </label>
              {#if sel === "contenido"}
                {@const caja = estilos.contenido}
                <label class="tamano">
                  Ancho
                  <input
                    type="range"
                    min={CONTENIDO_MIN.ancho}
                    max={CARTA_WIDTH}
                    step="4"
                    value={caja.ancho}
                    oninput={(e) =>
                      ajustarCaja(Number(e.currentTarget.value), caja.alto)}
                  />
                  <span class="valor">{caja.ancho} px</span>
                </label>
                <label class="tamano">
                  Alto
                  <input
                    type="range"
                    min={CONTENIDO_MIN.alto}
                    max={Math.max(CONTENIDO_MIN.alto, CARTA_HEIGHT - caja.y)}
                    step="4"
                    value={caja.alto}
                    oninput={(e) =>
                      ajustarCaja(caja.ancho, Number(e.currentTarget.value))}
                  />
                  <span class="valor">{caja.alto} px</span>
                </label>
              {/if}
              <div
                class="alineacion"
                role="group"
                aria-label={`Alineación ${DE[sel]}`}
              >
                {#each ALINEACIONES as a (a)}
                  <button
                    type="button"
                    class="alternar"
                    aria-label={ALINEACION[a].label}
                    title={ALINEACION[a].label}
                    aria-pressed={estilos[sel].alineacion === a}
                    onclick={() => alinear(sel, a)}
                  >
                    <Icon icon={ALINEACION[a].icon} />
                  </button>
                {/each}
              </div>
              {#if sel === "autor"}
                <label class="prefijo">
                  Antes del nombre
                  <input
                    type="text"
                    maxlength={LIMITES.prefijo}
                    placeholder="Nada"
                    bind:value={estilos.autor.prefijo}
                  />
                </label>
              {/if}
            {/if}
          </div>

          {#if sel === "subtitulo" && !estrofas.some( (e) => e.encabezado?.trim() )}
            <small class="nota"
              >Ninguna estrofa tiene subtítulo: escribe uno encima de su texto
              para verlo.</small
            >
          {:else if sel === "contenido" && estilos.contenido.size === null}
            <small class="nota"
              >Se ajusta solo a su caja: ahora {dibujado} px.</small
            >
          {:else if sel !== "subtitulo" && sel !== "contenido" && dibujado !== undefined && estilos[sel].size !== null && dibujado < estilos[sel].size!}
            <small class="nota"
              >Se ve a {dibujado} px para caber en una línea.</small
            >
          {/if}
        {:else}
          <div class="fila">
            <span class="ayuda">
              Toca un texto de la carta para cambiar su fuente, su estilo, su
              tamaño y su color, y arrástralo con
              <Icon icon="bi:arrows-move" inline={true} /> para moverlo. La caja del
              contenido cambia de tamaño con
              <Icon icon="bi:arrows-angle-expand" inline={true} />.
            </span>
            <button type="button" class="mini" onclick={restablecerTodo}
              >Restablecer estilos</button
            >
          </div>
        {/if}
      </div>

      {#if !designId}
        <p class="placeholder">Elige un diseño de fondo para ver la carta.</p>
      {:else if loadingDesign}
        <p class="placeholder">Cargando diseño…</p>
      {/if}

      <div
        class="hojas"
        class:arrastrando={arrastrando !== null}
        class:redimensionando
      >
        {#each maquetacion?.paginas ?? [] as pagina, i (i)}
          <figure class="hoja">
            <canvas
              bind:this={canvases[i]}
              width={CARTA_WIDTH}
              height={CARTA_HEIGHT}
            ></canvas>
            {#each CAPAS as id (id)}
              {@const marco = pagina.marcos[id]}
              {#if marco}
                {@const elegido =
                  seleccionado === id ||
                  (id === "contenido" && seleccionado === "subtitulo")}
                <div
                  class="marco"
                  class:caja={id === "contenido"}
                  class:activo={elegido}
                  class:bajo={bajoContraste.some(
                    ([b]) =>
                      b === id || (id === "contenido" && b === "subtitulo"),
                  )}
                  style={posicion(marco)}
                >
                  <button
                    type="button"
                    class="elegir"
                    aria-label={`Elegir ${nombre(id)}`}
                    aria-pressed={elegido}
                    onclick={() => (seleccionado = id)}
                  ></button>
                  <button
                    type="button"
                    class="asa"
                    aria-label={`Mover ${nombre(id)} (arrastra o usa las flechas)`}
                    title={`Mover ${nombre(id)}`}
                    onpointerdown={(e) => empezarArrastre(e, id)}
                    onpointermove={moverArrastre}
                    onpointerup={terminarArrastre}
                    onpointercancel={terminarArrastre}
                    onkeydown={(e) => moverConTeclado(e, id)}
                  >
                    <Icon icon="bi:arrows-move" />
                  </button>
                  {#if id === "contenido"}
                    <button
                      type="button"
                      class="tirador"
                      aria-label="Cambiar el tamaño del contenido (arrastra o usa las flechas)"
                      title="Cambiar el tamaño del contenido"
                      onpointerdown={empezarRedimension}
                      onpointermove={moverRedimension}
                      onpointerup={terminarRedimension}
                      onpointercancel={terminarRedimension}
                      onkeydown={redimensionarConTeclado}
                    >
                      <Icon icon="bi:arrows-angle-expand" />
                    </button>
                  {/if}
                </div>
              {/if}
            {/each}
            {#if guia !== null}
              <div
                class="guia"
                aria-hidden="true"
                style:left={`${(guia / CARTA_WIDTH) * 100}%`}
              ></div>
            {/if}
            {#if maquetacion && maquetacion.paginas.length > 1}
              <figcaption>
                Página {i + 1} de {maquetacion.paginas.length}
              </figcaption>
            {/if}
          </figure>
        {/each}
      </div>

      {#if maquetacion}
        <div class="mensajes" aria-live="polite">
          {#each maquetacion.avisos as aviso (aviso)}
            <small class="aviso">{aviso}</small>
          {/each}
          {#each bajoContraste as [id, c] (id)}
            <small class="text-red-500"
              >{ETIQUETA[id]}: poco contraste con el fondo ({c.toFixed(1)}:1,
              mínimo {CONTRASTE_MINIMO}:1). Cambia su color o pon un velo en
              «Fondo».</small
            >
          {/each}
          {#if fuentesFallidas.length > 0}
            <small class="text-red-500"
              >No se pudo cargar {fuentesFallidas.join(", ")} de Google Fonts: se
              ve con otra letra parecida. Revisa tu conexión.</small
            >
          {/if}
        </div>
      {/if}
    </section>

    <div class="campos">
      <label>
        Diseño de fondo<span class="text-red-500"> *</span>
        <select
          bind:value={designId}
          onchange={() => loadDesign(designId)}
          required
        >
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

      <fieldset class="grupo">
        <legend>Textos</legend>
        <label>
          De parte de
          <input
            type="text"
            bind:value={autor}
            maxlength={LIMITES.autor}
            placeholder="Ej. José (opcional)"
            onfocus={() => (seleccionado = "autor")}
          />
        </label>

        <label>
          Título<span class="text-red-500"> *</span>
          <input
            type="text"
            bind:value={titulo}
            maxlength={LIMITES.titulo}
            required
            placeholder="Ej. Para Bris"
            onfocus={() => (seleccionado = "titulo")}
          />
        </label>

        <div class="contenido">
          <span>Contenido<span class="text-red-500"> *</span></span>
          {#each estrofas as estrofa, e (e)}
            <div class="estrofa">
              <input
                type="text"
                bind:value={estrofa.encabezado}
                maxlength={LIMITES.encabezado}
                placeholder="Subtítulo (opcional). Ej. Hasta el último minuto"
                aria-label={`Subtítulo de la estrofa ${e + 1}`}
                onfocus={() => (seleccionado = "subtitulo")}
              />
              <textarea
                bind:value={estrofa.texto}
                maxlength={LIMITES.texto}
                rows="7"
                placeholder="Escribe tu carta. Enter para cambiar de línea."
                aria-label={`Texto de la estrofa ${e + 1}`}
                onfocus={() => (seleccionado = "contenido")}
              ></textarea>
              {#if estrofas.length > 1}
                <button
                  type="button"
                  class="link danger"
                  onclick={() => quitarEstrofa(e)}>Quitar estrofa</button
                >
              {/if}
            </div>
          {/each}
          <button
            type="button"
            class="mini"
            onclick={agregarEstrofa}
            disabled={estrofas.length >= LIMITES.estrofas}>+ Estrofa</button
          >
          <small
            >El texto se ajusta solo a su caja (puedes cambiar su tamaño en la
            vista previa). Si no cabe ni con la letra más pequeña, sigue en otra
            página (hasta {LIMITES.paginas}).</small
          >
        </div>

        <label>
          Fecha
          <input
            type="date"
            bind:value={fecha}
            onfocus={() => (seleccionado = "fecha")}
          />
        </label>
      </fieldset>

      <details class="grupo">
        <summary>Fondo</summary>
        <label>
          Velo detrás de los textos: {Math.round(tema.overlayOpacidad * 100)} %
          <input
            type="range"
            min="0"
            max={VELO_MAX}
            step="0.01"
            bind:value={tema.overlayOpacidad}
          />
          <small
            >Un recuadro de color dentro de la carta, a {MARGEN_VELO} px de cada borde
            y detrás de todos los textos: claro detrás de un texto oscuro, u oscuro
            detrás de uno claro, hace que se lean mejor. Al 100 % es opaco, como una
            hoja de papel.</small
          >
        </label>
        {#if tema.overlayOpacidad > 0}
          <label class="color">
            Color del velo
            <input type="color" bind:value={tema.overlayColor} />
          </label>
        {/if}
        <label>
          Ajuste del fondo
          <select bind:value={tema.ajusteFondo}>
            <option value="cover">Llenar la carta (recorta)</option>
            <option value="contain">Imagen entera (con relleno)</option>
          </select>
        </label>
        {#if tema.ajusteFondo === "contain"}
          <label class="color">
            Color de relleno
            <input type="color" bind:value={tema.fondoRelleno} />
          </label>
        {/if}
      </details>

      <fieldset class="grupo">
        <legend>Datos de la carta</legend>
        <label>
          Nombre de la carta
          <input
            type="text"
            maxlength="255"
            bind:value={name}
            placeholder={titulo || "Si lo dejas vacío, se usa el título"}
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
      </fieldset>

      {#if maquetacion}
        {#each maquetacion.errores as err (err)}
          <small class="text-red-500">{err}</small>
        {/each}
      {/if}
      {#if loadError}
        <p class="text-center text-red-500">{loadError}</p>
      {/if}

      <div class="actions">
        <button
          type="button"
          onclick={downloadPng}
          disabled={!fondo || loadingDesign}>Descargar PNG</button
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
    </div>
  </form>
</div>

<style>
  .carta-form {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 0 auto;
    max-width: 1100px;
  }

  .draft-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    border: 1px solid #2f4858;
    border-radius: 12px;
    padding: 8px 12px;
  }

  .draft-banner span {
    flex: 1;
  }

  .draft-banner button,
  button.mini {
    padding: 0.25rem 0.75rem;
    font-size: 0.85rem;
  }

  form.composer {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
    max-width: none;
    width: 100%;
    align-items: start;
  }

  @media (min-width: 960px) {
    form.composer {
      grid-template-columns: minmax(0, 1fr) minmax(300px, 380px);
    }

    .lienzo {
      position: sticky;
      top: 12px;
    }
  }

  .lienzo,
  .campos {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }

  /* Barra de estilo del texto elegido */
  .barra {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-height: 44px;
    border: 1px solid #2f4858;
    border-radius: 12px;
    padding: 8px 12px;
    background: #fff;
  }

  .barra .cabecera,
  .barra .fila {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
  }

  .barra .cabecera {
    gap: 8px;
  }

  .barra .acciones {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-left: auto;
  }

  .partes,
  .alineacion {
    display: flex;
    gap: 4px;
  }

  button.chip {
    padding: 0.1rem 0.7rem;
    font-size: 0.8rem;
    font-weight: normal;
  }

  button.chip[aria-pressed="true"] {
    background: #2f4858;
    color: #fff;
  }

  button.alternar {
    display: grid;
    place-items: center;
    width: 34px;
    height: 32px;
    padding: 0;
    border-radius: 8px;
    background: #fff;
    color: #2f4858;
    font-size: 16px;
  }

  button.alternar:hover {
    background: #fff2fa;
    color: #2f4858;
  }

  button.alternar[aria-pressed="true"] {
    background: #2f4858;
    color: #fff;
  }

  .barra label {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.9rem;
  }

  .barra .prefijo input {
    width: 4.5em;
    height: 32px;
    padding: 0 0.5rem;
    text-align: center;
  }

  .barra .tamano input {
    width: 120px;
  }

  .barra .valor {
    min-width: 4.5em;
    font-variant-numeric: tabular-nums;
  }

  .barra .ayuda {
    flex: 1 1 220px;
    font-size: 0.9rem;
  }

  .barra .nota {
    flex-basis: 100%;
  }

  input[type="range"] {
    height: auto;
    padding: 0;
    background: none;
    accent-color: #e04f5f;
  }

  label.color {
    flex-direction: row;
    align-items: center;
    gap: 8px;
  }

  input[type="color"] {
    width: 44px;
    height: 32px;
    padding: 2px;
    flex: 0 0 auto;
  }

  /* Páginas con los marcos de cada texto */
  .hojas {
    display: flex;
    gap: 44px;
    overflow-x: auto;
    /* Sitio para el indicador (a la izquierda de cada marco) y el tirador del contenido (abajo a la derecha). */
    padding: 8px 20px 20px 44px;
  }

  .hojas.arrastrando {
    cursor: grabbing;
  }

  .hoja {
    position: relative;
    flex: 0 0 auto;
    width: min(360px, 72vw);
    aspect-ratio: 9 / 16;
    margin: 0;
  }

  .hoja canvas {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: 8px;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
  }

  .hoja figcaption {
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    text-align: center;
    font-size: 0.75rem;
  }

  .marco {
    position: absolute;
    outline: 1px dashed rgba(47, 72, 88, 0.45);
    outline-offset: 2px;
    border-radius: 2px;
  }

  .marco.activo {
    outline: 2px solid #e04f5f;
    z-index: 2;
  }

  /* La caja del contenido queda siempre detrás de los demás textos (aunque esté elegida), para que se
     puedan elegir y mover los que caen dentro de ella. */
  .marco.caja {
    z-index: 0;
  }

  .marco.bajo {
    outline-color: #b91c1c;
  }

  .marco .elegir {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    border: none;
    border-radius: 0;
    background: transparent;
    cursor: pointer;
  }

  .marco .elegir:hover,
  .marco .elegir:focus-visible {
    background: rgba(224, 79, 95, 0.08);
    border: none;
  }

  .marco .asa {
    position: absolute;
    right: 100%;
    top: 50%;
    transform: translate(-6px, -50%);
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 1px solid #2f4858;
    border-radius: 50%;
    background: #fff;
    color: #2f4858;
    font-size: 14px;
    cursor: grab;
    touch-action: none;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  }

  .marco.activo .asa,
  .marco .asa:hover,
  .marco .asa:focus-visible {
    background: #e04f5f;
    border-color: #e04f5f;
    color: #fff;
  }

  .hojas.arrastrando .asa {
    cursor: grabbing;
  }

  .marco .tirador {
    position: absolute;
    right: 0;
    bottom: 0;
    transform: translate(50%, 50%);
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 1px solid #2f4858;
    border-radius: 50%;
    background: #fff;
    color: #2f4858;
    font-size: 13px;
    cursor: nwse-resize;
    touch-action: none;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  }

  .marco.activo .tirador,
  .marco .tirador:hover,
  .marco .tirador:focus-visible {
    background: #e04f5f;
    border-color: #e04f5f;
    color: #fff;
  }

  .hojas.redimensionando {
    cursor: nwse-resize;
  }

  @media (pointer: coarse) {
    .marco .asa,
    .marco .tirador {
      width: 34px;
      height: 34px;
      font-size: 18px;
    }
  }

  .guia {
    position: absolute;
    top: 0;
    bottom: 0;
    border-left: 1px dashed #e04f5f;
    pointer-events: none;
  }

  .mensajes {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .placeholder {
    color: #6b7280;
    text-align: center;
  }

  .aviso {
    color: #2f4858;
  }

  /* Campos */
  .grupo {
    border: 1px solid #2f4858;
    border-radius: 12px;
    padding: 8px 12px 12px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .grupo legend {
    padding: 0 6px;
  }

  details.grupo {
    display: block;
  }

  details.grupo[open] {
    display: flex;
  }

  details.grupo summary {
    cursor: pointer;
  }

  .contenido,
  .estrofa {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .estrofa textarea {
    height: auto;
    min-height: 9rem;
    resize: vertical;
    font-family: "Patrick Hand", cursive;
    font-size: 18px;
    line-height: 1.35;
  }

  .contenido > button {
    align-self: flex-start;
  }

  button.link {
    border: none;
    background: none;
    padding: 0;
    font-size: 0.8rem;
    text-decoration: underline;
    align-self: flex-end;
  }

  button.link:hover {
    border: none;
    background: none;
  }

  .danger {
    color: #b91c1c;
  }

  small {
    font-size: 0.75rem;
  }

  /* «Descargar PNG» y «Guardar carta»: dos columnas iguales, con el mismo alto. */
  .actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 12rem));
    gap: 12px;
    justify-content: center;
    margin-bottom: 20px;
  }

  .actions button,
  .actions button:hover {
    width: 100%;
    min-height: 42px;
    max-height: none;
    margin: 0;
    padding: 0.4rem 1rem;
    font-size: 0.95rem;
    line-height: 1.2;
  }
</style>
