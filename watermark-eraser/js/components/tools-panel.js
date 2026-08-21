const ACTIVE = "text-primary bg-primary/10";
const IDLE = "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high";
const DANGER = "text-error hover:bg-error/10";
const DISABLED = "text-on-surface-variant opacity-50 cursor-not-allowed";

function toolButton(icon, tool, { indicator = false } = {}) {
  return `
    <button
      type="button"
      data-tool="${tool}"
      class="tool-btn touch-target flex-shrink-0 w-11 h-11 lg:w-full lg:aspect-square flex items-center justify-center rounded-lg transition-colors ${IDLE}${indicator ? " relative" : ""}"
      title="${tool}"
      aria-label="${tool}">
      <span class="material-symbols-outlined text-[22px] lg:text-[20px]">${icon}</span>
      ${indicator ? '<span class="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-primary"></span>' : ""}
    </button>
  `;
}

function actionButton(icon, action, { danger = false, disabled = false } = {}) {
  const cls = danger ? DANGER : disabled ? DISABLED : IDLE;
  return `
    <button
      type="button"
      data-action="${action}"
      class="touch-target flex-shrink-0 w-11 h-11 lg:w-full lg:aspect-square flex items-center justify-center rounded-lg transition-colors ${cls}"
      title="${action}"
      aria-label="${action}"
      ${disabled ? "disabled" : ""}>
      <span class="material-symbols-outlined text-[22px] lg:text-[20px]">${icon}</span>
    </button>
  `;
}

function divider() {
  return `
    <div class="hidden lg:block h-px w-8 bg-outline-variant mx-auto my-2"></div>
    <div class="lg:hidden w-px h-8 bg-outline-variant mx-1 flex-shrink-0"></div>
  `;
}

export function ToolsPanel() {
  return `
    <div
      id="tools-panel"
      class="tools-panel order-2 lg:order-1 w-full lg:w-[72px] h-14 lg:h-full bg-surface-container-lowest flex flex-row lg:flex-col items-center px-2 lg:px-0 py-1.5 lg:py-4 flex-shrink-0 z-20 border-t lg:border-t-0 lg:border-r border-outline-variant overflow-x-auto lg:overflow-x-visible overflow-y-hidden lg:overflow-y-auto safe-bottom">
      <div class="flex flex-row lg:flex-col gap-1.5 lg:gap-2 w-max lg:w-full px-1 lg:px-2">
        ${toolButton("near_me", "select")}
        ${toolButton("interests", "lasso")}
        ${divider()}
        ${toolButton("crop_square", "rect")}
        ${toolButton("radio_button_unchecked", "ellipse")}
        ${toolButton("auto_awesome", "gemini", { indicator: true })}
        ${toolButton("polyline", "polyline")}
        ${divider()}
        ${toolButton("brush", "brush")}
        ${toolButton("ink_eraser", "eraser")}
        ${divider()}
        ${toolButton("pan_tool", "pan")}
        ${toolButton("zoom_in", "zoom")}
      </div>
      <div class="flex flex-row lg:flex-col gap-1.5 lg:gap-2 w-max lg:w-full px-1 lg:px-2 lg:mt-auto ml-auto lg:ml-0">
        ${actionButton("undo", "undo")}
        ${actionButton("redo", "redo")}
        ${actionButton("restart_alt", "reset", { danger: true })}
        ${actionButton("upload_file", "open-file")}
      </div>
    </div>
  `;
}

export { ACTIVE, IDLE };
