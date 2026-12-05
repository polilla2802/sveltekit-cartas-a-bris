<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { apiFetch, readApiError } from "#lib/api.ts";
  import UserPicker from "#lib/components/forms/UserPicker.svelte";
  import type { FrameDesign, FrameFinalized } from "#lib/types/frame.ts";
  import {
    CONTRASTE_MINIMO,
    CUERPO,
    FUENTES_TITULO,
    LIMITES,
    OVERLAY_MAX,
    OVERLAY_MIN,
    TEMA_POR_DEFECTO,
    nombreArchivo,
    slug,
    type CartaContenido,
    type Pagina,
    type TemaCarta,
  } from "#lib/carta/formato.ts";
  import {
    cargarFondo,
    cargarFuentes,
    contraste,
    descargarPng,
    dibujarPagina,
    exportarJpeg,
    maquetar,
    pintarFondo,
    type Maquetacion,
  } from "#lib/carta/render.ts";

  // «Escribir carta»: título, estrofas, fecha o firma y estilo. La carta se maqueta con el formato
  // estándar (docs/formato-cartas.md), se exporta una imagen 1080 × 1920 por página y se guarda junto
  // con su contenido, para poder volver a editarla.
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
    designId: string;
    titulo: string;
    paginas: Pagina[];
    fecha: string;
    firma: string;
    tema: Required<TemaCarta>;
    form: {
      name: string;
      createdForId: string;
      track: string;
      isPublic: boolean;
    };
  }
  const draftKey = `cartas-a-bris:carta-draft:${uid}`;

  let designs: FrameDesign[] = $state([]);
  let designId = $state(initialDesignId);
  let editingCardId = $state(initialCardId);
  let fondo: ImageBitmap | null = $state.raw(null);
  let loadingDesign = $state(false);
  let loadError: string | undefined = $state();
  let ready = $state(false);

  let titulo = $state("");
  let paginas: Pagina[] = $state([{ estrofas: [{ texto: "" }] }]);
  let fecha = $state(new Date().toISOString().slice(0, 10));
  let firma = $state("");
  let tema: Required<TemaCarta> = $state({ ...TEMA_POR_DEFECTO });
  let sinOverlay = $state(false);

  let name = $state("");
  let createdForId = $state("");
  let track = $state("");
  let currentTrack: string | null = $state(null);
  let isPublic = $state(false);
  let saving = $state(false);
  let saveError: string | undefined = $state();

  let maquetacion: Maquetacion | null = $state.raw(null);
  let contrasteActual: number | null = $state(null);
  let previews: HTMLCanvasElement[] = $state([]);
  let pendingDraft: Borrador | null = $state(null);

  const measure = () => document.createElement("canvas").getContext("2d")!;
  let renderTimer: ReturnType<typeof setTimeout> | undefined;
  let draftTimer: ReturnType<typeof setTimeout> | undefined;

  onMount(() => {
    (async () => {
      await cargarFuentes();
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
    clearTimeout(renderTimer);
    clearTimeout(draftTimer);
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
    titulo = content.titulo;
    paginas = content.paginas.map((p) => ({
      estrofas: p.estrofas.map((e) => ({
        encabezado: e.encabezado ?? "",
        texto: e.texto,
      })),
    }));
    fecha = content.fecha ?? "";
    firma = content.firma ?? "";
    tema = { ...TEMA_POR_DEFECTO, ...(content.tema ?? {}) };
    sinOverlay = tema.overlayOpacidad === 0;
    if (sinOverlay) tema.overlayOpacidad = TEMA_POR_DEFECTO.overlayOpacidad;
  }

  async function loadCard(id: string) {
    try {
      const response = await apiFetch(`/api/frames/finalized/${id}/editor`);
      if (!response.ok) throw new Error(await readApiError(response));
      const { frameFinalized, content } = await response.json();
      if (!content)
        throw new Error(
          "esta carta se hizo con el editor: ábrela desde «Abrir en el editor»",
        );
      designId = frameFinalized.designId;
      name = frameFinalized.name ?? "";
      createdForId = frameFinalized.createdFor ?? "";
      currentTrack = frameFinalized.trackId;
      isPublic = !!frameFinalized.isPublic;
      applyContent(content);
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
      return draft && Array.isArray(draft.paginas) ? draft : null;
    } catch {
      return null;
    }
  }

  function saveDraftSoon() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      if (editingCardId || !ready || pendingDraft) return;
      const hasText =
        titulo.trim() ||
        paginas.some((p) => p.estrofas.some((e) => e.texto.trim()));
      try {
        if (!hasText) return localStorage.removeItem(draftKey);
        const draft: Borrador = {
          designId,
          titulo,
          paginas: $state.snapshot(paginas),
          fecha,
          firma,
          tema: $state.snapshot(tema),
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
      version: 1,
      titulo: draft.titulo,
      paginas: draft.paginas,
      fecha: draft.fecha,
      firma: draft.firma,
      tema: draft.tema,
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

  function temaFinal(): TemaCarta {
    return { ...tema, overlayOpacidad: sinOverlay ? 0 : tema.overlayOpacidad };
  }

  function relayout() {
    maquetacion = maquetar(measure(), {
      titulo,
      paginas: $state.snapshot(paginas),
      fecha: fecha || null,
      firma: firma || null,
      tema: temaFinal(),
    });
  }

  async function redraw() {
    if (!maquetacion) return;
    await tick();
    maquetacion.paginas.forEach((_, i) => {
      if (previews[i]) dibujarPagina(previews[i], fondo, maquetacion!, i);
    });
    // Contraste del texto con el fondo (con overlay) en el área útil.
    const base = document.createElement("canvas");
    base.width = 1080;
    base.height = 1920;
    const t = { ...TEMA_POR_DEFECTO, ...temaFinal() };
    pintarFondo(base.getContext("2d")!, fondo, {
      ajuste: t.ajusteFondo,
      relleno: t.fondoRelleno,
      overlayColor: t.overlayColor,
      overlayOpacidad: t.overlayOpacidad,
    });
    contrasteActual = contraste(base, t.colorTexto);
  }

  $effect(() => {
    // Dependencias: todo el contenido, el estilo y el fondo.
    JSON.stringify([titulo, paginas, fecha, firma, tema, sinOverlay]);
    void fondo;
    void name;
    void createdForId;
    void track;
    void isPublic;
    clearTimeout(renderTimer);
    renderTimer = setTimeout(() => {
      relayout();
      redraw();
    }, 120);
    saveDraftSoon();
  });

  // --- Edición de páginas y estrofas ---

  const addEstrofa = (p: number) => paginas[p].estrofas.push({ texto: "" });
  function removeEstrofa(p: number, e: number) {
    paginas[p].estrofas.splice(e, 1);
    if (paginas[p].estrofas.length === 0 && paginas.length > 1)
      paginas.splice(p, 1);
    else if (paginas[p].estrofas.length === 0)
      paginas[p].estrofas.push({ texto: "" });
  }
  function addPagina() {
    if (paginas.length < LIMITES.paginas)
      paginas.push({ estrofas: [{ texto: "" }] });
  }
  /** Junta la página con la anterior (útil tras acortar un texto que se había repartido). */
  function joinPagina(p: number) {
    paginas[p - 1].estrofas.push(...paginas[p].estrofas);
    paginas.splice(p, 1);
  }

  function onDesignChange() {
    loadDesign(designId);
  }

  // --- Exportar y guardar ---

  function renderAll(): HTMLCanvasElement[] {
    return maquetacion!.paginas.map((_, i) => {
      const canvas = document.createElement("canvas");
      dibujarPagina(canvas, fondo, maquetacion!, i);
      return canvas;
    });
  }

  function fileId() {
    return editingCardId || slug(titulo);
  }

  async function downloadPng() {
    relayout();
    if (!maquetacion) return;
    const canvases = renderAll();
    for (const [i, canvas] of canvases.entries()) {
      descargarPng(
        canvas,
        nombreArchivo(fileId(), fecha, canvases.length > 1 ? i + 1 : undefined),
      );
      // Algunos navegadores bloquean varias descargas seguidas sin pausa.
      await new Promise((r) => setTimeout(r, 300));
    }
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    saveError = undefined;
    relayout();
    if (!designId || !fondo) {
      saveError = "Elige un diseño de fondo";
      return;
    }
    if (!maquetacion || maquetacion.errores.length > 0) {
      saveError = maquetacion?.errores.join(" ") ?? "Revisa la carta";
      return;
    }
    if (
      contrasteActual !== null &&
      contrasteActual < CONTRASTE_MINIMO &&
      !confirm(
        `El texto tiene poco contraste con el fondo (${contrasteActual.toFixed(1)}:1; el mínimo es ${CONTRASTE_MINIMO}:1) y puede leerse mal. ¿Guardar igualmente?`,
      )
    )
      return;

    saving = true;
    try {
      const blobs = await exportarJpeg(renderAll());
      const form = new FormData();
      const base = slug(titulo);
      form.set(
        "file",
        new File([blobs[0]], `${base}.jpg`, { type: "image/jpeg" }),
      );
      blobs.slice(1).forEach((blob, i) =>
        form.append(
          "pages",
          new File([blob], `${base}-p${i + 2}.jpg`, { type: "image/jpeg" }),
        ),
      );
      form.set("content", JSON.stringify(maquetacion.contenido));
      // Al volver a guardar una carta, el contenido sustituye a un posible estado del editor.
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

  <form class="wide-form" onsubmit={save}>
    <label>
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

    <label>
      Título<span class="text-red-500"> *</span>
      <input
        type="text"
        bind:value={titulo}
        maxlength={LIMITES.titulo}
        required
        placeholder="Ej. Eres"
      />
      <small>Una sola línea (unos 20 caracteres).</small>
    </label>

    {#each paginas as pagina, p (p)}
      <fieldset class="pagina">
        <legend>
          Página {p + 1}
          {#if p > 0}
            <button type="button" class="link" onclick={() => joinPagina(p)}
              >Unir con la anterior</button
            >
          {/if}
        </legend>
        {#each pagina.estrofas as estrofa, e (e)}
          <div class="estrofa">
            <input
              type="text"
              bind:value={estrofa.encabezado}
              maxlength={LIMITES.encabezado}
              placeholder="Encabezado (opcional)"
              aria-label={`Encabezado de la estrofa ${e + 1} de la página ${p + 1}`}
            />
            <textarea
              bind:value={estrofa.texto}
              maxlength={LIMITES.texto}
              rows="4"
              placeholder="Escribe la estrofa. Enter para cambiar de línea."
              aria-label={`Estrofa ${e + 1} de la página ${p + 1}`}
            ></textarea>
            <button
              type="button"
              class="link danger"
              onclick={() => removeEstrofa(p, e)}>Quitar estrofa</button
            >
          </div>
        {/each}
        <button type="button" onclick={() => addEstrofa(p)}>+ Estrofa</button>
      </fieldset>
    {/each}
    <button
      type="button"
      onclick={addPagina}
      disabled={paginas.length >= LIMITES.paginas}>+ Página</button
    >
    <small
      >Si el texto no cabe, primero se reduce (hasta {CUERPO.minSize} px) y después
      se reparte en más páginas automáticamente.</small
    >

    <div class="row">
      <label>
        Fecha
        <input type="date" bind:value={fecha} />
      </label>
      <label>
        Firma
        <input
          type="text"
          bind:value={firma}
          maxlength={LIMITES.firma}
          placeholder="Opcional"
        />
      </label>
    </div>

    <details class="estilo">
      <summary>Estilo</summary>
      <div class="row">
        <label>
          Fuente del título
          <select bind:value={tema.fontTitulo}>
            {#each FUENTES_TITULO as f (f)}
              <option value={f} style={`font-family: "${f}"`}>{f}</option>
            {/each}
          </select>
        </label>
        <label>
          Alineación del texto
          <select bind:value={tema.alineacion}>
            <option value="center">Centro</option>
            <option value="left">Izquierda</option>
          </select>
        </label>
        <label>
          Color del texto
          <input type="color" bind:value={tema.colorTexto} />
        </label>
      </div>
      <div class="row">
        <label>
          Color del overlay
          <input
            type="color"
            bind:value={tema.overlayColor}
            disabled={sinOverlay}
          />
        </label>
        <label>
          Opacidad del overlay: {Math.round(tema.overlayOpacidad * 100)} %
          <input
            type="range"
            min={OVERLAY_MIN}
            max={OVERLAY_MAX}
            step="0.01"
            bind:value={tema.overlayOpacidad}
            disabled={sinOverlay}
          />
        </label>
        <label class="checkbox">
          <input type="checkbox" bind:checked={sinOverlay} />
          Sin overlay (solo fondos lisos)
        </label>
      </div>
      <div class="row">
        <label>
          Ajuste del fondo
          <select bind:value={tema.ajusteFondo}>
            <option value="cover">Llenar la carta (recorta)</option>
            <option value="contain">Imagen entera (con relleno)</option>
          </select>
        </label>
        {#if tema.ajusteFondo === "contain"}
          <label>
            Color de relleno
            <input type="color" bind:value={tema.fondoRelleno} />
          </label>
        {/if}
      </div>
    </details>

    <section class="preview" aria-label="Vista previa">
      {#if !designId}
        <p class="placeholder">Elige un diseño para ver la carta</p>
      {:else if loadingDesign}
        <p class="placeholder">Cargando diseño…</p>
      {/if}
      <div class="pages">
        {#each maquetacion?.paginas ?? [] as _, i (i)}
          <figure class="carta">
            <canvas bind:this={previews[i]} width="1080" height="1920"
            ></canvas>
          </figure>
        {/each}
      </div>
      {#if maquetacion}
        {#each maquetacion.avisos as aviso (aviso)}
          <small class="aviso">{aviso}</small>
        {/each}
        {#each maquetacion.errores as err (err)}
          <small class="text-red-500">{err}</small>
        {/each}
      {/if}
      {#if contrasteActual !== null && contrasteActual < CONTRASTE_MINIMO}
        <small class="text-red-500"
          >Contraste bajo ({contrasteActual.toFixed(1)}:1, mínimo {CONTRASTE_MINIMO}:1):
          sube la opacidad del overlay, cambia el color del texto o elige otro
          fondo.</small
        >
      {/if}
    </section>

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
  </form>
</div>

<style>
  .carta-form {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 0 auto;
    max-width: 900px;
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
  .pagina button,
  .actions button {
    padding: 0.25rem 0.75rem;
    font-size: 0.9rem;
  }

  .pagina {
    border: 1px solid #2f4858;
    border-radius: 12px;
    padding: 8px 12px 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .pagina legend {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 0 6px;
  }

  .estrofa {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .estrofa textarea {
    font-family: "DM Sans", sans-serif;
  }

  button.link {
    border: none;
    background: none;
    padding: 0;
    font-size: 0.8rem;
    text-decoration: underline;
    align-self: flex-end;
  }

  .danger {
    color: #b91c1c;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }

  .row > label {
    flex: 1 1 160px;
  }

  .estilo {
    border: 1px solid #2f4858;
    border-radius: 12px;
    padding: 8px 12px;
  }

  .estilo summary {
    cursor: pointer;
  }

  .estilo[open] {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .preview {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-height: 120px;
  }

  .pages {
    display: flex;
    gap: 12px;
    overflow-x: auto;
    padding-bottom: 6px;
  }

  .pages .carta {
    flex: 0 0 auto;
    width: min(270px, 70vw);
    margin: 0;
    border-radius: 8px;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
  }

  .pages canvas {
    width: 100%;
    height: 100%;
    display: block;
  }

  .placeholder {
    color: #6b7280;
    text-align: center;
  }

  .aviso {
    color: #2f4858;
  }

  small {
    font-size: 0.75rem;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: center;
  }
</style>
