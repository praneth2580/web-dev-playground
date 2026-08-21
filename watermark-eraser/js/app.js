import { Sidebar } from "./components/sidebar.js";
import { Header } from "./components/header.js";
import { ToolsPanel } from "./components/tools-panel.js";
import { Workspace } from "./components/workspace.js";
import { PropertiesPanel } from "./components/properties-panel.js";
import { initEngine } from "./engine.js";

export function App() {
  return `
    ${Sidebar()}
    <div class="app-shell md:pl-16 min-h-[100dvh]">
      ${Header()}
      <main class="relative pt-12 bg-background min-h-[100dvh]">
        <div class="editor-layout flex flex-col lg:flex-row w-full h-[calc(100dvh-3rem)]">
          ${ToolsPanel()}
          ${Workspace()}
          ${PropertiesPanel()}
        </div>
      </main>
    </div>
    <button
      type="button"
      id="props-toggle"
      data-action="toggle-props"
      class="props-toggle lg:hidden fixed z-[60] right-3 w-12 h-12 rounded-full bg-primary text-on-primary shadow-lg shadow-primary/30 flex items-center justify-center"
      title="Properties"
      aria-label="Toggle properties">
      <span class="material-symbols-outlined text-[22px]">tune</span>
    </button>
    <div
      id="props-backdrop"
      data-action="close-props"
      class="props-backdrop lg:hidden fixed inset-0 z-[54] bg-black/50 opacity-0 pointer-events-none transition-opacity"></div>
  `;
}

document.body.insertAdjacentHTML("afterbegin", App());
initEngine(document);
