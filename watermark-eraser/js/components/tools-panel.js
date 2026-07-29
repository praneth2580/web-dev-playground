const ACTIVE = "text-primary bg-primary/10";
const IDLE = "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high";
const DANGER = "text-error hover:bg-error/10";
const DISABLED = "text-on-surface-variant opacity-50 cursor-not-allowed";

function toolButton(icon, tool, { indicator = false } = {}) {
  return `
    <button
      type="button"
      data-tool="${tool}"
      class="tool-btn w-full aspect-square flex items-center justify-center rounded-lg transition-colors ${IDLE}${indicator ? " relative" : ""}"
      title="${tool}">
      <span class="material-symbols-outlined text-[20px]">${icon}</span>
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
      class="w-full aspect-square flex items-center justify-center rounded-lg transition-colors ${cls}"
      title="${action}"
      ${disabled ? "disabled" : ""}>
      <span class="material-symbols-outlined text-[20px]">${icon}</span>
    </button>
  `;
}

function divider() {
  return `<div class="h-px w-8 bg-outline-variant mx-auto my-2"></div>`;
}

export function ToolsPanel() {
  return `
    <div
      id="tools-panel"
      class="w-[72px] h-full bg-surface-container-lowest flex flex-col items-center py-4 flex-shrink-0 z-10 border-r border-outline-variant">
      <div class="flex flex-col gap-2 w-full px-2">
        ${toolButton("near_me", "select")}
        ${toolButton("interests", "lasso")}
        ${divider()}
        ${toolButton("crop_square", "rect")}
        ${toolButton("radio_button_unchecked", "ellipse", { indicator: true })}
        ${toolButton("polyline", "polyline")}
        ${divider()}
        ${toolButton("brush", "brush")}
        ${toolButton("ink_eraser", "eraser")}
        ${divider()}
        ${toolButton("pan_tool", "pan")}
        ${toolButton("zoom_in", "zoom")}
      </div>
      <div class="mt-auto flex flex-col gap-2 w-full px-2">
        ${actionButton("undo", "undo")}
        ${actionButton("redo", "redo")}
        ${actionButton("restart_alt", "reset", { danger: true })}
        ${actionButton("upload_file", "open-file")}
      </div>
    </div>
  `;
}

export { ACTIVE, IDLE };
