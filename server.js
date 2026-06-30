import express from "express";
import cors from "cors";
import sharp from "sharp";
import { vectorize, ColorMode, Hierarchical, PathSimplifyMode } from "@neplex/vectorizer";

const app = express();
const PORT = process.env.PORT || 8080;
// En prod : ALLOWED_ORIGIN=https://greenlight-dz.com,https://www.greenlight-dz.com
const ORIGIN = process.env.ALLOWED_ORIGIN || "*";

app.use(cors({ origin: ORIGIN === "*" ? "*" : ORIGIN.split(",").map((s) => s.trim()) }));
app.use(express.raw({ type: ["image/*", "application/octet-stream"], limit: "20mb" }));

const BASE = {
  hierarchical: Hierarchical.Stacked,
  mode: PathSimplifyMode.Spline,
  lengthThreshold: 4.0,
  maxIterations: 10,
  spliceThreshold: 45,
  pathPrecision: 8,
};

const PRESETS = {
  logo:     { colorMode: ColorMode.Color,  filterSpeckle: 8, colorPrecision: 6, layerDifference: 16, cornerThreshold: 60 },
  photo:    { colorMode: ColorMode.Color,  filterSpeckle: 4, colorPrecision: 8, layerDifference: 8,  cornerThreshold: 60 },
  detaille: { colorMode: ColorMode.Color,  filterSpeckle: 2, colorPrecision: 8, layerDifference: 10, cornerThreshold: 45 },
  trait:    { colorMode: ColorMode.Binary, filterSpeckle: 4, colorPrecision: 6, layerDifference: 16, cornerThreshold: 60 },
};

// Nettoyage de source : agrandit les petites images + aplatit les couleurs
// → supprime les halos de compression/anti-aliasing AVANT le traçage.
async function cleanSource(buf, colors) {
  let img = sharp(buf, { failOn: "none" });
  const meta = await img.metadata();
  const w = meta.width || 0, h = meta.height || 0;
  const side = Math.max(w, h);
  const TARGET = 1200;
  if (side && side < TARGET) {
    const s = TARGET / side;
    img = img.resize(Math.round(w * s), Math.round(h * s), { kernel: "lanczos3" });
  }
  return img.png({ palette: true, colors, dither: 0 }).toBuffer();
}

app.get("/health", (_req, res) => res.json({ ok: true, engine: "vtracer", clean: true }));

app.post("/api/vectorize", async (req, res) => {
  try {
    const buf = req.body;
    if (!buf || !buf.length) return res.status(400).json({ error: "Aucune image reçue." });

    const presetName = String(req.query.preset || "logo").toLowerCase();
    const preset = PRESETS[presetName] || PRESETS.logo;

    const n = (k, d) => (req.query[k] !== undefined ? Number(req.query[k]) : d);
    const config = {
      ...BASE,
      ...preset,
      filterSpeckle:   n("filterSpeckle", preset.filterSpeckle),
      colorPrecision:  n("colorPrecision", preset.colorPrecision),
      layerDifference: n("layerDifference", preset.layerDifference),
      cornerThreshold: n("cornerThreshold", preset.cornerThreshold),
      pathPrecision:   n("pathPrecision", BASE.pathPrecision),
    };

    // Option de nettoyage (pour les images compressées / petites)
    const doClean = ["1", "true", "yes"].includes(String(req.query.clean || "").toLowerCase());
    let input = buf;
    if (doClean) input = await cleanSource(buf, n("colors", 8));

    const t0 = Date.now();
    const svg = await vectorize(input, config);
    const ms = Date.now() - t0;

    res.json({
      svg,
      preset: presetName,
      cleaned: doClean,
      paths: (svg.match(/<path/g) || []).length,
      bytes: Buffer.byteLength(svg),
      ms,
    });
  } catch (e) {
    res.status(500).json({ error: String((e && e.message) || e) });
  }
});

app.listen(PORT, () => console.log(`Vectoriseur VTracer (+clean) — API sur le port ${PORT}`));
