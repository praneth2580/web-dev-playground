import { PreviewBar } from "./preview-bar.js";
import { VideoPreview } from "./video-preview.js";
import { Transport } from "./transport.js";

export function Workspace() {
  return `
    <div class="flex-1 flex flex-col min-w-0 h-full relative overflow-hidden bg-background">
      ${PreviewBar()}
      ${VideoPreview()}
      ${Transport()}
    </div>
  `;
}
