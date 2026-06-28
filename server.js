import express from "express";
import cors from "cors";
import { vectorize, ColorMode, Hierarchical, PathSimplifyMode } from "@neplex/vectorizer";

const app = express();
const PORT = process.env.PORT || 8080;
// En prod, mets ALLOWED_ORIGIN=https://greenlight-dz.com (séparés par des virgules si plusieurs)
const ORIGIN = process.env.ALLOWED_ORIGIN || "*";

app.use(cors({ origin: ORIGIN === "*" ? "*" : ORIGIN.split(",").map((s) => s.trim()) }));
// On reçoit les octets bruts de l'image (le front l'envoie déjà redimensionnée)
app.use(express.raw({ type: ["image/*", "application/octet-stream"], limit: "20mb" }));

// Réglages communs (courbes splines, empilement → tracés propres)
const BASE = {
  hierarchical: Hierarchical.Stacked,
  mode: PathSimplifyMode.Spline,
  cornerThreshold: 60,
  lengthThreshold: 4.0,
  maxIterations: 10,
  spliceThreshold: 45,
  pathPrecision: 8,
};

// Presets par type d'image
const PRESETS = {
  // Logos & aplats : peu de couleurs, anti-bruit, contours nets
  logo:  { colorMode: ColorMode.Color,  filterSpeckle: 4, colorPrecision: 6, layerDifference: 16 },
  // Photos & dégradés (ex. métal/doré) : plus de précision couleur, couches fines
  photo: { colorMode: ColorMode.Color,  filterSpeckle: 4, colorPrecision: 8, layerDifference: 8 },
  // Trait / N&B : binaire
  trait: { colorMode: ColorMode.Binary, filterSpeckle: 4, colorPrecision: 6, layerDifference: 16 },
};

app.get("/health", (_req, res) => res.json({ ok: true, engine: "vtracer" }));

app.post("/api/vectorize", async (req, res) => {
  try {
    const buf = req.body;
    if (!buf || !buf.length) return res.status(400).json({ error: "Aucune image reçue." });

    const presetName = String(req.query.preset || "logo").toLowerCase();
    const preset = PRESETS[presetName] || PRESETS.logo;

    // Overrides numériques optionnels (réglage fin depuis le front)
    const n = (k, d) => (req.query[k] !== undefined ? Number(req.query[k]) : d);
    const config = {
      ...BASE,
      ...preset,
      filterSpeckle: n("filterSpeckle", preset.filterSpeckle),
      colorPrecision: n("colorPrecision", preset.colorPrecision),
      layerDifference: n("layerDifference", preset.layerDifference),
      cornerThreshold: n("cornerThreshold", BASE.cornerThreshold),
      pathPrecision: n("pathPrecision", BASE.pathPrecision),
    };

    const t0 = Date.now();
    const svg = await vectorize(buf, config);
    const ms = Date.now() - t0;

    res.json({
      svg,
      preset: presetName,
      paths: (svg.match(/<path/g) || []).length,
      bytes: Buffer.byteLength(svg),
      ms,
    });
  } catch (e) {
    res.status(500).json({ error: String((e && e.message) || e) });
  }
});

app.listen(PORT, () => console.log(`Vectoriseur VTracer — API sur le port ${PORT}`));
