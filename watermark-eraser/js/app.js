import { Sidebar } from "./components/sidebar.js";
import { Header } from "./components/header.js";
import { ToolsPanel } from "./components/tools-panel.js";
import { Workspace } from "./components/workspace.js";
import { PropertiesPanel } from "./components/properties-panel.js";
import { initEngine } from "./engine.js";

export function App() {
  return `
    ${Sidebar()}
    <div class="pl-16">
      ${Header()}
      <main class="relative pt-12 min-h-screen bg-background">
        <div class="flex flex-col w-full h-[calc(100vh-3rem)]">
          <div class="flex h-full w-full">
            ${ToolsPanel()}
            ${Workspace()}
            ${PropertiesPanel()}
          </div>
        </div>
      </main>
    </div>
  `;
}

document.body.insertAdjacentHTML("afterbegin", App());
initEngine(document);
