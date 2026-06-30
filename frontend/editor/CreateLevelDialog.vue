<script setup lang="ts">
import { computed, ref } from "vue";

const MIN_BOARD_DIMENSION = 15;
const MAX_BOARD_DIMENSION = 1000;
const MIN_GENERATE_SIZE = 15;
const MAX_GENERATE_SIZE = 1000;

const props = defineProps<{
  hasUnsavedChanges: boolean;
  isBackendBusy: boolean;
}>();

const emit = defineEmits<{
  close: [];
  createLocalLevel: [width: number, height: number];
  generateLocalLevel: [seed: number, size: number];
}>();

type CreateMode = "blank" | "generate";

const mode = ref<CreateMode>("blank");
const newBoardWidth = ref(23);
const newBoardHeight = ref(42);
const generateSeed = ref(1);
const generateSize = ref(100);

const canCreateLocalBoard = computed(() => (
  isValidBoardDimension(newBoardWidth.value) &&
  isValidBoardDimension(newBoardHeight.value)
));
const canGenerateBoard = computed(() => (
  Number.isInteger(generateSeed.value) &&
  Number.isInteger(generateSize.value) &&
  generateSize.value >= MIN_GENERATE_SIZE &&
  generateSize.value <= MAX_GENERATE_SIZE
));

function submitBlank(): void {
  if (props.isBackendBusy || !canCreateLocalBoard.value) {
    return;
  }
  emit("createLocalLevel", newBoardWidth.value, newBoardHeight.value);
}

function submitGenerate(): void {
  if (props.isBackendBusy || !canGenerateBoard.value) {
    return;
  }
  emit("generateLocalLevel", generateSeed.value, generateSize.value);
}

function isValidBoardDimension(value: number): boolean {
  return (
    Number.isInteger(value) &&
    value >= MIN_BOARD_DIMENSION &&
    value <= MAX_BOARD_DIMENSION
  );
}
</script>

<template>
  <div class="dialog-backdrop" role="presentation" @click.self="!isBackendBusy && $emit('close')">
    <section class="level-dialog" role="dialog" aria-modal="true" aria-labelledby="create-dialog-title">
      <header class="dialog-header">
        <h2 id="create-dialog-title">New Level</h2>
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
        <div class="mode-switch" role="group" aria-label="Level source">
          <button
            type="button"
            :class="{ active: mode === 'blank' }"
            :disabled="isBackendBusy"
            @click="mode = 'blank'"
          >
            Blank level
          </button>
          <button
            type="button"
            :class="{ active: mode === 'generate' }"
            :disabled="isBackendBusy"
            @click="mode = 'generate'"
          >
            Generate
          </button>
        </div>

        <div v-if="mode === 'blank'" class="form-row">
          <label>
            <span>Columns</span>
            <input
              inputmode="numeric"
              max="1000"
              min="15"
              type="number"
              :disabled="isBackendBusy"
              v-model.number="newBoardWidth"
            />
          </label>
          <label>
            <span>Rows</span>
            <input
              inputmode="numeric"
              max="1000"
              min="15"
              type="number"
              :disabled="isBackendBusy"
              v-model.number="newBoardHeight"
            />
          </label>
        </div>

        <div v-else class="form-row">
          <label>
            <span>Seed</span>
            <input
              inputmode="numeric"
              step="1"
              type="number"
              :disabled="isBackendBusy"
              v-model.number="generateSeed"
            />
          </label>
          <label>
            <span>Size</span>
            <input
              inputmode="numeric"
              max="1000"
              min="15"
              step="1"
              type="number"
              :disabled="isBackendBusy"
              v-model.number="generateSize"
            />
          </label>
        </div>
      </main>

      <footer class="dialog-footer">
        <button class="secondary-button" type="button" :disabled="isBackendBusy" @click="$emit('close')">
          Cancel
        </button>
        <button
          v-if="mode === 'blank'"
          class="primary-button"
          type="button"
          :disabled="isBackendBusy || !canCreateLocalBoard"
          @click="submitBlank"
        >
          {{ hasUnsavedChanges ? "Discard and create" : "Create" }}
        </button>
        <button
          v-else
          class="primary-button"
          type="button"
          :disabled="isBackendBusy || !canGenerateBoard"
          @click="submitGenerate"
        >
          {{ hasUnsavedChanges ? "Discard and generate" : "Generate" }}
        </button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
@import "./dialog.css";
</style>
