import esbuild from "esbuild";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

await esbuild.build({
  entryPoints: [join(root, "src/index.ts")],
  bundle: true,
  format: "esm",
  target: "es2022",
  platform: "neutral",
  outfile: join(root, "public/_worker.js"),
  sourcemap: true,
  minify: false,
});

console.log("built public/_worker.js with esbuild");
