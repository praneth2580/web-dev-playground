export function Transport() {
  return `
    <div id="transport" class="h-[4.5rem] sm:h-24 bg-surface-container-low border-t border-outline-variant flex flex-col shrink-0">
      <div class="flex items-center justify-between px-2 sm:px-4 h-11 sm:h-10 border-b border-outline-variant/50 gap-2">
        <div class="flex items-center gap-1 sm:gap-2 min-w-0">
          <button
            type="button"
            data-action="skip-prev"
            class="touch-target w-9 h-9 flex items-center justify-center rounded hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-colors">
            <span class="material-symbols-outlined text-[20px]">skip_previous</span>
          </button>
          <button
            type="button"
            data-action="toggle-play"
            id="play-btn"
            class="touch-target w-10 h-10 flex items-center justify-center rounded-full bg-primary text-on-primary hover:bg-primary/90 transition-colors shadow-sm">
            <span id="play-icon" class="material-symbols-outlined text-[22px]" style="font-variation-settings: 'FILL' 1;">play_arrow</span>
          </button>
          <button
            type="button"
            data-action="skip-next"
            class="touch-target w-9 h-9 flex items-center justify-center rounded hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-colors">
            <span class="material-symbols-outlined text-[20px]">skip_next</span>
          </button>
          <div class="hidden sm:block h-4 w-px bg-outline-variant mx-1"></div>
          <span id="timecode-current" class="text-[11px] sm:text-[12px] font-mono text-primary tabular-nums">00:00:04:12</span>
          <span id="timecode-duration" class="hidden xs:inline text-[11px] sm:text-[12px] font-mono text-on-surface-variant tabular-nums">/ 00:01:30:00</span>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-action="apply-erase"
            class="touch-target px-2.5 h-9 flex items-center gap-1 rounded bg-surface-container-high hover:bg-outline-variant transition-colors text-[11px] font-label text-on-surface-variant">
            <span class="material-symbols-outlined text-[16px]">auto_awesome</span>
            <span class="hidden sm:inline">Apply Erase</span>
            <span class="sm:hidden">Erase</span>
          </button>
          <span id="erase-status" class="hidden md:inline text-[11px] font-label text-on-surface-variant truncate max-w-[140px]"></span>
        </div>
      </div>
      <div id="timeline-scrub" class="flex-1 relative mx-3 sm:mx-4 my-1.5 sm:my-2 group cursor-pointer touch-none">
        <div
          id="timeline-markers"
          class="absolute top-0 left-0 right-0 h-3 hidden sm:flex justify-between text-[9px] font-mono text-on-surface-variant/50 pointer-events-none">
        </div>
        <div
          class="absolute bottom-1 left-0 right-0 h-3 sm:h-2 bg-surface-container-highest rounded-full overflow-hidden shadow-inner">
          <div id="timeline-progress" class="absolute h-full bg-primary/30 w-0"></div>
        </div>
        <div id="playhead" class="absolute top-1 sm:top-2 bottom-0 w-0.5 bg-primary z-10" style="left: 0%;">
          <div
            class="absolute -top-1 -left-2 w-4 h-4 rounded-full bg-primary border-2 border-surface-container-low sm:w-0 sm:h-0 sm:rounded-none sm:border-0 sm:border-l-[6px] sm:border-r-[6px] sm:border-t-[8px] sm:border-transparent sm:border-t-primary sm:-left-1.5">
          </div>
        </div>
      </div>
    </div>
  `;
}
