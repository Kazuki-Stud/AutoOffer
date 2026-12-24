<template>
    <div ref="rootEl" class="doc-export-menu">
        <button
            type="button"
            class="secondary-btn btn-xs doc-export-trigger"
            :disabled="disabled"
            aria-haspopup="menu"
            :aria-expanded="open ? 'true' : 'false'"
            @click="open = !open"
        >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>{{ label }}</span>
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
            </svg>
        </button>

        <div v-if="open" class="doc-export-popover" role="menu" aria-label="Export format">
            <button
                v-if="formats.includes('pdf')"
                type="button"
                role="menuitem"
                class="doc-export-item"
                @click="selectFormat('pdf')"
            >
                Export PDF
            </button>
            <button
                v-if="formats.includes('doc')"
                type="button"
                role="menuitem"
                class="doc-export-item"
                @click="selectFormat('doc')"
            >
                Export .doc
            </button>
            <button
                v-if="formats.includes('md')"
                type="button"
                role="menuitem"
                class="doc-export-item"
                @click="selectFormat('md')"
            >
                Export .md
            </button>
        </div>
    </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue';

defineProps({
    label: { type: String, default: 'Export' },
    disabled: { type: Boolean, default: false },
    formats: { type: Array, default: () => ['pdf', 'doc', 'md'] },
});

const emit = defineEmits(['export']);

const open = ref(false);
const rootEl = ref(null);

function selectFormat(fmt) {
    open.value = false;
    emit('export', fmt);
}

function onDocPointerDown(e) {
    if (open.value && rootEl.value && !rootEl.value.contains(e.target)) {
        open.value = false;
    }
}

function onKeyDown(e) {
    if (e.key === 'Escape' && open.value) {
        open.value = false;
    }
}

onMounted(() => {
    document.addEventListener('pointerdown', onDocPointerDown);
    window.addEventListener('keydown', onKeyDown);
});

onUnmounted(() => {
    document.removeEventListener('pointerdown', onDocPointerDown);
    window.removeEventListener('keydown', onKeyDown);
});
</script>
