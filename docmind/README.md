# DocMind

> DocMind — a lightweight RAG (Retrieval-Augmented Generation) application combining a Next.js frontend, FastAPI backend, vector DB (Chroma), metadata store (MongoDB), and local LLM runtime (Ollama) with flexible providers.

**Architecture diagram**

```mermaid
flowchart LR
  subgraph User
    Browser["User (Browser / Client)"]
  end

  subgraph Frontend [Next.js Frontend]
    FE["Next.js App\n(/frontend)"]
  end

  subgraph Backend [FastAPI Backend]
    API["FastAPI API\n(/backend)"]
    Routers["Routers: auth, notebooks, settings, documents"]
    Services["Services: ingestion, retrieval, llm, synthesis, documents_store"]
  end

  subgraph Infra [Infrastructure]
    Mongo["MongoDB\n(metadata & sessions)"]
    Chroma["ChromaDB\n(vector store per notebook)"]
    Ollama["Ollama (local LLM)"]
    External["External LLMs / APIs\n(OpenAI, HF, Cohere)"]
  end

  Browser -->|HTTP / WebSocket| FE
  FE -->|REST / Websocket| API
  API --> Routers
  Routers --> Services
  Services -->|metadata| Mongo
  Services -->|vectors| Chroma
  Services -->|LLM calls| Ollama
  Services -->|optional LLM| External
  Ollama -->|model storage| Ollama
  External -->|API| Services

  classDef infra fill:#f9f,stroke:#333,stroke-width:1px;
  class Infra infra;
```

**High-level overview**
- **Frontend**: Next.js app located at [docmind/frontend](docmind/frontend) — React UI, authentication flows, chat/studio pages, file upload and notebook interfaces.
- **Backend**: FastAPI app located at [docmind/backend](docmind/backend) — exposes REST endpoints and orchestrates ingestion, retrieval, LLM synthesis, user/session management.
- **Vector store**: ChromaDB per-notebook vector collections managed by `services.ingestion.get_vectorstore`.
- **Metadata DB**: MongoDB (async motor client) used for users, notebooks, chat sessions and document metadata (`db/database.py`).
- **LLM runtime**: Ollama for local model hosting (configured in `docker-compose.yml`). Backend supports other providers via env vars (OpenAI, HF, Cohere).

**Key components & responsibilities**
- **Routers**: `routers/*.py`—API surface for auth, notebooks and settings.
- **Ingestion**: `services/ingestion.py` and `services/ingestion_pipeline.py` — file partitioning, chunking, AI-enhanced summaries, embeddings, and vector store writes.
- **Retrieval**: `services/retrieval.py` — similarity, MMR, multi-query, RRF and hybrid rerank strategies.
- **LLM layer**: `services/llm.py` & `services/generation.py` — provider-agnostic LLM calls, structured outputs and generation orchestration.
- **Documents store**: `services/documents_store.py` — helpers for storing and retrieving original document metadata.

**Data flow**
1. User uploads a file via the frontend -> POST to backend `/notebooks`/documents endpoints.
2. Backend `ingestion` partitions the file, creates smart chunks, optionally runs AI summaries, and embeds via HuggingFace embeddings.
3. Chunks and embeddings are stored in a per-notebook Chroma collection; metadata is persisted to MongoDB.
4. User issues a query via UI -> backend runs retrieval (selected strategy) to get top chunks.
5. Selected chunks + user query are forwarded to the LLM service for synthesis; final answer returned to frontend and appended to chat session stored in MongoDB.

**Deployment (Docker Compose)**
- The repository includes a compose manifest at [docmind/docker-compose.yml](docmind/docker-compose.yml). Key services:
  - `ollama`: local LLM server (exposes 11434)
  - `backend`: FastAPI app (exposes 8000)
  - `frontend`: Next.js app (exposes 3000)

Start everything locally:

```bash
cd docmind
docker compose up --build
```

After startup:
- Frontend: http://localhost:3000
- Backend API: http://localhost:8000 (OpenAPI docs: http://localhost:8000/docs)

**Environment variables (examples)**
Create a `.env` in the `docmind` folder with the following values (sensible defaults shown):

```env
MONGO_URI=mongodb://localhost:27017
GOOGLE_API_KEY=your_google_key
COHERE_API_KEY=
OPENAI_API_KEY=
HF_TOKEN=
OLLAMA_BASE_URL=http://ollama:11434
LLM_MODEL=llama3
LLM_PROVIDER=ollama
CHROMA_API_KEY=
CHROMA_TENANT=
CHROMA_DATABASE=
CHROMA_COLLECTION_PREFIX=docmind
CHROMA_PERSIST_DIR=./.chroma
JWT_SECRET_KEY=change-me
NEXTAUTH_SECRET=change-me
DISABLE_AI_SUMMARIES=true
```

Notes:
- If `CHROMA_API_KEY` / cloud Chroma settings are provided, the backend will use the Chroma Cloud client; otherwise it will persist locally under `CHROMA_PERSIST_DIR`.
- `DISABLE_AI_SUMMARIES=true` will skip LLM-enhanced chunk summaries (useful when running without API keys or to reduce costs).

**Local development**
- Backend:
  ```bash
  cd docmind/backend
  python -m venv .venv
  source .venv/bin/activate
  pip install -r requirements.txt
  uvicorn main:app --reload --host 0.0.0.0 --port 8000
  ```
- Frontend:
  ```bash
  cd docmind/frontend
  npm install
  npm run dev
  ```

**Useful endpoints**
- Health: `GET /api/health` (see `main.py`).
- OpenAPI UI: `GET /docs` on the backend.

**Development notes & scaling**
- Vector storage and embeddings are handled per-notebook — consider sharding or separating collections for tenant-scale usage.
- For production, prefer managed MongoDB (Atlas), and a cloud-hosted Chroma or other vector DB to support concurrency and durability.
- Ollama is convenient for local inference. Swap to OpenAI/HF/Cohere via env vars for cloud hosting.
- Indexing large datasets: use background workers / job queue (e.g., Celery / RQ) to avoid blocking request handlers.

**Where to look in the code**
- Backend entry: [docmind/backend/main.py](docmind/backend/main.py)
- DB client setup: [docmind/backend/db/database.py](docmind/backend/db/database.py)
- Ingestion and vectorstore: [docmind/backend/services/ingestion.py](docmind/backend/services/ingestion.py)
- Retrieval strategies: [docmind/backend/services/retrieval.py](docmind/backend/services/retrieval.py)
- Docker compose: [docmind/docker-compose.yml](docmind/docker-compose.yml)

**Troubleshooting**
- If Mongo connection fails, check `MONGO_URI` and container/network reachability.
- If Chroma calls error, verify `CHROMA_*` env vars or `CHROMA_PERSIST_DIR` permissions.
- If Ollama fails to serve models, check volume permissions and logs from the `ollama` service.

---

If you'd like, I can also:
- add a diagram image file exported from the mermaid above,
- generate a minimal `.env.example` and starter `Makefile`, or
- update the top-level `README.md` to reference this `docmind/README.md`.

Created by GitHub Copilot.
