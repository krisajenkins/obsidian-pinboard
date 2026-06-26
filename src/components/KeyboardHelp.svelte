<script lang="ts">
  import { Platform } from "obsidian";
  import { formatKeymapEntries, type Keymap } from "../keymap";
  import type { FormattedShortcut } from "../keymap";
  import { fade } from "svelte/transition";

  interface Props {
    keymaps: Keymap[];
    extraHints?: FormattedShortcut[];
    onclose?: () => void;
  }

  let { keymaps, extraHints = [], onclose }: Props = $props();

  let entries = $derived([
    ...keymaps.flatMap((km) => formatKeymapEntries(km, Platform.isMacOS)),
    ...extraHints,
  ]);

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === "Escape" || e.key === "?") {
      e.preventDefault();
      e.stopPropagation();
      onclose?.();
    }
  }

  function handleBackdropClick() {
    onclose?.();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="pinboard-help-backdrop"
  transition:fade={{ duration: 150 }}
  onclick={handleBackdropClick}
  onkeydown={handleKeydown}
  role="dialog"
  tabindex="-1"
>
  <div class="pinboard-keyboard-help" role="presentation" onclick={(e) => e.stopPropagation()}>
    <div class="pinboard-keyboard-help-title">Keyboard Shortcuts</div>
    {#each entries as entry (entry.key + entry.description)}
      <div class="pinboard-keyboard-help-row">
        <kbd class="pinboard-keyboard-help-key">{entry.key}</kbd>
        <span class="pinboard-keyboard-help-desc">{entry.description}</span>
      </div>
    {/each}
  </div>
</div>
