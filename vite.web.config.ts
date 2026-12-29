import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

function marketMetaPlugin(): Plugin {
  const virtualId = "virtual:market-meta";
  const resolvedId = "\0" + virtualId;
  return {
    name: "taharri-market-meta",
    resolveId(id) {
      if (id === virtualId) return resolvedId;
    },
    load(id) {
      if (id !== resolvedId) return;
      const read = (file: string) =>
        JSON.parse(readFileSync(resolve("data/processed", file), "utf8"));
      const usd = read("ecb-usd.json").metadata;
      const gbp = read("ecb-gbp.json").metadata;
      const cad = read("ecb-cad.json").metadata;
      const chf = read("ecb-chf.json").metadata;
      const nbu = read("nbu-metals.json");
      const meta = {
        usd,
        metals: {
          version: nbu.version,
          last: nbu.metadata.last,
          retrieved: nbu.metadata.retrieved,
          catalog: nbu.metadata.catalog,
        },
        currencies: { GBP: gbp, CAD: cad, CHF: chf },
      };
      return `export const marketMeta = ${JSON.stringify(meta)};`;
    },
  };
}

export default defineConfig({
  base: "./",
  define: {
    "import.meta.env.VITE_BUILD_TARGET": JSON.stringify("web"),
  },
  resolve: {
    alias: [
      {
        find: "./locale-store",
        replacement: resolve("src/locale-store-web.ts"),
      },
      {
        find: "./dataset-store",
        replacement: resolve("src/dataset-store-web.ts"),
      },
      {
        find: "./worker-factory",
        replacement: resolve("src/worker-factory-web.ts"),
      },
    ],
  },
  build: {
    outDir: "dist-web",
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 700,
  },
  worker: {
    format: "es",
  },
  plugins: [marketMetaPlugin()],
});
