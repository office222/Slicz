// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// SAVEERS_STATIC=1 produces a client-only static build for shared hosting
// (saveers.com/saveers-staging/). Normal Lovable builds are unaffected.
const staticDeploy = process.env.SAVEERS_STATIC === "1";

export default defineConfig({
  vite: {
    base: staticDeploy ? "/saveers-staging/" : "/",
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
    ...(staticDeploy
      ? {
          router: { basepath: "/saveers-staging" },
          spa: {
            enabled: true,
            prerender: { enabled: true, outputPath: "index.html", crawlLinks: false },
          },
        }
      : {}),
  },
});
