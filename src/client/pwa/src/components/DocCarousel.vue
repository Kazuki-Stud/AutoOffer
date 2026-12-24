<template>
    <div class="doc-carousel">
        <div
            class="doc-carousel-stage"
            @touchstart.passive="onTouchStart"
            @touchend.passive="onTouchEnd"
        >
            <button
                v-if="items.length > 1"
                type="button"
                class="doc-carousel-arrow doc-carousel-arrow--prev"
                aria-label="Previous document"
                @click="prev"
            >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="m15 18-6-6 6-6" />
                </svg>
            </button>

            <div class="doc-carousel-frame-wrap">
                <iframe
                    v-if="currentHtml"
                    :srcdoc="currentHtml"
                    :title="currentTitle || 'Document Preview'"
                    class="apply-pdf-preview-frame"
                    @load="fitFrameHeight"
                ></iframe>
            </div>

            <button
                v-if="items.length > 1"
                type="button"
                class="doc-carousel-arrow doc-carousel-arrow--next"
                aria-label="Next document"
                @click="next"
            >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="m9 18 6-6-6-6" />
                </svg>
            </button>
        </div>

        <div class="doc-carousel-footer">
            <div class="doc-carousel-meta">
                <strong class="doc-carousel-title">{{ currentTitle }}</strong>
                <span v-if="currentSubtitle" class="status-msg">{{ currentSubtitle }}</span>
            </div>

            <div v-if="items.length > 1" class="doc-carousel-indicators">
                <div class="doc-carousel-dots" role="tablist" aria-label="Select document">
                    <button
                        v-for="(item, idx) in items"
                        :key="item.id || idx"
                        type="button"
                        role="tab"
                        class="doc-carousel-dot"
                        :class="{ active: idx === currentIndex }"
                        :aria-selected="idx === currentIndex ? 'true' : 'false'"
                        :aria-label="`Document ${idx + 1} of ${items.length}`"
                        @click="goTo(idx)"
                    ></button>
                </div>
                <span class="doc-carousel-counter">{{ currentIndex + 1 }} / {{ items.length }}</span>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';

const props = defineProps({
    items: { type: Array, default: () => [] },
    selectedId: { type: String, default: '' },
    renderHtmlFn: { type: Function, required: true },
    getTitleFn: { type: Function, default: (item) => item?.title || 'Document' },
    getSubtitleFn: { type: Function, default: () => '' },
});

const emit = defineEmits(['update:selectedId']);

const currentIndex = ref(0);
let touchStartX = 0;

watch(
    () => [props.selectedId, props.items],
    () => {
        if (!props.items.length) {
            currentIndex.value = 0;
            return;
        }
        const idx = props.selectedId ? props.items.findIndex((x) => x.id === props.selectedId) : 0;
        currentIndex.value = idx >= 0 ? idx : 0;
    },
    { immediate: true }
);

const currentItem = computed(() => props.items[currentIndex.value] || null);
const currentHtml = computed(() => (currentItem.value ? props.renderHtmlFn(currentItem.value) : ''));
const currentTitle = computed(() => (currentItem.value ? props.getTitleFn(currentItem.value) : ''));
const currentSubtitle = computed(() => (currentItem.value ? props.getSubtitleFn(currentItem.value) : ''));

function goTo(idx) {
    if (!props.items.length) return;
    const wrapped = (idx + props.items.length) % props.items.length;
    currentIndex.value = wrapped;
    const target = props.items[wrapped];
    if (target?.id) emit('update:selectedId', target.id);
}

function prev() {
    goTo(currentIndex.value - 1);
}

function next() {
    goTo(currentIndex.value + 1);
}

function onTouchStart(e) {
    touchStartX = e.changedTouches?.[0]?.clientX ?? 0;
}

function onTouchEnd(e) {
    if (props.items.length <= 1) return;
    const endX = e.changedTouches?.[0]?.clientX ?? 0;
    const dx = endX - touchStartX;
    if (dx > 45) prev();
    else if (dx < -45) next();
}

function fitFrameHeight(event) {
    const iframe = event?.target;
    if (!iframe) return;
    try {
        const doc = iframe.contentDocument || iframe.contentWindow?.document;
        const body = doc?.body;
        const html = doc?.documentElement;
        if (body && html) {
            const h = Math.max(body.scrollHeight, html.scrollHeight);
            if (h > 0) iframe.style.height = `${h + 14}px`;
        }
    } catch {
        // ignore cross-origin frame restrictions
    }
}
</script>
