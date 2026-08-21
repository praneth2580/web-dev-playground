export function PreviewBar() {
  return `
    <div
      class="h-10 bg-surface-container flex items-center justify-between gap-2 px-2 sm:px-4 z-10 border-b border-outline-variant shadow-sm shrink-0">
      <div class="flex items-center gap-2 sm:gap-4 min-w-0">
        <button
          type="button"
          data-action="open-file"
          class="text-[12px] sm:text-[13px] font-label font-medium text-on-surface flex items-center gap-1.5 hover:text-primary transition-colors min-w-0"
          title="Open media">
          <span id="media-icon" class="material-symbols-outlined text-[16px] text-primary shrink-0">image</span>
          <span id="media-name" class="truncate max-w-[28vw] sm:max-w-[200px]">demo_city.png</span>
        </button>
        <div class="hidden sm:block h-3 w-px bg-outline-variant shrink-0"></div>
        <span id="media-resolution" class="hidden sm:inline text-[11px] font-label text-on-surface-variant font-mono">800x450</span>
        <div class="hidden md:block h-3 w-px bg-outline-variant shrink-0"></div>
        <span id="media-fps" class="hidden md:inline text-[11px] font-label text-on-surface-variant font-mono">24 FPS</span>
      </div>
      <div class="flex items-center gap-1 sm:gap-2 shrink-0">
        <button
          type="button"
          data-action="toggle-mask-overlay"
          id="overlay-btn"
          class="touch-target flex items-center justify-center sm:justify-start gap-1 rounded px-2 h-9 text-[11px] font-label text-on-surface-variant hover:text-on-surface hover:bg-outline-variant transition-colors"
          title="Show / hide mask outlines">
          <span id="overlay-icon" class="material-symbols-outlined text-[18px]">visibility</span>
          <span class="hidden sm:inline">Outline</span>
        </button>
        <button
          type="button"
          data-action="toggle-compare"
          id="compare-btn"
          class="touch-target flex items-center justify-center sm:justify-start gap-1 rounded px-2 h-9 text-[11px] font-label text-on-surface-variant hover:text-on-surface hover:bg-outline-variant transition-colors"
          title="Before / after compare (hold C)">
          <span class="material-symbols-outlined text-[18px]">compare</span>
          <span class="hidden sm:inline">Compare</span>
        </button>
        <button
          type="button"
          data-action="zoom-cycle"
          class="touch-target flex items-center bg-surface-container-highest rounded px-2 h-9 cursor-pointer hover:bg-outline-variant transition-colors group">
          <span id="zoom-label" class="text-[11px] font-mono text-on-surface sm:mr-1 group-hover:text-primary transition-colors">100%</span>
          <span class="material-symbols-outlined text-[14px] text-on-surface-variant hidden sm:inline">expand_more</span>
        </button>
      </div>
    </div>
  `;
}
