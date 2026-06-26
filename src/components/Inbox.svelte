<script lang="ts">
  import type { Card } from "../types";

  interface Props {
    cards: Card[];
    onplace?: (heading: string) => void;
    onplaceall?: () => void;
    onremoveall?: () => void;
  }

  let { cards, onplace, onplaceall, onremoveall }: Props = $props();
</script>

{#if cards.length > 0}
  <div class="graphs-inbox">
    <div class="graphs-inbox-label">Off board</div>
    <div class="graphs-inbox-cards">
      {#each cards as card (card.line)}
        <button
          class="graphs-inbox-card graphs-level-{card.level}"
          onclick={() => onplace?.(card.heading)}
          title="Add to board"
        >
          {card.heading}
        </button>
      {/each}
    </div>
    <div class="graphs-inbox-actions">
      <button class="graphs-inbox-action" onclick={() => onplaceall?.()} title="Add all cards to the board">Add all</button>
      <button class="graphs-inbox-action" onclick={() => onremoveall?.()} title="Remove all cards from the board">Remove all</button>
    </div>
  </div>
{/if}
