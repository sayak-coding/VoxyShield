<<<<<<< HEAD
# VoxyShield — AI Voice Detection System

A production-grade web application that detects whether an audio recording is human speech or AI-generated using a CNN + SVM ensemble. Built with FastAPI, React, PyTorch, and scikit-learn.

---

## Architecture overview

```
voice-detector/
├── backend/               FastAPI + ML inference service
│   ├── app/
│   │   ├── core/          Config, security, exceptions, logging
│   │   ├── db/            SQLAlchemy models + session
│   │   ├── ml/            CNN model, feature extraction, model loader
│   │   ├── models/        Pydantic schemas
│   │   ├── routers/       auth, detect, history, health, jobs
│   │   ├── services/      inference, storage
│   │   └── tasks/         Celery async workers
│   ├── alembic/           Database migrations
│   └── tests/             pytest unit + integration tests
├── frontend/              React + TypeScript SPA
│   └── src/
│       ├── api/           Axios client with JWT refresh
│       ├── components/    UI + result components
│       ├── pages/         Detect, Result, History, Dashboard
│       ├── store/         Zustand auth store
│       └── types/         TypeScript interfaces
├── ml_training/           Offline training scripts
│   ├── preprocess.py
│   ├── dataset_loader.py
│   ├── train_cnn.py
│   ├── train_svm.py
│   └── evaluate.py
└── nginx/                 Production Nginx config
```

---

## Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Docker + Docker Compose | ≥ 24 | All services |
| Python | 3.11 | Backend + ML training |
| Node.js | ≥ 20 | Frontend |
| GPU (optional) | CUDA 11.8+ | Faster CNN training |

---

## Quick start (development)

### 1. Clone and configure

```bash
git clone https://github.com/yourorg/voice-detector.git
cd voice-detector

# Copy env template and edit values
cp .env.example .env
```

Open `.env` and set at minimum:
```
SECRET_KEY=your-long-random-secret-here   # generate: openssl rand -hex 64
POSTGRES_PASSWORD=your-db-password
```

### 2. Start all services

```bash
make up
```

This starts:
- **Frontend** → http://localhost:5173
- **Backend API** → http://localhost:8000
- **API docs** → http://localhost:8000/docs
- **Flower** (task monitor) → http://localhost:5555
- **MinIO** (storage console) → http://localhost:9001

### 3. Run database migrations

```bash
make migrate
```

### 4. Train the ML models (required for real detections)

Skip this step during initial development — the app runs with untrained models returning placeholder scores (0.5). Train with real data for accurate results.

```bash
# Prepare your dataset
mkdir -p ml_training/data/real ml_training/data/fake

# Put real voice files in:  ml_training/data/real/  (.wav, .mp3, .flac)
# Put AI voice files in:    ml_training/data/fake/

# Recommended datasets:
#   Real:  LibriSpeech (https://www.openslr.org/12/)
#          VCTK Corpus (https://datashare.ed.ac.uk/handle/10283/3443)
#   Fake:  ASVspoof 2019 LA (https://www.asvspoof.org/)
#          Generate with ElevenLabs, Bark, or Tortoise TTS

# Train CNN (~30–60 min on CPU, ~5 min on GPU)
make train-cnn

# Train SVM (~10–20 min)
make train-svm

# Evaluate both models
make evaluate
```

Trained weights are saved to `backend/ml_weights/` and automatically loaded when the backend restarts.

### 5. Register and start using

1. Open http://localhost:5173
2. Click **Create account**
3. Go to **Detect** → upload a voice file or record from your microphone
4. See the verdict, confidence score, and explainability breakdown

---

## Dataset recommendations

| Dataset | Size | Type | License |
|---------|------|------|---------|
| ASVspoof 2019 LA | ~10k samples | Real + AI-generated | Academic, free |
| LibriSpeech (train-clean-100) | ~28k utterances | Real | CC BY 4.0 |
| VCTK | ~44k utterances | Real | Open database |
| FakeAVCeleb | ~20k videos | AI-generated | Research only |

For best results: aim for **at least 5,000 samples per class**, balanced across genders, accents, and recording conditions.

---

## Running tests

```bash
# All tests
make test

# With coverage report
make test-cov

# Specific test file
cd backend && pytest tests/test_features.py -v

# Only fast unit tests
cd backend && pytest tests/ -v -m "not slow"
```

Expected coverage targets:
- Feature extraction: > 90%
- API endpoints: > 85%
- Inference service: > 80%

---

## API reference

All endpoints require a Bearer token (except `/auth/register`, `/auth/login`, `/health`).

### Authentication

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/register` | Create account |
| POST | `/auth/login` | Get access + refresh tokens |
| POST | `/auth/refresh` | Rotate tokens |
| POST | `/auth/logout` | Revoke refresh token |
| GET | `/auth/me` | Get current user |

### Detection

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/detect/upload` | Synchronous file upload + detection |
| POST | `/detect/async` | Submit to queue, returns `job_id` |
| WS | `/detect/stream?token=<jwt>` | Real-time mic stream |

**Upload example:**
```bash
curl -X POST http://localhost:8000/detect/upload \
  -H "Authorization: Bearer <token>" \
  -F "file=@recording.wav" \
  -F "explain=true"
```

**Response:**
```json
{
  "id": "3f7b1c2a-...",
  "label": "ai_generated",
  "confidence": 0.912,
  "cnn_score": 0.934,
  "svm_score": 0.879,
  "ensemble_score": 0.912,
  "processing_ms": 142,
  "duration_seconds": 4.3,
  "feature_importance": { "mfcc_weights": [...] },
  "shap_values": { "top_features": [...] }
}
```

### History

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/history?page=1&page_size=20&label=ai_generated` | Paginated list |
| GET | `/history/stats` | Aggregate statistics |
| GET | `/history/{id}` | Single result with explainability |
| DELETE | `/history/{id}` | Delete a record |

### Jobs (async)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/jobs/{job_id}` | Poll async job status |

---

## ML model details

### CNN — VoiceDetectorCNN
- **Input**: 128×128 log-mel spectrogram (normalized)
- **Architecture**: 5 convolutional blocks → GlobalAvgPool → Dense → Sigmoid
- **Parameters**: ~2M
- **Training**: AdamW, cosine annealing LR, dropout 0.4, early stopping
- **Inference time**: ~30–80ms on CPU

### SVM
- **Input**: 240-dimensional MFCC vector (40 coefficients × delta + delta2 × mean + std)
- **Pipeline**: StandardScaler → RBF SVM
- **Training**: GridSearchCV with 5-fold stratified CV
- **Inference time**: ~5–15ms

### Ensemble
```
score = 0.6 × CNN_score + 0.4 × SVM_score
label = "ai_generated" if score ≥ 0.5 else "human"
```

### Evaluation metrics
The evaluation script reports AUC-ROC, accuracy, precision, recall, F1, and **EER** (Equal Error Rate — the ASVspoof benchmark metric). Target EER < 5% for production use.

---

## Deployment to production

### Prerequisites
- A Linux server (Ubuntu 22.04 recommended)
- Docker and Docker Compose installed
- A domain name pointing to your server's IP
- Port 80 and 443 open in firewall

### Steps

**1. Copy files to server**
```bash
rsync -avz --exclude='.git' --exclude='node_modules' \
  . user@yourserver.com:/opt/VoxyShield/
```

**2. Configure production environment**
```bash
# On server
cd /opt/VoxyShield
cp .env.example .env.prod
# Edit .env.prod — set all production values, DEBUG=false
```

**3. Upload trained model weights**
```bash
scp backend/ml_weights/cnn_v1.pt user@yourserver.com:/opt/VoxyShield/backend/ml_weights/
scp backend/ml_weights/svm_v1.pkl user@yourserver.com:/opt/VoxyShield/backend/ml_weights/
```

**4. Obtain SSL certificate**
```bash
# Edit nginx/nginx.prod.conf — replace yourdomain.com with your domain
# Start nginx first (HTTP only) to pass ACME challenge
make ssl-init DOMAIN=yourdomain.com EMAIL=you@email.com
```

**5. Deploy**
```bash
make deploy
```

**6. Set up auto-renew for SSL**
```bash
# Add to crontab on server
0 12 * * * docker compose -f /opt/VoxyShield/docker-compose.prod.yml run --rm certbot renew --quiet
```

### GitHub Actions automatic deployment

Set these secrets in your GitHub repository (Settings → Secrets):

| Secret | Value |
|--------|-------|
| `PROD_HOST` | Your server IP or hostname |
| `PROD_USER` | SSH username |
| `PROD_SSH_KEY` | Private SSH key content |
| `PROD_API_URL` | `https://yourdomain.com` |
| `SLACK_WEBHOOK_URL` | Optional — for deploy notifications |

After setting secrets, every push to `main` automatically runs tests, builds Docker images, and deploys.

---

## Environment variables reference

| Variable | Description | Default |
|----------|-------------|---------|
| `SECRET_KEY` | JWT signing key — **change in production** | — |
| `DATABASE_URL` | Async PostgreSQL URL | localhost |
| `REDIS_URL` | Redis connection URL | localhost |
| `CNN_WEIGHT` | CNN contribution to ensemble (0–1) | 0.6 |
| `SVM_WEIGHT` | SVM contribution to ensemble (0–1) | 0.4 |
| `CONFIDENCE_THRESHOLD` | Score above which label = ai_generated | 0.5 |
| `AUDIO_DURATION_LIMIT_SECONDS` | Max audio length accepted | 60 |
| `MAX_FILE_SIZE_MB` | Max upload size | 50 |
| `DEBUG` | Show API docs, verbose logging | true |

---

## Ethical guidelines

This project handles sensitive biometric data (voice recordings). The following standards must be upheld:

- **Privacy**: Never store audio longer than necessary. Implement data retention policies.
- **Consent**: Only process recordings where the speaker has consented.
- **Bias auditing**: Regularly test model performance across gender, age, accent, and language groups. Log and investigate performance gaps.
- **Transparency**: Decisions are advisory only. Always show confidence scores. Never present a single detection as definitive proof.
- **Data security**: All audio files are stored encrypted. Access is scoped to the uploading user only.
- **No surveillance use**: This system must not be used for mass surveillance, unauthorized monitoring, or identification of speakers without consent.

---

## Troubleshooting

**Backend won't start — model not found warning**

This is expected if you haven't trained models yet. The app runs with placeholder scores. Train models with `make train-cnn && make train-svm`.

**`libsndfile` not found**

```bash
# Ubuntu/Debian
sudo apt-get install libsndfile1

# macOS
brew install libsndfile
```

**Celery worker not picking up tasks**

Check Redis is running: `docker compose ps redis`. Check `CELERY_BROKER_URL` in `.env` matches Redis host.

**Frontend can't reach backend**

Check `VITE_API_URL` in `.env` and that the backend container is healthy: `docker compose ps`.

**PostgreSQL connection refused**

Wait for the health check to pass: `docker compose ps postgres`. Run `make migrate` only after postgres shows `healthy`.

---

## License

MIT License — see `LICENSE` for details.
=======
# VoxyShield
An AI-Powered Voice Authenticity
>>>>>>> b0dcb7de262de997323eceab28a9d908a996c2c3
