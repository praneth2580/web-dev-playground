export function PreviewBar() {
  return `
    <div
      class="h-10 bg-surface-container flex items-center justify-between px-4 z-10 border-b border-outline-variant shadow-sm shrink-0">
      <div class="flex items-center gap-4">
        <button
          type="button"
          data-action="open-file"
          class="text-[13px] font-label font-medium text-on-surface flex items-center gap-2 hover:text-primary transition-colors"
          title="Open media">
          <span id="media-icon" class="material-symbols-outlined text-[16px] text-primary">image</span>
          <span id="media-name">demo_city.png</span>
        </button>
        <div class="h-3 w-px bg-outline-variant"></div>
        <span id="media-resolution" class="text-[11px] font-label text-on-surface-variant font-mono">800x450</span>
        <div class="h-3 w-px bg-outline-variant"></div>
        <span id="media-fps" class="text-[11px] font-label text-on-surface-variant font-mono">24 FPS</span>
      </div>
      <div class="flex items-center gap-3">
        <button
          type="button"
          data-action="toggle-compare"
          id="compare-btn"
          class="flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-label text-on-surface-variant hover:text-on-surface hover:bg-outline-variant transition-colors"
          title="Before / after compare (hold C)">
          <span class="material-symbols-outlined text-[16px]">compare</span>
          <span>Compare</span>
        </button>
        <button
          type="button"
          data-action="zoom-cycle"
          class="flex items-center bg-surface-container-highest rounded px-2 py-1 cursor-pointer hover:bg-outline-variant transition-colors group">
          <span id="zoom-label" class="text-[11px] font-mono text-on-surface mr-2 group-hover:text-primary transition-colors">100%</span>
          <span class="material-symbols-outlined text-[14px] text-on-surface-variant">expand_more</span>
        </button>
      </div>
    </div>
  `;
}
