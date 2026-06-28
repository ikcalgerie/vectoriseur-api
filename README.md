# Vectoriseur API — VTracer

Petit service Node qui convertit une image (PNG/JPG/WebP) en SVG vectoriel, avec le moteur **VTracer** (`@neplex/vectorizer`). Gratuit, illimité, l'image ne va que sur **ton** serveur.

## Lancer en local

```bash
npm install
npm start
# → écoute sur http://localhost:8080
```

Test rapide :

```bash
curl -X POST "http://localhost:8080/api/vectorize?preset=logo" \
  -H "Content-Type: image/png" \
  --data-binary @mon-image.png
```

## Endpoints

- `GET /health` → `{ "ok": true, "engine": "vtracer" }`
- `POST /api/vectorize?preset=logo`
  - **Corps** : les octets bruts de l'image (`Content-Type: image/png` ou `image/jpeg`...).
  - **preset** : `logo` (aplats, défaut) · `photo` (dégradés/métal) · `trait` (N&B).
  - **Overrides optionnels** (query) : `filterSpeckle`, `colorPrecision`, `layerDifference`, `cornerThreshold`, `pathPrecision`.
  - **Réponse** : `{ "svg": "...", "preset": "logo", "paths": 106, "bytes": 49356, "ms": 41 }`

## Déploiement

### Render (recommandé, offre gratuite)
1. Pousse ce dossier dans un repo GitHub.
2. Render → New → **Web Service** → connecte le repo.
3. Runtime **Docker** (le `Dockerfile` est fourni) — ou Node : Build `npm install`, Start `node server.js`.
4. Variable d'environnement : `ALLOWED_ORIGIN=https://greenlight-dz.com`
5. Déploie → tu obtiens une URL type `https://vectoriseur-api.onrender.com`.

> ⚠️ L'offre gratuite Render met le service en veille après inactivité : la 1re requête après une pause peut prendre ~30 s (démarrage à froid). Les suivantes sont instantanées. Un plan payant (~7 $/mois) supprime la veille.

### Railway / Fly.io / VPS
Même principe : déploie le dossier, mets `ALLOWED_ORIGIN`, le port est lu depuis `process.env.PORT`. Sur un VPS : `npm install && node server.js` derrière nginx + pm2.

## Important
- Garde une image **Debian/glibc** (`node:20-slim`), pas Alpine : le binaire natif de `@neplex/vectorizer` est compilé pour glibc.
- En production, mets `ALLOWED_ORIGIN` à ton domaine exact pour le CORS (sinon `*`).
- Le front redimensionne l'image avant l'envoi (≤ 1600 px) pour borner le temps de calcul et la taille du transfert.
