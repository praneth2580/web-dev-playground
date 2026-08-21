export function Sidebar() {
  return `
    <aside
      id="app-sidebar"
      class="hidden md:flex fixed left-0 top-0 h-full w-16 bg-surface-container-lowest z-50 flex-col items-center py-4 border-r border-outline-variant">
      <div class="mb-8 text-primary">
        <span class="material-symbols-outlined text-[32px]">layers</span>
      </div>
      <nav class="flex flex-col gap-4 w-full px-2" data-active-classes="text-primary bg-surface-container-highest">
        <a
          aria-current="page"
          class="group relative flex items-center justify-center h-12 rounded-lg transition-all text-primary bg-surface-container-highest"
          data-path="video-editor"
          href="#">
          <span class="material-symbols-outlined">movie_edit</span>
        </a>
        <a
          class="group relative flex items-center justify-center h-12 rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-all"
          data-path="media-library"
          href="#">
          <span class="material-symbols-outlined">folder_open</span>
        </a>
        <a
          class="group relative flex items-center justify-center h-12 rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-all"
          data-path="effects-presets"
          href="#">
          <span class="material-symbols-outlined">auto_fix_high</span>
        </a>
        <a
          class="group relative flex items-center justify-center h-12 rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-all"
          data-path="export-queue"
          href="#">
          <span class="material-symbols-outlined">ios_share</span>
        </a>
      </nav>
      <div class="mt-auto flex flex-col gap-4 w-full px-2">
        <a
          class="flex items-center justify-center h-12 rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-all"
          data-path="settings"
          href="#">
          <span class="material-symbols-outlined">settings</span>
        </a>
        <div class="w-8 h-8 rounded-full bg-primary flex items-center justify-center mx-auto mb-2">
          <span class="material-symbols-outlined text-on-primary text-[18px]">person</span>
        </div>
      </div>
    </aside>
  `;
}
