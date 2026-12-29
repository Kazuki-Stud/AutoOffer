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

        <div v-if="title || subtitle || (canRenameFile && fileName)" class="doc-carousel-footer">
            <div class="doc-carousel-meta">
                <strong v-if="title" class="doc-carousel-title">{{ title }}</strong>
                <span v-if="subtitle" class="status-msg">{{ subtitle }}</span>
            </div>
            <div v-if="canRenameFile && fileName" class="doc-file-rename-box">
                <form v-if="editingName" class="doc-file-rename-form" @submit.prevent="commitRename">
                    <input
                        v-model="draftName"
                        type="text"
                        class="inline-notes-input doc-file-rename-input"
                        aria-label="New file name"
                        @keydown.escape.prevent="cancelRename"
                    />
                    <button type="submit" class="primary-btn btn-xs">Save</button>
                    <button type="button" class="secondary-btn btn-xs" @click="cancelRename">Cancel</button>
                </form>
                <div v-else class="doc-file-rename-form">
                    <span class="status-msg">File: <code>{{ fileName }}</code></span>
                    <button type="button" class="secondary-btn btn-xs" aria-label="Rename file" @click="startRename">
                        Rename
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref } from 'vue';

const props = defineProps({
    html: { type: String, default: '' },
    title: { type: String, default: '' },
    subtitle: { type: String, default: '' },
    frameTitle: { type: String, default: 'Document Preview' },
    fileName: { type: String, default: '' },
    canRenameFile: { type: Boolean, default: false },
});

const emit = defineEmits(['rename-file']);

const editingName = ref(false);
const draftName = ref('');

function startRename() {
    draftName.value = props.fileName || '';
    editingName.value = true;
}

function cancelRename() {
    editingName.value = false;
    draftName.value = '';
}

function commitRename() {
    const cleaned = draftName.value
        .replace(/[\\/:*?"<>|]+/g, '_')
        .replace(/^\.+/, '')
        .trim();
    if (!cleaned) return;
    const extMatch = (props.fileName || '').match(/(\.[a-z0-9]+)$/i);
    const hasExt = /\.[a-z0-9]+$/i.test(cleaned);
    const finalName = hasExt || !extMatch ? cleaned : `${cleaned}${extMatch[1]}`;
    editingName.value = false;
    if (finalName !== props.fileName) {
        emit('rename-file', finalName);
    }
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
