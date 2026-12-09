<script setup lang="ts">
defineProps<{ title: string; description: string }>()
</script>
<template>
  <div class="tool-sheet">
    <header class="sheet-heading">
      <h2>{{ title }}</h2>
      <p>{{ description }}</p>
      <div class="sheet-sample"><slot name="sample" /></div>
    </header>
    <div class="sheet-fields"><slot /></div>
  </div>
</template>
<style scoped>
.tool-sheet { display: grid; grid-template-columns: minmax(0, .8fr) minmax(0, 1.35fr); align-items: start; gap: clamp(24px, 5vw, 64px); max-width: 960px; margin-inline: auto; }
.sheet-heading { min-width: 0; padding: 22px 0; border-top: 2px solid var(--accent); }
.sheet-heading h2 { margin: 0; font: 650 clamp(32px, 3.8vw, 48px)/1.22 var(--serif); color: var(--text-h); }
.sheet-heading p { margin: 14px 0 24px; font-size: .93rem; line-height: 1.85; color: var(--text); }
.sheet-sample { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px 16px; padding-block: 14px; border-block: 1px solid var(--border); color: var(--text-h); overflow-wrap: anywhere; }
.sheet-sample :deep(strong) { font: 550 clamp(22px, 3vw, 34px)/1.25 var(--serif); font-variant-numeric: tabular-nums; }
.sheet-sample :deep(span) { font-size: .8rem; }
.sheet-fields { min-width: 0; }
@media (max-width: 760px) {
  .tool-sheet { grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .sheet-heading { padding: 14px 0 0; }
  .sheet-heading h2 { font-size: 30px; }
  .sheet-heading p { margin: 8px 0 12px; font-size: .875rem; }
  .sheet-sample { padding: 8px 0; border-bottom: 0; }
}
</style>
