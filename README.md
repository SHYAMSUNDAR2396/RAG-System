# DocMind

> DocMind — a lightweight RAG (Retrieval-Augmented Generation) application combining a Next.js frontend, FastAPI backend, vector DB (Chroma), metadata store (MongoDB), and local LLM runtime (Ollama) with flexible providers.

**Architecture diagram**

```mermaid
flowchart LR
  Browser["User (Browser / Client)"]

  subgraph Frontend [Next.js Frontend]
    FE["Next.js App\n(/frontend)"]
  end

  subgraph Backend [FastAPI Backend]
    API["FastAPI App\n(main.py)"]
    subgraph Routers [Routers]
      RAuth["auth"]
      RNotebooks["notebooks"]
      RChat["chat"]
      RDocs["documents"]
      RSettings["settings"]
    end
    subgraph Services [Services]
      SAuth["auth"]
      SIngestion["ingestion /\ningestion_pipeline"]
      SRetrieval["retrieval"]
      SLLM["llm / generation"]
      SSynthesis["synthesis"]
      SDocsStore["documents_store"]
    end
  end

  subgraph Infra [Infrastructure]
    Mongo[("MongoDB\nmetadata & sessions")]
    Chroma[("ChromaDB\nvector store per notebook")]
    Ollama["Ollama\n(local LLM)"]
    External["External LLM APIs\n(OpenAI, HF, Cohere)"]
  end

  Browser -->|HTTP / WebSocket| FE
  FE -->|REST / WebSocket| API
  API --> RAuth & RNotebooks & RChat & RDocs & RSettings
  RAuth --> SAuth
  RNotebooks --> SIngestion
  RDocs --> SIngestion & SDocsStore
  RChat --> SRetrieval --> SSynthesis --> SLLM
  RSettings --> SDocsStore

  SAuth -->|users/sessions| Mongo
  SIngestion -->|metadata| Mongo
  SIngestion -->|embeddings| Chroma
  SRetrieval -->|similarity search| Chroma
  SDocsStore -->|doc metadata| Mongo
  SLLM -->|local inference| Ollama
  SLLM -->|optional provider| External

  classDef infra fill:#f9f,stroke:#333,stroke-width:1px;
  class Infra infra;
```

**Workflow diagram (upload → query)**

```mermaid
sequenceDiagram
  actor U as User
  participant FE as Next.js Frontend
  participant API as FastAPI Backend
  participant Ing as Ingestion Service
  participant Ret as Retrieval Service
  participant LLM as LLM Service
  participant Chroma as ChromaDB
  participant Mongo as MongoDB

  U->>FE: Upload document
  FE->>API: POST /notebooks/{id}/documents
  API->>Ing: partition + chunk + embed
  Ing->>Chroma: write chunk embeddings
  Ing->>Mongo: write document metadata
  API-->>FE: upload complete

  U->>FE: Ask question
  FE->>API: POST /notebooks/{id}/query
  API->>Ret: retrieve(query)
  Ret->>Chroma: similarity/MMR/hybrid search
  Chroma-->>Ret: top-k chunks
  Ret-->>API: ranked chunks
  API->>LLM: synthesize(query, chunks)
  LLM-->>API: answer
  API->>Mongo: append chat message
  API-->>FE: answer
  FE-->>U: render response
```

**Data flow diagram**

```mermaid
flowchart TD
  A[User uploads file] --> B[Backend: partition & chunk]
  B --> C{DISABLE_AI_SUMMARIES?}
  C -->|false| D[LLM-enhanced chunk summaries]
  C -->|true| E[Skip summaries]
  D --> F[HuggingFace embeddings]
  E --> F
  F --> G[(ChromaDB\nper-notebook collection)]
  B --> H[(MongoDB\ndocument metadata)]

  I[User query] --> J[Retrieval strategy\nsimilarity / MMR / multi-query / RRF / hybrid]
  J --> G
  G --> K[Top-k chunks]
  K --> L[LLM synthesis\nquery + chunks]
  L --> M[Answer]
  M --> N[(MongoDB\nchat session)]
  M --> O[Frontend response]
```

**Chunking & reranking diagram**

```mermaid
flowchart TD
  subgraph Chunking [Ingestion-time chunking]
    A[Raw file: pdf/docx/pptx/html/md/txt] --> B[Docling loader\nexport_to_markdown]
    B --> C[RecursiveCharacterTextSplitter\nchunk_size + chunk_overlap]
    C --> D[HuggingFace embeddings]
    D --> E[(ChromaDB\nper-notebook collection)]
  end

  subgraph Reranking [Query-time hybrid rerank]
    Q[User query] --> QV[LLM: generate 4 query variations\n+ original = 5 queries]
    QV --> LOOP{for each of 5 queries}
    LOOP --> V[Vector search\ntop 20 via Chroma]
    LOOP --> K[BM25 keyword search\ntop 20]
    V --> RRF1[Local RRF fusion\nvector + BM25 -> top 3]
    K --> RRF1
    RRF1 --> RRF2[Global RRF fusion\nacross 5 queries -> top 5]
    RRF2 --> CE[SBERT CrossEncoder\nms-marco-MiniLM-L-6-v2]
    CE --> TOP3[Top 3 reranked chunks]
  end

  E -.-> V
  E -.-> K
  TOP3 --> SYN[LLM synthesis]
```

Notes:
- Other retrieval modes (`similarity`, `mmr`, `multi_query`, `rrf`) skip the BM25 + CrossEncoder steps and return chunks straight from vector search/RRF — see [docmind/backend/services/retrieval.py](docmind/backend/services/retrieval.py).
- Chunking parameters (`default_chunk_size`, `default_chunk_overlap`) are configured in `config.py` — see [docmind/backend/services/ingestion_pipeline.py](docmind/backend/services/ingestion_pipeline.py).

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
