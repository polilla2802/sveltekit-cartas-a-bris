<script lang="ts">
  import Icon from "@iconify/svelte";
  import { tick } from "svelte";
  import {
    CATEGORIAS,
    FUENTES_GOOGLE,
    RECOMENDADAS,
    buscarFuente,
    type CategoriaFuente,
    type FuenteGoogle,
  } from "#lib/carta/fuentes.ts";
  import {
    familiaVistaPrevia,
    pedirVistaPrevia,
  } from "#lib/carta/google-fonts.ts";

  // Selector de fuente de Google Fonts: busca en el catálogo (src/lib/carta/fuentes-google.json), filtra
  // por categoría y escribe el nombre de cada fuente en ella misma. Muestra las fuentes de 60 en 60.
  interface Props {
    /** Familia elegida. */
    value: string;
    /** Nombre accesible del botón (p. ej. «Fuente del título»). */
    label: string;
    onchange: (familia: string) => void;
  }

  let { value, label, onchange }: Props = $props();

  type Filtro = "recomendadas" | "todas" | CategoriaFuente;
  const FILTROS: { id: Filtro; label: string }[] = [
    { id: "recomendadas", label: "Recomendadas" },
    { id: "todas", label: "Todas" },
    ...(Object.entries(CATEGORIAS) as [CategoriaFuente, string][]).map(
      ([id, label]) => ({ id, label }),
    ),
  ];
  const PASO = 60;
  const recomendadas = RECOMENDADAS.map(buscarFuente).filter(
    (f): f is FuenteGoogle => !!f,
  );

  let abierto = $state(false);
  let busqueda = $state("");
  let filtro: Filtro = $state("recomendadas");
  let limite = $state(PASO);
  let raiz: HTMLDivElement | undefined = $state();
  let campo: HTMLInputElement | undefined = $state();
  let boton: HTMLButtonElement | undefined = $state();

  const normalizar = (s: string) =>
    s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

  /** Al buscar con «Recomendadas», se busca en todas. */
  const lista = $derived.by(() => {
    const q = normalizar(busqueda);
    const base =
      filtro === "recomendadas"
        ? q
          ? FUENTES_GOOGLE
          : recomendadas
        : filtro === "todas"
          ? FUENTES_GOOGLE
          : FUENTES_GOOGLE.filter((f) => f.categoria === filtro);
    return q ? base.filter((f) => normalizar(f.familia).includes(q)) : base;
  });
  const visibles = $derived(lista.slice(0, limite));

  $effect(() => pedirVistaPrevia(value));

  async function abrir() {
    abierto = true;
    limite = PASO;
    await tick();
    campo?.focus();
  }

  function cerrar(devolverFoco: boolean) {
    abierto = false;
    busqueda = "";
    if (devolverFoco) boton?.focus();
  }

  function elegir(familia: string) {
    onchange(familia);
    cerrar(true);
  }

  function cambiarFiltro(f: Filtro) {
    filtro = f;
    limite = PASO;
  }

  // Abierto: se cierra al pulsar fuera o con Escape; las flechas recorren la lista.
  $effect(() => {
    if (!abierto) return;
    const fuera = (event: PointerEvent) => {
      if (raiz && !raiz.contains(event.target as Node)) cerrar(false);
    };
    const teclado = (event: KeyboardEvent) => {
      if (!raiz?.contains(document.activeElement)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cerrar(true);
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const opciones = [
        ...raiz.querySelectorAll<HTMLButtonElement>("button.opcion"),
      ];
      if (opciones.length === 0) return;
      event.preventDefault();
      const actual = opciones.indexOf(
        document.activeElement as HTMLButtonElement,
      );
      const siguiente =
        event.key === "ArrowDown"
          ? Math.min(opciones.length - 1, actual + 1)
          : actual - 1;
      if (siguiente < 0) campo?.focus();
      else opciones[siguiente].focus();
    };
    document.addEventListener("pointerdown", fuera, true);
    document.addEventListener("keydown", teclado, true);
    return () => {
      document.removeEventListener("pointerdown", fuera, true);
      document.removeEventListener("keydown", teclado, true);
    };
  });

  /** Pide la vista previa de la fuente cuando aparece en la lista. */
  function vistaPrevia(_: HTMLElement, familia: string) {
    pedirVistaPrevia(familia);
    return { update: (f: string) => pedirVistaPrevia(f) };
  }

  /** Muestra más fuentes al llegar al final de la lista. */
  function alFinal(nodo: HTMLElement) {
    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) limite += PASO;
      },
      { root: nodo.parentElement },
    );
    observador.observe(nodo);
    return { destroy: () => observador.disconnect() };
  }
</script>

<div class="selector-fuente" bind:this={raiz}>
  <button
    bind:this={boton}
    type="button"
    class="actual"
    aria-label={`${label}: ${value}`}
    aria-haspopup="dialog"
    aria-expanded={abierto}
    onclick={() => (abierto ? cerrar(false) : abrir())}
  >
    <span class="nombre" style:font-family={familiaVistaPrevia(value)}
      >{value}</span
    >
    <Icon icon="bi:chevron-down" />
  </button>

  {#if abierto}
    <div class="panel" role="dialog" aria-label={label}>
      <input
        bind:this={campo}
        type="search"
        placeholder="Buscar en Google Fonts…"
        aria-label="Buscar fuente"
        bind:value={busqueda}
        oninput={() => (limite = PASO)}
      />
      <div class="filtros" role="group" aria-label="Tipo de fuente">
        {#each FILTROS as f (f.id)}
          <button
            type="button"
            class="filtro"
            aria-pressed={filtro === f.id}
            onclick={() => cambiarFiltro(f.id)}>{f.label}</button
          >
        {/each}
      </div>
      <ul class="lista">
        {#each visibles as f (f.familia)}
          <li>
            <button
              type="button"
              class="opcion"
              aria-current={f.familia === value ? "true" : undefined}
              onclick={() => elegir(f.familia)}
              use:vistaPrevia={f.familia}
            >
              <span
                class="nombre"
                style:font-family={familiaVistaPrevia(f.familia)}
                >{f.familia}</span
              >
              <small>{CATEGORIAS[f.categoria]}</small>
            </button>
          </li>
        {:else}
          <li class="vacio">No hay ninguna fuente con «{busqueda}».</li>
        {/each}
        {#if visibles.length < lista.length}
          <li class="mas" use:alFinal>
            <button type="button" onclick={() => (limite += PASO)}
              >Ver más</button
            >
          </li>
        {/if}
      </ul>
      <small class="pie"
        >{lista.length}
        {lista.length === 1 ? "fuente" : "fuentes"} de Google Fonts</small
      >
    </div>
  {/if}
</div>

<style>
  .selector-fuente {
    position: relative;
    min-width: 0;
  }

  button.actual {
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: 220px;
    padding: 0.2rem 0.75rem;
    border-radius: 8px;
    background: #fff;
    color: #2f4858;
    font-weight: normal;
  }

  button.actual:hover,
  button.actual[aria-expanded="true"] {
    background: #fff2fa;
    color: #2f4858;
  }

  button.actual .nombre {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 1.15rem;
    letter-spacing: 0;
  }

  .panel {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    z-index: 20;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: min(340px, 86vw);
    padding: 10px;
    border: 1px solid #2f4858;
    border-radius: 12px;
    background: #fff;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
  }

  .filtros {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  button.filtro {
    padding: 0.1rem 0.6rem;
    font-size: 0.75rem;
    font-weight: normal;
  }

  button.filtro[aria-pressed="true"] {
    background: #2f4858;
    color: #fff;
  }

  .lista {
    max-height: 300px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  button.opcion {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    padding: 6px 8px;
    border: none;
    border-radius: 6px;
    background: none;
    color: #2f4858;
    font-weight: normal;
    text-align: left;
  }

  button.opcion:hover,
  button.opcion:focus-visible {
    border: none;
    background: rgba(224, 79, 95, 0.1);
    color: #2f4858;
  }

  button.opcion[aria-current="true"] {
    background: #fff2fa;
    outline: 1px solid #e04f5f;
  }

  button.opcion .nombre {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 22px;
    letter-spacing: 0;
  }

  button.opcion small {
    flex: 0 0 auto;
    font-size: 0.7rem;
    opacity: 0.7;
  }

  .vacio,
  .pie {
    font-size: 0.75rem;
  }

  .vacio {
    padding: 8px;
  }

  .mas {
    display: flex;
    justify-content: center;
    padding: 6px;
  }

  .mas button {
    padding: 0.1rem 0.8rem;
    font-size: 0.8rem;
  }
</style>
