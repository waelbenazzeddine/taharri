import { copyFile, readFile, stat, writeFile } from "node:fs/promises";

const file = new URL("../dist-web/index.html", import.meta.url);
const html = await readFile(file, "utf8");
if (!html.includes('<meta charset="utf-8" />')) {
  throw new Error("Expected standard index.html in dist-web.");
}

const policy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
].join("; ");

const favicon =
  "data:image/svg+xml;base64," +
  Buffer.from(
    await readFile(
      new URL("../src/assets/identity/blossom.svg", import.meta.url),
      "utf8",
    ),
  ).toString("base64");

await writeFile(
  file,
  html.replace(
    '<meta charset="utf-8" />',
    '<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="' +
      policy +
      '" />\n    <link rel="icon" type="image/svg+xml" href="' +
      favicon +
      '" />',
  ),
);

// Copy the standalone offline singlefile build alongside the web bundle when available.
const standalone = new URL("../dist/index.html", import.meta.url);
try {
  await stat(standalone);
  await copyFile(
    standalone,
    new URL("../dist-web/taharri-offline.html", import.meta.url),
  );
} catch {
  /* Standalone file may be built separately. */
}
