// Packs the whole app into one file, site/index.html, which GitHub Pages can serve as it is.
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const js = await build({
  entryPoints: ["app/main.tsx"], bundle: true, minify: true, write: false, format: "iife", target: "es2022",
  jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, legalComments: "none", logOverride: { "ignored-bare-import": "silent" },
});
const font = (path) => `url(data:font/woff2;base64,${readFileSync(`node_modules/${path}`).toString("base64")}) format("woff2")`;
const css = `@font-face{font-family:"Bodoni Moda";font-weight:500;font-display:swap;src:${font("@fontsource/bodoni-moda/files/bodoni-moda-latin-500-normal.woff2")}}
@font-face{font-family:"Bodoni Moda";font-weight:500;font-style:italic;font-display:swap;src:${font("@fontsource/bodoni-moda/files/bodoni-moda-latin-500-italic.woff2")}}
@font-face{font-family:"Barlow Condensed";font-weight:700;font-display:swap;src:${font("@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2")}}
@font-face{font-family:"Figtree Variable";font-weight:300 900;font-display:swap;src:${font("@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2")}}
${readFileSync("app/globals.css", "utf8")}`;
const icon = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='#1d0613'/><path d='M8 9l16 14' stroke='#f6b9c6' stroke-width='2.500'/><circle cx='8' cy='9' r='5' fill='#c8102e'/><circle cx='24' cy='23' r='5' fill='#c8102e'/></svg>`;

mkdirSync("site", { recursive: true });
writeFileSync("site/index.html", `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Book Web</title>
<meta name="description" content="See the small, unexpected details your books have in common.">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#1d0613">
<link rel="preconnect" href="https://openlibrary.org" crossorigin><link rel="preconnect" href="https://covers.openlibrary.org">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon)}">
<style>${css}</style></head><body><div id="root"></div>
<noscript>Book Web needs JavaScript turned on.</noscript>
<script>${js.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script></body></html>
`);
console.log("Made site/index.html");
