# Google Cloud Run Deployment Guide — FindIt AI

This guide covers deploying **FindIt AI – The Lost & Found Detective** as a production container on **Google Cloud Run**, backed by **MongoDB Atlas**, **Firebase Authentication & Storage**, and the **Google Gemini API**.

---

## 1. Required Credentials & Environment Variables

Before deploying to production, configure the following services and obtain their values (see `.env.example`):

| Service | Environment Variable(s) | Purpose |
| :--- | :--- | :--- |
| **MongoDB Atlas** | `MONGODB_URI` | Production database cluster URI (`mongodb+srv://...`) |
| **Google Gemini API** | `GEMINI_API_KEY` | Gemini 4 Hydrogen (`gemini-4-hydrogen`) vision/text & `gemini-embedding-2` |
| **Firebase Admin SDK** | `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_STORAGE_BUCKET` | Server-side ID token verification & private/signed Cloud Storage uploads |
| **Firebase Web SDK** | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` | Client-side Email/Password & Google Auth (passed as Docker `--build-arg`s during image build) |
| **App Security** | `JWT_SECRET`, `CLIENT_ORIGIN`, `NODE_ENV=production` | CORS origin restriction & signing secret |

---

## 2. Prepare Google Cloud Project & Services

```bash
# Authenticate and select your Google Cloud project
gcloud auth login
gcloud config set project YOUR_GCP_PROJECT_ID

# Enable required APIs
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com
```

---

## 3. Store Secrets Securely in Secret Manager (Recommended)

```bash
printf '%s' 'YOUR_MONGODB_ATLAS_URI' | gcloud secrets create FINDIT_MONGODB_URI --data-file=-
printf '%s' 'YOUR_GEMINI_API_KEY' | gcloud secrets create FINDIT_GEMINI_API_KEY --data-file=-
printf '%s' 'YOUR_FIREBASE_PRIVATE_KEY' | gcloud secrets create FINDIT_FIREBASE_PRIVATE_KEY --data-file=-
printf '%s' 'YOUR_STRONG_RANDOM_SECRET' | gcloud secrets create FINDIT_JWT_SECRET --data-file=-
```

---

## 4. Build & Push Container Image (with Vite Firebase Build Args)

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

> Note: If you don't use `--build-arg` on `gcloud builds submit`, you can pass a `cloudbuild.yaml` or run `docker build` locally and `docker push`.

---

## 5. Deploy to Google Cloud Run

```bash
gcloud run deploy findit-ai \
  --image gcr.io/YOUR_GCP_PROJECT_ID/findit-ai:latest \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --port 8080 \
  --memory 1Gi \
  --set-env-vars "NODE_ENV=production,CLIENT_ORIGIN=https://YOUR-SERVICE-URL.run.app,FIREBASE_PROJECT_ID=YOUR_PROJECT_ID,FIREBASE_CLIENT_EMAIL=firebase-adminsdk@YOUR_PROJECT_ID.iam.gserviceaccount.com,FIREBASE_STORAGE_BUCKET=YOUR_PROJECT_ID.firebasestorage.app,GEMINI_VISION_MODEL=gemini-4-hydrogen,GEMINI_TEXT_MODEL=gemini-4-hydrogen,GEMINI_EMBEDDING_MODEL=gemini-embedding-2" \
  --set-secrets "MONGODB_URI=FINDIT_MONGODB_URI:latest,GEMINI_API_KEY=FINDIT_GEMINI_API_KEY:latest,FIREBASE_PRIVATE_KEY=FINDIT_FIREBASE_PRIVATE_KEY:latest,JWT_SECRET=FINDIT_JWT_SECRET:latest"
```

---

## 6. Post-Deployment Verification

1. Visit `https://YOUR-SERVICE-URL.run.app/health` and verify `"status": "ok"` and `"database": { "connected": true, "mode": "atlas" }`.
2. Add your Cloud Run domain (`YOUR-SERVICE-URL.run.app`) to **Firebase Console → Authentication → Settings → Authorized domains**.
3. Configure MongoDB Atlas Network Access to allow Cloud Run egress (or Serverless VPC Connector / `0.0.0.0/0` with strong SCRAM-SHA credentials).
