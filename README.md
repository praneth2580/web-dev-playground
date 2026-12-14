# Web Dev Playground

Welcome to the **Web Dev Playground**! This repository is a collection of various vanilla web development projects, experiments, and tools. Each project lives in its own directory and is listed on the [playground homepage](./index.html).

## 📂 Projects

| Project | Description | Source | Live Demo |
| :--- | :--- | :--- | :--- |
| **2D Platformer** | A simple 2D platformer game engine implementation. | [Source](./2d-platformer/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/2d-platformer/index.html) |
| **Classic Chess** | A classic chess game with drag-and-drop piece movement. | [Source](./classic-chess/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/classic-chess/index.html) |
| **Vanilla Sheets** | A spreadsheet application built with vanilla JavaScript. | [Source](./data-sheets/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/data-sheets/index.html) |
| **Maze Walker** | Visualizer for maze generation and solving algorithms. | [Source](./maze-walker/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/maze-walker/index.html) |
| **Quote Writer** | Create and customize Instagram-style quote posts. | [Source](./quote-writer/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/quote-writer/index.html) |
| **Relations Graph** | A 3D force-directed graph visualizer for linked data. | [Source](./relations-graph/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/relations-graph/index.html) |
| **Stock Scout** | NSE Quick Profit Bot interface. | [Source](./stock-scout/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/stock-scout/index.html) |
| **Wallpaper Generator** | A random wallpaper generator. | [Source](./wallpaper-generator/v1/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/wallpaper-generator/v1/index.html) |
| **Coupon Sheet** | A coupon sheet generator. | [Source](./coupon-sheet/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/coupon-sheet/index.html) |
| **Dart Calculator** | Dart game scoreboard and calculator. | [Source](./dart-calculator/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/dart-calculator/index.html) |
| **NetAtlas** | Network discovery and visualization — scan IPs, subnets, and domains with interactive topology maps, host tables, subnet heatmaps, port/path enumeration, and monitoring. | [Source](./net-atlas/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/net-atlas/index.html) |
| **Instagram Follower Graph** | Extract Instagram followers/following from HTML and visualize relationships in a 3D graph; find mutual connections and export to Relations Graph. | [Source](./html-scraper/instagram/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/html-scraper/instagram/index.html) |
| **MaskEdit Pro** | Canvas watermark eraser for images and video — multi-mask shapes (incl. Gemini sparkle), brush/eraser, color filters, before/after compare, frame-by-frame WebM export, and a mobile/touch-friendly layout. | [Source](./watermark-eraser/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/watermark-eraser/index.html) |
| **Analyze Me** | Witty personality analysis — 12 questions, deterministic scoring across 6 dimensions, 10 archetypes, animated Wrapped-style results. | [Source](./analyze-me/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/analyze-me/index.html) |
| **Phone Deck** | Driving-first, single-screen, true-black remote PWA (huge one-tap controls; settings only when parked) for whatever app is playing, every volume stream and phone calls (answer/decline/hang up). Talks to a tiny dependency-free Android bridge over `ws://127.0.0.1`; per-app approval and scopes for third-party integrations, a Tasker/MacroDroid plugin; [prebuilt APK](https://github.com/praneth2580/web-dev-playground/releases/tag/phone-deck-bridge-v1.1.0) and a demo mode. | [Source](./phone-deck/index.html) | [Demo](https://praneth2580.github.io/web-dev-playground/phone-deck/index.html) |

> **Note:** `data-sheets (copy)` is a duplicate backup of `data-sheets` and is excluded from the main list.

## 🛠 Tech Stack

These projects primarily use standard web technologies without heavy frameworks:

* **HTML5**
* **CSS3**
* **JavaScript (ES6+)**

Some projects add specialized APIs where needed (e.g. Canvas, WebGL, Web Workers).

## 🚀 How to Run

Most projects are static and can be opened via `index.html`, but a local server is recommended (especially for ES modules and workers):

```bash
# From the repo root
python3 -m http.server 8080
```

Then open `http://localhost:8080/` for the project grid, or navigate directly to a project path (e.g. `/net-atlas/`).

For project-specific setup, check any `README.md` inside that project folder.

---
*Created by MrSomething*
