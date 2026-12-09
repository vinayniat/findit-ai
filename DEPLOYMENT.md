# Deployment Guide — FindIt AI

This guide covers deploying **FindIt AI – The Lost & Found Detective** to **Vercel** (Frontend + Express Serverless Functions) or **Google Cloud Run**, backed by **MongoDB Atlas**, **Firebase Authentication**, **Google Gemini API**, and **Cloudinary**.

---

## Option A: Deploy to Vercel (Recommended)

### 1. Project Layout for Vercel
- [vercel.json](./vercel.json) configures:
  - `installCommand`: installs root, `client/`, and `server/` dependencies
  - `buildCommand`: `npm run build` (outputs Vite SPA to `client/dist`)
  - `rewrites`: routes `/api/*` and `/health` to [api/index.js](./api/index.js) and SPA routes to `/index.html`
  - `functions.api/index.js.maxDuration`: `60` seconds (enable **Fluid Compute** in Vercel Project Settings for extended duration)
- Browser image uploads use signed direct-to-Cloudinary requests (`POST /api/items/upload-signature`) to bypass Vercel's **4.5 MB** serverless request payload limit.

### 2. Environment Variables in Vercel Project Settings
Add the following in **Vercel Dashboard → Project → Settings → Environment Variables** (Production & Preview):

**Backend & Integrations (Serverless):**
- `NODE_ENV=production`
- `MONGODB_URI` — MongoDB Atlas connection string (`mongodb+srv://...`)
- `JWT_SECRET` — Strong random 32+ char secret (never leave blank in production)
- `GEMINI_API_KEY` — Google AI Studio key
- `GEMINI_VISION_MODEL=gemini-4-hydrogen`
- `GEMINI_TEXT_MODEL=gemini-4-hydrogen`
- `GEMINI_EMBEDDING_MODEL=gemini-embedding-2`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY` — Service account private key (with `\n` line breaks)
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`
- `CLIENT_ORIGIN` — Your production URL (e.g. `https://your-app.vercel.app`)

**Frontend (Vite Build-Time):**
- `VITE_API_URL=/api`
- `VITE_FIREBASE_API_KEY` (39-char key starting with `AIza...`)
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

### 3. External Service Dashboard Checklist
1. **Firebase Console → Authentication → Settings → Authorized domains:** Add your production `*.vercel.app` domain (and custom domain if configured).
2. **Google Cloud Console → APIs & Services → Credentials:** If your Web API key uses HTTP referrer restrictions, allow `https://your-app.vercel.app/*`.
3. **MongoDB Atlas → Network Access:** Allow Vercel serverless egress (`0.0.0.0/0` with strong SCRAM-SHA credentials or Atlas/Vercel integration).
4. **Vercel Project Settings → Functions:** Enable **Fluid Compute** so multi-agent Gemini calls comfortably fit inside `maxDuration: 60`.

### 4. Deploy Commands
```bash
npm i -g vercel
vercel login
vercel --prod
```

---

## Option B: Deploy to Google Cloud Run (Docker)

### 1. Enable APIs & Store Secrets
```bash
gcloud auth login
gcloud config set project YOUR_GCP_PROJECT_ID

gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com
```

### 2. Build & Push Container Image
```bash
gcloud builds submit \
  --tag gcr.io/YOUR_GCP_PROJECT_ID/findit-ai:latest \
  --build-arg VITE_API_URL=/api \
  --build-arg VITE_FIREBASE_API_KEY="YOUR_WEB_API_KEY" \
  --build-arg VITE_FIREBASE_AUTH_DOMAIN="YOUR_PROJECT.firebaseapp.com" \
  --build-arg VITE_FIREBASE_PROJECT_ID="YOUR_PROJECT_ID" \
  --build-arg VITE_FIREBASE_STORAGE_BUCKET="YOUR_PROJECT.firebasestorage.app" \
  --build-arg VITE_FIREBASE_MESSAGING_SENDER_ID="YOUR_SENDER_ID" \
  --build-arg VITE_FIREBASE_APP_ID="YOUR_APP_ID" \
  .
```

### 3. Deploy to Cloud Run
```bash
gcloud run deploy findit-ai \
  --image gcr.io/YOUR_GCP_PROJECT_ID/findit-ai:latest \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --port 8080 \
  --memory 1Gi \
  --set-env-vars "NODE_ENV=production,CLIENT_ORIGIN=https://YOUR-SERVICE-URL.run.app,FIREBASE_PROJECT_ID=YOUR_PROJECT_ID,FIREBASE_CLIENT_EMAIL=firebase-adminsdk@YOUR_PROJECT_ID.iam.gserviceaccount.com,CLOUDINARY_CLOUD_NAME=YOUR_CLOUD_NAME,CLOUDINARY_API_KEY=YOUR_CLOUDINARY_KEY,GEMINI_VISION_MODEL=gemini-4-hydrogen,GEMINI_TEXT_MODEL=gemini-4-hydrogen,GEMINI_EMBEDDING_MODEL=gemini-embedding-2" \
  --set-secrets "MONGODB_URI=FINDIT_MONGODB_URI:latest,GEMINI_API_KEY=FINDIT_GEMINI_API_KEY:latest,FIREBASE_PRIVATE_KEY=FINDIT_FIREBASE_PRIVATE_KEY:latest,CLOUDINARY_API_SECRET=FINDIT_CLOUDINARY_SECRET:latest,JWT_SECRET=FINDIT_JWT_SECRET:latest"
```
