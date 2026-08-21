const CHECKERBOARD =
  "repeating-linear-gradient(45deg, #18181b 25%, transparent 25%, transparent 75%, #18181b 75%, #18181b), repeating-linear-gradient(45deg, #18181b 25%, #121215 25%, #121215 75%, #18181b 75%, #18181b)";

export function VideoPreview() {
  return `
    <div
      id="preview-stage-wrap"
      class="flex-1 relative overflow-hidden flex items-center justify-center"
      style="background-image: ${CHECKERBOARD}; background-position: 0 0, 10px 10px; background-size: 20px 20px;">
      <div
        id="preview-stage"
        class="relative bg-surface-container-lowest shadow-2xl rounded-sm overflow-hidden"
        style="width: 800px; height: 450px;">
        <video id="media-video" class="hidden absolute inset-0 w-full h-full object-fill" playsinline></video>
        <img id="media-image" class="absolute inset-0 w-full h-full object-fill" alt="" draggable="false" />
        <canvas id="preview-canvas" class="absolute inset-0 w-full h-full pointer-events-none"></canvas>
        <div id="mask-overlay" class="absolute inset-0"></div>
        <div id="brush-cursor" class="absolute pointer-events-none hidden rounded-full border border-primary/80"></div>
        <div
          id="compare-divider"
          class="absolute top-0 bottom-0 w-0.5 bg-primary hidden z-20 cursor-ew-resize"
          style="left: 50%;">
          <div
            class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center shadow-lg">
            <span class="material-symbols-outlined text-[14px]">drag_handle</span>
          </div>
          <span
            class="absolute top-3 left-2 text-[9px] font-mono uppercase tracking-wider text-primary bg-surface-container-lowest/80 px-1 rounded">
            Before
          </span>
          <span
            class="absolute top-3 right-2 translate-x-full text-[9px] font-mono uppercase tracking-wider text-tertiary bg-surface-container-lowest/80 px-1 rounded">
            After
          </span>
        </div>
        <div
          id="cursor-coords"
          class="absolute pointer-events-none flex items-center gap-1.5 hidden">
          <span
            class="material-symbols-outlined text-[16px] text-primary"
            style="text-shadow: 0 1px 2px rgba(0,0,0,0.8);">mouse</span>
          <div
            class="bg-surface-container-lowest/80 backdrop-blur text-[10px] font-mono text-on-surface px-1.5 py-0.5 rounded shadow-sm border border-outline-variant">
            X:<span id="cursor-x" class="text-primary">0</span>
            Y:<span id="cursor-y" class="text-primary">0</span>
          </div>
        </div>
      </div>
      <input id="file-input" type="file" accept="image/*,video/*" class="hidden" />
    </div>
  `;
}
