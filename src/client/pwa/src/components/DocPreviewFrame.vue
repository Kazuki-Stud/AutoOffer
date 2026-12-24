<template>
    <div class="doc-carousel">
        <div class="doc-carousel-stage">
            <div class="doc-carousel-frame-wrap">
                <iframe
                    v-if="html"
                    :srcdoc="html"
                    :title="frameTitle || title || 'Document Preview'"
                    class="apply-pdf-preview-frame"
                    @load="fitFrameHeight"
                ></iframe>
            </div>
        </div>

        <div v-if="title || subtitle" class="doc-carousel-footer">
            <div class="doc-carousel-meta">
                <strong v-if="title" class="doc-carousel-title">{{ title }}</strong>
                <span v-if="subtitle" class="status-msg">{{ subtitle }}</span>
            </div>
        </div>
    </div>
</template>

<script setup>
defineProps({
    html: { type: String, default: '' },
    title: { type: String, default: '' },
    subtitle: { type: String, default: '' },
    frameTitle: { type: String, default: 'Document Preview' },
});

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
