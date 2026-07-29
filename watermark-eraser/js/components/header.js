export function Header() {
  return `
    <header
      class="fixed top-0 left-16 right-0 h-12 bg-surface-container-lowest/80 backdrop-blur-md z-40 flex items-center justify-between px-6 border-b border-outline-variant">
      <div class="flex items-center gap-4">
        <span class="text-sm font-headline font-bold tracking-tight text-on-surface uppercase">MaskEdit Pro</span>
        <div class="h-4 w-[1px] bg-outline-variant"></div>
        <div class="flex items-center gap-2">
          <span class="w-2 h-2 rounded-full bg-tertiary"></span>
          <span class="text-[11px] font-label text-on-surface-variant uppercase tracking-widest">
            Project Live: <span id="project-name">Untitled_Sequence_01</span>
          </span>
        </div>
      </div>
      <div class="flex items-center gap-4">
        <button
          type="button"
          data-action="open-file"
          class="flex items-center gap-2 px-3 py-1 rounded bg-secondary-container text-[11px] font-label text-on-secondary-container hover:bg-surface-container-highest transition-colors">
          <span class="material-symbols-outlined text-[14px]">upload_file</span>
          Open
        </button>
        <button
          type="button"
          data-action="export"
          class="px-4 py-1 rounded bg-primary text-[11px] font-label text-on-primary font-bold uppercase tracking-wider hover:opacity-90 transition-opacity">
          Export
        </button>
      </div>
    </header>
  `;
}
