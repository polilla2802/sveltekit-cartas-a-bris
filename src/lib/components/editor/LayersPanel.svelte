<script lang="ts" module>
  export interface Layer {
    /** Posición en el lienzo (0 = el de más atrás). */
    index: number;
    label: string;
    visible: boolean;
    locked: boolean;
    active: boolean;
  }

  export type LayerAction =
    "select" | "forward" | "backward" | "visible" | "lock" | "remove";
</script>

<script lang="ts">
  // Capas del editor: de arriba (delante) a abajo (detrás). Permite elegir, subir, bajar,
  // ocultar, bloquear y borrar cada objeto.

  interface Props {
    layers: Layer[];
    onaction: (index: number, action: LayerAction) => void;
  }

  let { layers, onaction }: Props = $props();
</script>

<details class="layers" open>
  <summary>Capas ({layers.length})</summary>
  {#if layers.length === 0}
    <small>Todavía no hay textos ni pegatinas.</small>
  {:else}
    <ul>
      {#each layers as layer, position (layer.index)}
        <li class:active={layer.active} class:hidden-layer={!layer.visible}>
          <button
            type="button"
            class="name"
            onclick={() => onaction(layer.index, "select")}
            disabled={layer.locked || !layer.visible}
            title={layer.locked
              ? "Bloqueada: desbloquéala para moverla"
              : "Seleccionar"}>{layer.label}</button
          >
          <button
            type="button"
            onclick={() => onaction(layer.index, "forward")}
            disabled={position === 0}
            title="Traer adelante"
            aria-label="Traer adelante">↑</button
          >
          <button
            type="button"
            onclick={() => onaction(layer.index, "backward")}
            disabled={position === layers.length - 1}
            title="Enviar atrás"
            aria-label="Enviar atrás">↓</button
          >
          <button
            type="button"
            onclick={() => onaction(layer.index, "visible")}
            title={layer.visible ? "Ocultar" : "Mostrar"}
            aria-label={layer.visible ? "Ocultar" : "Mostrar"}
            >{layer.visible ? "👁" : "🚫"}</button
          >
          <button
            type="button"
            onclick={() => onaction(layer.index, "lock")}
            title={layer.locked ? "Desbloquear" : "Bloquear"}
            aria-label={layer.locked ? "Desbloquear" : "Bloquear"}
            >{layer.locked ? "🔒" : "🔓"}</button
          >
          <button
            type="button"
            class="danger"
            onclick={() => onaction(layer.index, "remove")}
            title="Borrar"
            aria-label="Borrar">✕</button
          >
        </li>
      {/each}
    </ul>
  {/if}
</details>

<style>
  .layers {
    border: 1px solid #2f4858;
    border-radius: 12px;
    padding: 8px 12px;
  }

  summary {
    cursor: pointer;
    font-family: Apple, sans-serif;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 8px;
    max-height: 260px;
    overflow-y: auto;
  }

  li {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 2px 4px;
    border-radius: 6px;
  }

  li.active {
    background-color: #fde7d9;
  }

  li.hidden-layer .name {
    opacity: 0.5;
  }

  button {
    padding: 0.1rem 0.45rem;
    font-size: 0.85rem;
    line-height: 1.4;
  }

  .name {
    flex: 1;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    border: none;
    background: none;
  }

  small {
    font-size: 0.75rem;
  }
</style>
