import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { dialkit } from "dialkit/vite";

// Dev only: html-review (:4849) serves its widget and API same-origin. The
// canvas and surface pages pull both through this proxy; its guard rejects any Origin other
// than localhost:4849, so the header is dropped on the way through.
const htmlReview = {
  target: "http://localhost:4849",
  changeOrigin: true,
  configure: (proxy: {
    on: (
      ev: "proxyReq",
      cb: (req: { removeHeader: (n: string) => void }) => void,
    ) => void;
  }) => {
    proxy.on("proxyReq", (proxyReq) => proxyReq.removeHeader("origin"));
  },
};

export default defineConfig({
  define: {
    // review.ts resolves each page's own .html against this root.
    __REVIEW_EXAMPLE_ROOT__: JSON.stringify(import.meta.dirname),
  },
  // dialkit() enables Save (writes tuned values back to source); dev server only.
  plugins: [react(), dialkit()],
  root: "./example",
  resolve: {
    alias: {
      // tuner/page.tsx imports the package by its published specifier (so a
      // consumer who copies the file out via `npx orrery-iris add tuner`
      // needs zero edits). This alias is what lets that same, unmodified
      // file also run here against live local source.
      "@orrery-ui/iris": resolve(import.meta.dirname, "../src/index.ts"),
    },
  },
  server: {
    proxy: { "/widget": htmlReview, "/api": htmlReview },
  },
  build: {
    outDir: "dist",
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        flagship: resolve(import.meta.dirname, "flagship.html"),
        tune: resolve(import.meta.dirname, "tune.html"),
        mediaCard: resolve(import.meta.dirname, "media-card.html"),
        list: resolve(import.meta.dirname, "list.html"),
        contact: resolve(import.meta.dirname, "contact.html"),
        play: resolve(import.meta.dirname, "play.html"),
        canvas: resolve(import.meta.dirname, "canvas.html"),
        video: resolve(import.meta.dirname, "video.html"),
        buttons: resolve(import.meta.dirname, "buttons.html"),
        kit: resolve(import.meta.dirname, "kit.html"),
        worlds: resolve(import.meta.dirname, "worlds.html"),
        linkPreview: resolve(import.meta.dirname, "link-preview.html"),
        linkPreviewHost: resolve(import.meta.dirname, "canvas/link-preview-host.html"),
        surface: resolve(import.meta.dirname, "surface.html"),
        focus: resolve(import.meta.dirname, "fixtures/focus.html"),
        modal: resolve(import.meta.dirname, "fixtures/modal.html"),
        labelMismatch: resolve(import.meta.dirname, "fixtures/label-mismatch.html"),
        anchorKeyboard: resolve(import.meta.dirname, "fixtures/anchor-keyboard.html"),
        roleFallbacks: resolve(import.meta.dirname, "fixtures/role-fallbacks.html"),
        kitDialog: resolve(import.meta.dirname, "fixtures/kit-dialog.html"),
        kitExamples: resolve(import.meta.dirname, "fixtures/kit-examples.html"),
        world: resolve(import.meta.dirname, "world.html"),
        lineupCode: resolve(import.meta.dirname, "lineup/code.html"),
        lineupCodeSettings: resolve(import.meta.dirname, "lineup/code-settings.html"),
        lineupChat: resolve(import.meta.dirname, "lineup/chat.html"),
        lineupChatSettings: resolve(import.meta.dirname, "lineup/chat-settings.html"),
        lineupHealth: resolve(import.meta.dirname, "lineup/health.html"),
        lineupHealthSettings: resolve(import.meta.dirname, "lineup/health-settings.html"),
        lineupInvest: resolve(import.meta.dirname, "lineup/invest.html"),
        lineupInvestSettings: resolve(import.meta.dirname, "lineup/invest-settings.html"),
      },
    },
  },
});
