import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { kvDataAdapter } from "@vinext/cloudflare/cache/kv-data-adapter";
import { createHash } from "node:crypto";
import { patchCssModules } from "vite-css-modules";
import path from "node:path";

/**
 * vinext 1.4.9 writes a font's `declarations` (our size-adjust) into a second @font-face rule without a
 * source, which browsers ignore, so the fonts draw too large. This puts them in the real rule.
 */
const keepFontDeclarations = {
  name: "keep-font-declarations",
  transform(this: { error(message: string): never }, code: string, id: string) {
    if (!id.replaceAll("\\", "/").includes("/vinext/dist/shims/font-local.js")) return;
    const anchor = "  font-display: ${display};\n}`";
    if (!code.includes(anchor)) this.error("vinext changed its local fonts: check that size-adjust still works, then update or delete this plugin.");
    return code.replace(anchor, () => "  font-display: ${display};\n${(options.declarations ?? []).map(d => `  ${d.prop}: ${d.value};\n`).join(\"\")}}`");
  },
};

export default defineConfig({
  plugins: [
    keepFontDeclarations,
    patchCssModules({ exportMode: "default" }),
    vinext({
      cache: { data: kvDataAdapter() },
    }),
    cloudflare(),
  ],
  css: {
    modules: {
      generateScopedName(name: string, filename: string) {
        const relativePath = path.relative(import.meta.dirname, filename.replace(/\?.*$/, "")).replaceAll("\\", "/");
        return `_${name}_${createHash("sha256").update(relativePath).digest("hex").slice(0, 7)}`;
      },
    },
  },
});
