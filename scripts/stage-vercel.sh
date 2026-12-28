#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
mkdir -p "$out"/{.vercel,extension,dist/extensions,src,fixtures}
cp .vercel/project.json "$out/.vercel/"
cp -R api web public package.json package-lock.json tsconfig.json vercel.json "$out/"
node_modules/.bin/tsc --noEmit false --rewriteRelativeImportExtensions --outDir "$out"
cp src/pptx.cjs "$out/src/"
# Keep the optional local-only import graph resolvable during function tracing.
mkdir -p "$out/connector"
cp connector/{account,film}.mjs "$out/connector/"
rm "$out/api/index.ts"
sed -i "s|api/index.ts|api/index.js|" "$out/vercel.json"
rm -rf "$out/test"
cp fixtures/{mock-call.*,call.js,local-call.html} "$out/fixtures/"
cp extension/manifest.json "$out/extension/"
cp dist/extensions/meet-bot-{chromium,firefox}.zip "$out/dist/extensions/"
if [[ ${MEET_BOT_STAGE_PITCH:-0} == 1 ]]; then
  # Only the approved compact deliverable goes into the authenticated function.
  # Extract the two embedded videos at build time to avoid uploading them twice.
  mkdir -p "$out/dist/pitch"
  cp dist/pitch/{master.pptx,slide{1..10}.png} "$out/dist/pitch/"
  node scripts/prepare-pitch.mjs "$out/dist/pitch/master.pptx" "$out/dist/pitch" --check
  mkdir -p "$out/scripts"
  cp scripts/prepare-pitch.mjs "$out/scripts/"
  (
    cd "$out"
    node --input-type=module <<'JS'
import {readFileSync, writeFileSync} from "node:fs";
const config=JSON.parse(readFileSync("vercel.json","utf8"));
config.buildCommand="node scripts/prepare-pitch.mjs dist/pitch/master.pptx dist/pitch && mkdir -p public/pitch/v1 && cp dist/pitch/*.png dist/pitch/*.jpeg dist/pitch/film7.mp4 dist/pitch/film8.mp4 public/pitch/v1/";
config.headers=[{source:"/pitch/v1/:asset*",headers:[{key:"Cache-Control",value:"public, max-age=604800, immutable"}]}];
const fn=config.functions["api/index.js"];
fn.includeFiles=fn.includeFiles.replace(/}$/,",dist/pitch/*,node_modules/mp4-muxer/build/mp4-muxer.mjs,node_modules/mp4-muxer/LICENSE}");
writeFileSync("vercel.json", JSON.stringify(config,null,2)+"\n");
JS
  )
fi
echo "$out"
