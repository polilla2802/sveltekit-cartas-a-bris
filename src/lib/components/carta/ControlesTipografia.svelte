<script lang="ts">
  import Icon from "@iconify/svelte";
  import SelectorFuente from "./SelectorFuente.svelte";
  import {
    ESPACIADO,
    INTERLINEADO,
    type Tipografia,
  } from "#lib/carta/formato.ts";
  import {
    NOMBRE_PESO,
    buscarFuente,
    pesosDe,
    varianteDisponible,
  } from "#lib/carta/fuentes.ts";

  // Fuente (de Google Fonts), grosor, cursiva, mayúsculas, espaciado e interlineado de un texto de la
  // carta. Al cambiar de fuente, el grosor pasa al más cercano que tenga y la cursiva se quita si no la
  // tiene.
  interface Props {
    tipografia: Tipografia;
    /** De qué texto es, para las etiquetas: «del título», «de los subtítulos»… */
    de: string;
    onchange: (cambios: Partial<Tipografia>) => void;
  }

  let { tipografia, de, onchange }: Props = $props();

  const fuente = $derived(buscarFuente(tipografia.fuente));
  const pesos = $derived(pesosDe(tipografia.fuente, tipografia.cursiva));
  /** La cursiva se puede cambiar si la fuente existe con y sin ella. */
  const cursivaOpcional = $derived(
    !!fuente && fuente.pesos.length > 0 && fuente.pesosCursiva.length > 0,
  );

  function cambiarFuente(familia: string) {
    const v = varianteDisponible({ ...tipografia, fuente: familia });
    if (v) onchange(v);
  }

  function cambiarCursiva() {
    const v = varianteDisponible({
      ...tipografia,
      cursiva: !tipografia.cursiva,
    });
    if (v) onchange(v);
  }
</script>

<div class="tipografia">
  <div class="fila">
    <span class="etiqueta">Fuente</span>
    <SelectorFuente
      value={tipografia.fuente}
      label={`Fuente ${de}`}
      onchange={cambiarFuente}
    />
    <select
      class="peso"
      aria-label={`Grosor ${de}`}
      value={tipografia.peso}
      disabled={pesos.length < 2}
      onchange={(e) => onchange({ peso: Number(e.currentTarget.value) })}
    >
      {#each pesos as p (p)}
        <option value={p}>{NOMBRE_PESO[p] ?? p} ({p})</option>
      {/each}
    </select>
    <button
      type="button"
      class="alternar"
      aria-label={`Cursiva ${de}`}
      title={cursivaOpcional
        ? "Cursiva"
        : `${tipografia.fuente} no tiene ${tipografia.cursiva ? "versión normal" : "cursiva"}`}
      aria-pressed={tipografia.cursiva}
      disabled={!cursivaOpcional}
      onclick={cambiarCursiva}
    >
      <Icon icon="bi:type-italic" />
    </button>
    <button
      type="button"
      class="alternar"
      aria-label={`Mayúsculas ${de}`}
      title="Mayúsculas"
      aria-pressed={tipografia.mayusculas}
      onclick={() => onchange({ mayusculas: !tipografia.mayusculas })}
    >
      <Icon icon="bi:alphabet-uppercase" />
    </button>
  </div>
  <div class="fila">
    <label>
      Espaciado
      <input
        type="range"
        min={ESPACIADO.min}
        max={ESPACIADO.max}
        step="0.01"
        value={tipografia.espaciado}
        oninput={(e) => onchange({ espaciado: Number(e.currentTarget.value) })}
      />
      <span class="valor">{tipografia.espaciado.toFixed(2)} em</span>
    </label>
    <label>
      Interlineado
      <input
        type="range"
        min={INTERLINEADO.min}
        max={INTERLINEADO.max}
        step="0.05"
        value={tipografia.interlineado}
        oninput={(e) =>
          onchange({ interlineado: Number(e.currentTarget.value) })}
      />
      <span class="valor">{tipografia.interlineado.toFixed(2)}</span>
    </label>
  </div>
</div>

<style>
  .tipografia,
  .fila {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
  }

  .tipografia {
    flex-basis: 100%;
  }

  .fila {
    flex: 1 1 100%;
    gap: 8px;
  }

  .etiqueta,
  label {
    font-size: 0.9rem;
  }

  label {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  select.peso {
    width: auto;
    max-width: 170px;
    height: 32px;
    padding: 0 0.5rem;
    font-size: 0.85rem;
    border-radius: 8px;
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

  input[type="range"] {
    width: 110px;
    height: auto;
    padding: 0;
    background: none;
    accent-color: #e04f5f;
  }

  .valor {
    min-width: 4.2em;
    font-variant-numeric: tabular-nums;
  }
</style>
