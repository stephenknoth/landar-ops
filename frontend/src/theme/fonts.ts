import hostGrotesk from "./assets/host-grotesk-800.woff2";
import zillaSlab from "./assets/zilla-slab-400.woff2";
import zillaSlabBold from "./assets/zilla-slab-700.woff2";

for (const [family, source, weight] of [
  ["Host Grotesk", hostGrotesk, "800"],
  ["Zilla Slab", zillaSlab, "400"],
  ["Zilla Slab", zillaSlabBold, "700"],
]) {
  const font = new FontFace(family, `url(${source})`, {
    weight,
    display: "swap",
  });
  document.fonts.add(font);
  void font.load().catch(() => undefined);
}
