export function Header() {
  return `
    <header
      class="fixed top-0 left-0 md:left-16 right-0 h-12 bg-surface-container-lowest/90 backdrop-blur-md z-40 flex items-center justify-between px-3 sm:px-6 border-b border-outline-variant safe-top">
      <div class="flex items-center gap-2 sm:gap-4 min-w-0">
        <span class="text-sm font-headline font-bold tracking-tight text-on-surface uppercase shrink-0">MaskEdit</span>
        <div class="hidden sm:block h-4 w-[1px] bg-outline-variant shrink-0"></div>
        <div class="hidden sm:flex items-center gap-2 min-w-0">
          <span class="w-2 h-2 rounded-full bg-tertiary shrink-0"></span>
          <span class="text-[11px] font-label text-on-surface-variant uppercase tracking-widest truncate">
            <span id="project-name">Untitled_Sequence_01</span>
          </span>
        </div>
      </div>
      <div class="flex items-center gap-2 sm:gap-4 shrink-0">
        <button
          type="button"
          data-action="toggle-props"
          class="lg:hidden flex items-center justify-center w-9 h-9 rounded bg-secondary-container text-on-secondary-container"
          title="Properties"
          aria-label="Properties">
          <span class="material-symbols-outlined text-[18px]">tune</span>
        </button>
        <button
          type="button"
          data-action="open-file"
          class="flex items-center gap-1.5 px-2.5 sm:px-3 h-9 rounded bg-secondary-container text-[11px] font-label text-on-secondary-container hover:bg-surface-container-highest transition-colors">
          <span class="material-symbols-outlined text-[16px]">upload_file</span>
          <span class="hidden xs:inline sm:inline">Open</span>
        </button>
        <button
          type="button"
          data-action="export"
          class="px-3 sm:px-4 h-9 rounded bg-primary text-[11px] font-label text-on-primary font-bold uppercase tracking-wider hover:opacity-90 transition-opacity">
          Export
        </button>
      </div>
    </header>
  `;
}
