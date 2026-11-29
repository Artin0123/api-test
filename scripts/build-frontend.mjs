import esbuild from "esbuild";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

await esbuild.build({
  entryPoints: [join(root, "frontend/src/main.tsx")],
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

console.log("built public/dist/bundle.js with esbuild");
