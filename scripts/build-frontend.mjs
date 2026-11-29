import esbuild from "esbuild";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

await esbuild.build({
  entryPoints: [join(root, "frontend/main.tsx")],
  bundle: true,
  format: "esm",
  target: "es2022",
  platform: "browser",
  outfile: join(root, "public/dist/bundle.js"),
  sourcemap: true,
  minify: false,
  jsx: "automatic",
  jsxImportSource: "preact",
});

await esbuild.build({
  entryPoints: [join(root, "frontend/components/index.ts")],
  bundle: true,
  format: "esm",
  target: "es2022",
  platform: "node",
  outfile: join(root, "node_modules/.cache/test-components.mjs"),
  packages: "external",
  jsx: "automatic",
  jsxImportSource: "preact",
});

console.log("built public/dist/bundle.js and test components with esbuild");
