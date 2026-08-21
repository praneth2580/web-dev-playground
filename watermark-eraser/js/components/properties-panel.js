function numberField(id, label, value, { unit = false } = {}) {
  return `
    <div class="flex-1 flex flex-col gap-1.5">
      <label class="text-[10px] font-label text-on-surface-variant uppercase tracking-wider" for="${id}">${label}</label>
      <div
        class="flex items-center bg-surface-container-highest rounded border border-outline-variant px-2 h-8 hover:border-primary focus-within:border-primary transition-colors relative overflow-hidden">
        ${unit ? '<span class="text-[10px] font-mono text-on-surface-variant mr-1">px</span>' : ""}
        <input
          id="${id}"
          data-mask-field="${id.replace("mask-", "")}"
          class="bg-transparent w-full text-[12px] font-mono text-on-surface outline-none text-right"
          type="number"
          value="${value}" />
      </div>
    </div>
  `;
}

function sliderField(id, label, value, display, { min = 0, max = 100, highlight = false, field = null } = {}) {
  const valueClass = highlight
    ? "text-[11px] font-mono text-primary bg-primary/10 px-1 rounded"
    : "text-[11px] font-mono text-on-surface";
  const dataField = field || id.replace("mask-", "");

  return `
    <div class="flex flex-col gap-1">
      <div class="flex items-center justify-between">
        <label class="text-[10px] font-label text-on-surface-variant uppercase tracking-wider" for="${id}">${label}</label>
        <span id="${id}-display" class="${valueClass}">${display}</span>
      </div>
      <input
        id="${id}"
        data-mask-field="${dataField}"
        class="w-full h-1 bg-surface-container-highest rounded-lg appearance-none cursor-pointer accent-primary"
        max="${max}"
        min="${min}"
        type="range"
        value="${value}" />
    </div>
  `;
}

function MaskList() {
  return `
    <div class="flex flex-col border-b border-outline-variant" data-accordion="maskList">
      <button
        type="button"
        data-action="toggle-accordion"
        data-panel="maskList"
        class="flex items-center justify-between px-5 py-3 hover:bg-surface-container-high transition-colors text-left w-full group">
        <span class="text-[12px] font-label font-bold text-on-surface">Masks</span>
        <span
          data-accordion-icon
          class="material-symbols-outlined text-[16px] text-on-surface-variant group-hover:text-primary transition-colors transform rotate-180">expand_more</span>
      </button>
      <div data-accordion-body class="px-5 pb-4 flex flex-col gap-3">
        <div id="mask-list" class="flex flex-col gap-1"></div>
        <div class="flex gap-2">
          <button
            type="button"
            data-action="add-mask"
            class="flex-1 h-8 rounded border border-outline-variant bg-surface-container-highest text-[11px] font-label text-on-surface hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-1">
            <span class="material-symbols-outlined text-[14px]">add</span>
            Shape
          </button>
          <button
            type="button"
            data-action="add-brush-mask"
            class="flex-1 h-8 rounded border border-outline-variant bg-surface-container-highest text-[11px] font-label text-on-surface hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-1">
            <span class="material-symbols-outlined text-[14px]">brush</span>
            Brush
          </button>
        </div>
      </div>
    </div>
  `;
}

function MaskTransform() {
  return `
    <div class="flex flex-col border-b border-outline-variant" data-accordion="maskTransform">
      <button
        type="button"
        data-action="toggle-accordion"
        data-panel="maskTransform"
        class="flex items-center justify-between px-5 py-3 hover:bg-surface-container-high transition-colors text-left w-full group">
        <span class="text-[12px] font-label font-bold text-on-surface">Mask Transform</span>
        <span
          data-accordion-icon
          class="material-symbols-outlined text-[16px] text-on-surface-variant group-hover:text-primary transition-colors transform rotate-180">expand_more</span>
      </button>
      <div data-accordion-body class="px-5 pb-5 flex flex-col gap-4">
        <div id="shape-fields" class="flex flex-col gap-4">
          <div class="flex gap-3">
            ${numberField("mask-x", "Position X", "420", { unit: true })}
            ${numberField("mask-y", "Position Y", "180", { unit: true })}
          </div>
          <div class="flex gap-3">
            ${numberField("mask-w", "Width", "300")}
            ${numberField("mask-h", "Height", "200")}
            <button
              type="button"
              data-action="toggle-aspect"
              id="aspect-lock-btn"
              class="self-end mb-1 w-6 h-6 flex items-center justify-center text-primary bg-primary/10 rounded hover:bg-primary/20 transition-colors"
              title="Constrain Proportions">
              <span class="material-symbols-outlined text-[14px]">link</span>
            </button>
          </div>
          ${sliderField("mask-rotation", "Rotation", "15", "15°", { min: -180, max: 180 })}
        </div>
        <div id="brush-fields" class="hidden flex flex-col gap-3">
          ${sliderField("brush-size", "Brush Size", "28", "28px", { min: 4, max: 120, highlight: true, field: "brushSize" })}
          <p class="text-[10px] text-on-surface-variant leading-relaxed">
            Paint with Brush to add erase area. Use Eraser to subtract. Hold compare to preview.
          </p>
          <button
            type="button"
            data-action="clear-brush"
            class="h-8 rounded border border-outline-variant text-[11px] font-label text-on-surface-variant hover:text-error hover:border-error/40 transition-colors">
            Clear brush strokes
          </button>
        </div>
        <div class="flex flex-col gap-3">
          ${sliderField("mask-feather", "Feather", "25", "25px", { highlight: true })}
          ${sliderField("mask-opacity", "Opacity", "100", "100%")}
        </div>
      </div>
    </div>
  `;
}

function Accordion(id, title) {
  return `
    <div class="flex flex-col border-b border-outline-variant" data-accordion="${id}">
      <button
        type="button"
        data-action="toggle-accordion"
        data-panel="${id}"
        class="flex items-center justify-between px-5 py-3 hover:bg-surface-container-high transition-colors text-left w-full group">
        <div class="flex items-center gap-2">
          <span
            class="w-1.5 h-1.5 rounded-full bg-outline-variant group-hover:bg-primary transition-colors"></span>
          <span class="text-[12px] font-label font-bold text-on-surface">${title}</span>
        </div>
        <span
          data-accordion-icon
          class="material-symbols-outlined text-[16px] text-on-surface-variant group-hover:text-primary transition-colors">expand_more</span>
      </button>
      <div data-accordion-body class="hidden px-5 pb-4 text-[11px] font-label text-on-surface-variant">
        ${id === "colorCorrection"
          ? "Color correction is preview-only in this build. Erase uses blur under the mask."
          : `<div class="grid grid-cols-3 gap-2">
              <button type="button" data-preset="ellipse" class="h-16 rounded bg-surface-container-highest hover:bg-outline-variant border border-outline-variant text-[10px]">Ellipse</button>
              <button type="button" data-preset="rect" class="h-16 rounded bg-surface-container-highest hover:bg-outline-variant border border-outline-variant text-[10px]">Rect</button>
              <button type="button" data-preset="center" class="h-16 rounded bg-surface-container-highest hover:bg-outline-variant border border-outline-variant text-[10px]">Center</button>
            </div>`}
      </div>
    </div>
  `;
}

function QuickExport() {
  return `
    <div class="mt-auto p-5 bg-surface-container-low border-t border-outline-variant flex flex-col gap-4">
      <h3 class="text-[11px] font-label font-bold text-on-surface-variant uppercase tracking-wider">
        Quick Export
      </h3>
      <div class="flex gap-2">
        <select
          id="export-format"
          class="flex-1 bg-surface-container-highest border border-outline-variant rounded px-2 h-8 text-[11px] font-label text-on-surface outline-none focus:border-primary transition-colors appearance-none cursor-pointer">
          <option value="png">PNG Image</option>
          <option value="jpeg">JPEG Image</option>
          <option value="webm">WebM Video</option>
        </select>
        <select
          id="export-res"
          class="w-24 bg-surface-container-highest border border-outline-variant rounded px-2 h-8 text-[11px] font-label text-on-surface outline-none focus:border-primary transition-colors appearance-none cursor-pointer">
          <option value="source">Source</option>
          <option value="1080">1080p</option>
          <option value="720">720p</option>
        </select>
      </div>
      <button
        type="button"
        data-action="apply-erase"
        class="w-full h-10 rounded-lg bg-secondary-container text-on-secondary-container font-bold text-[12px] uppercase tracking-wider hover:bg-surface-container-highest transition-all flex items-center justify-center gap-2">
        <span class="material-symbols-outlined text-[18px]">auto_fix_high</span>
        Apply Erase
      </button>
      <button
        type="button"
        data-action="export"
        class="w-full h-10 rounded-lg bg-primary text-on-primary font-bold text-[12px] uppercase tracking-wider hover:opacity-90 hover:shadow-lg hover:shadow-primary/20 transition-all flex items-center justify-center gap-2">
        <span class="material-symbols-outlined text-[18px]">rocket_launch</span>
        Export
      </button>
    </div>
  `;
}

export function PropertiesPanel() {
  return `
    <div
      id="properties-panel"
      class="w-[340px] h-full bg-surface-container border-l border-outline-variant flex flex-col flex-shrink-0 overflow-y-auto">
      <div
        class="px-5 py-4 border-b border-outline-variant flex items-center justify-between sticky top-0 bg-surface-container/95 backdrop-blur z-20">
        <h2 class="text-[13px] font-headline font-bold text-on-surface uppercase tracking-wider">Properties</h2>
      </div>
      ${MaskList()}
      ${MaskTransform()}
      ${Accordion("colorCorrection", "Color Correction")}
      ${Accordion("maskPresets", "Mask Presets")}
      ${QuickExport()}
    </div>
  `;
}
