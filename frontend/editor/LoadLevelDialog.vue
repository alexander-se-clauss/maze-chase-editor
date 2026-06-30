<script setup lang="ts">
defineProps<{
  hasUnsavedChanges: boolean;
  isBackendBusy: boolean;
  levelIds: string[];
  selectedLevelId: string;
}>();

defineEmits<{
  close: [];
  loadSelectedLevel: [];
  "update:selectedLevelId": [value: string];
}>();
</script>

<template>
  <div class="dialog-backdrop" role="presentation" @click.self="!isBackendBusy && $emit('close')">
    <section class="level-dialog" role="dialog" aria-modal="true" aria-labelledby="load-dialog-title">
      <header class="dialog-header">
        <h2 id="load-dialog-title">Load Level</h2>
        <button class="icon-button" type="button" title="Close" aria-label="Close" :disabled="isBackendBusy" @click="$emit('close')">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>

      <main class="dialog-content">
        <p v-if="hasUnsavedChanges" class="discard-warning">
          This will discard your unsaved changes.
        </p>
        <label>
          <span>Level</span>
        <select
          :disabled="isBackendBusy"
          :value="selectedLevelId"
          @change="$emit('update:selectedLevelId', ($event.target as HTMLSelectElement).value)"
        >
          <option
            v-for="levelId in levelIds"
            :key="levelId"
            :value="levelId"
          >
            {{ levelId }}
          </option>
        </select>
        </label>
      </main>

      <footer class="dialog-footer">
        <div class="footer-actions">
          <button class="secondary-button" type="button" :disabled="isBackendBusy" @click="$emit('close')">
            Cancel
          </button>
          <button
            class="primary-button"
            type="button"
            :disabled="isBackendBusy || selectedLevelId.length === 0"
            @click="$emit('loadSelectedLevel')"
          >
            {{ hasUnsavedChanges ? "Discard and load" : "Load" }}
          </button>
        </div>
      </footer>
    </section>
  </div>
</template>

<style scoped>
@import "./dialog.css";
</style>
