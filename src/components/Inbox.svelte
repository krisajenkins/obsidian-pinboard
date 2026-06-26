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
  <div class="pinboard-inbox">
    <div class="pinboard-inbox-label">Off board</div>
    <div class="pinboard-inbox-cards">
      {#each cards as card (card.line)}
        <button
          class="pinboard-inbox-card pinboard-level-{card.level}"
          onclick={() => onplace?.(card.heading)}
          title="Add to board"
        >
          {card.heading}
        </button>
      {/each}
    </div>
    <div class="pinboard-inbox-actions">
      <button class="pinboard-inbox-action" onclick={() => onplaceall?.()} title="Add all cards to the board">Add all</button>
      <button class="pinboard-inbox-action" onclick={() => onremoveall?.()} title="Remove all cards from the board">Remove all</button>
    </div>
  </div>
{/if}
