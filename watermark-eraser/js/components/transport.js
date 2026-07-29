export function Transport() {
  return `
    <div id="transport" class="h-24 bg-surface-container-low border-t border-outline-variant flex flex-col shrink-0">
      <div class="flex items-center justify-between px-4 h-10 border-b border-outline-variant/50">
        <div class="flex items-center gap-2">
          <button
            type="button"
            data-action="skip-prev"
            class="w-7 h-7 flex items-center justify-center rounded hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-colors">
            <span class="material-symbols-outlined text-[18px]">skip_previous</span>
          </button>
          <button
            type="button"
            data-action="toggle-play"
            id="play-btn"
            class="w-8 h-8 flex items-center justify-center rounded-full bg-primary text-on-primary hover:bg-primary/90 transition-colors shadow-sm">
            <span id="play-icon" class="material-symbols-outlined text-[20px]" style="font-variation-settings: 'FILL' 1;">play_arrow</span>
          </button>
          <button
            type="button"
            data-action="skip-next"
            class="w-7 h-7 flex items-center justify-center rounded hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-colors">
            <span class="material-symbols-outlined text-[18px]">skip_next</span>
          </button>
          <div class="h-4 w-px bg-outline-variant mx-2"></div>
          <span id="timecode-current" class="text-[12px] font-mono text-primary">00:00:04:12</span>
          <span id="timecode-duration" class="text-[12px] font-mono text-on-surface-variant">/ 00:01:30:00</span>
        </div>
        <div class="flex items-center gap-3">
          <button
            type="button"
            data-action="apply-erase"
            class="px-2 py-1 flex items-center gap-1 rounded bg-surface-container-high hover:bg-outline-variant transition-colors text-[11px] font-label text-on-surface-variant">
            <span class="material-symbols-outlined text-[14px]">auto_awesome</span>
            Apply Erase
          </button>
          <span id="erase-status" class="text-[11px] font-label text-on-surface-variant"></span>
        </div>
      </div>
      <div id="timeline-scrub" class="flex-1 relative mx-4 my-2 group cursor-pointer">
        <div
          id="timeline-markers"
          class="absolute top-0 left-0 right-0 h-3 flex justify-between text-[9px] font-mono text-on-surface-variant/50 pointer-events-none">
        </div>
        <div
          class="absolute bottom-1 left-0 right-0 h-2 bg-surface-container-highest rounded-full overflow-hidden shadow-inner">
          <div id="timeline-progress" class="absolute h-full bg-primary/30 w-0"></div>
        </div>
        <div id="playhead" class="absolute top-2 bottom-0 w-px bg-primary z-10" style="left: 0%;">
          <div
            class="absolute -top-1 -left-1.5 w-0 h-0 border-l-[6px] border-r-[6px] border-t-[8px] border-transparent border-t-primary">
          </div>
        </div>
      </div>
    </div>
  `;
}
