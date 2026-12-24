# LLM (life summaries, day narratives, forecasts)

WhereWeWere's AI features use language models you set up yourself: your own OpenAI-compatible server (llama.cpp, vLLM), Anthropic, Google Gemini or OpenAI. They are configured per user in **Data → Connections → LLM**, not with environment variables. These features use them:

- **Reflect → Life Summary** and postcards from the past
- **Day summary** narratives (`/summary/<date>`)
- **Profile → My Future** forecasts and look-backs
- **Data Toys → Band Class**
- **Band Class → Search Constellation**: groups and names your imported Google searches, from examples of them, and writes what your companion says about them. It has a row of its own in **Who writes what**, so you can keep it on your own server.
- **Notes → Analysis** theme naming
- **Food** meal suggestions (from your Mealie recipes)

Audio transcription uses its own endpoint; see [Audio notes](audio-notes.md). Embeddings (Notes analysis, and the Search Constellation, which sends every distinct search) are set in **Data → Connections → Note embeddings**: pick one of your LLM configurations to use its server and key, or enter another address. Anthropic has no embeddings. Changing the default LLM never changes the embeddings server.

Docker Compose ships an optional embeddings service ([llama.cpp](https://github.com/ggml-org/llama.cpp) with Qwen3-Embedding-0.6B; about 1.8 GB of memory on an NVIDIA GPU):

```bash
docker compose --profile embeddings up -d embeddings
```

Then in **Data → Connections → Note embeddings** choose **Its own address**, URL `http://embeddings:8080/v1`, model `qwen3-embedding-0.6b`, no key. The first start downloads the model (about 640 MB). After changing the model, run Notes analysis again, and redraw the Search Constellation if you have one: vectors of different models can't be compared.

## Several configurations

Add as many as you like; one is the **default**. **Who writes what** lists the features: each uses the default unless you send it to another configuration. Removing a configuration returns its features to the default, and the default can only be removed last, so data never moves to another service without you choosing it.

- **Only the chosen configuration is used.** If it fails, the feature shows the error with the configuration's name; nothing else is tried.
- **Cloud providers get the same data a local model would**: notes, moods, places, health and so on. They're marked "Data leaves your network". Photos are only sent with **Image support** on, which starts off for them.
- **API keys are write-only.** They're stored on the server and shown as their last four characters. Pointing a configuration at another provider or server forgets its key. Backups leave keys out, so enter them again after a restore on a new server.

| Field | Notes |
|---|---|
| Model | Loaded from the provider once the address or key is in (which also checks the connection), or typed. |
| Reasoning | "Model's default" sends nothing. Not every model takes every level; an error says so. Anthropic has no "none": use `low`. |
| Context window | Filled in when the provider reports it (Anthropic, Google, vLLM, llama-server). OpenAI doesn't, so check the model's page. Decides whether a period fits in one request or is condensed in chunks first. Band Class (with the Search Constellation) lets a reply, thinking included, take up to half of it. |
| Longest reply | The model's output limit, if reported. Cloud requests ask for 16,000 tokens more than the reply needs, because hidden thinking counts towards the limit; this caps that. Set it if a model refuses the request as too long. |

OpenAI and Google are called through chat completions (Google's OpenAI-compatible endpoint), so OpenAI models that only work with its Responses API can't be used. The provider code is in `server/src/services/llmProviders.ts`, the requests in `llmClient.ts`.

## The LLM machine (llama.cpp)

The reference setup is a separate machine on the local network with two RTX 4090s, running llama.cpp's `llama-server` with Unsloth's **Qwen4-35B-A3B** GGUF (`UD-Q6_K_XL` by default, about 52 GB; `QUANT=` picks another) plus its vision projector (`mmproj-BF16.gguf`). Three scripts on that machine manage it; everything lives under `~/llm` (override with `BASE=`):

| Script | What it does |
|---|---|
| `install.sh` | One-time setup, safe to re-run to update: installs build tools and the CUDA toolkit, builds `llama-server` from llama.cpp master for the 4090 (`sm_89`), and downloads the model with the Hugging Face CLI into `~/llm/models/Qwen4-35B-A3B-GGUF/<QUANT>/`, and the vision projector to `~/llm/models/Qwen4-35B-A3B-GGUF/mmproj-BF16.gguf`. |
| `start.sh` | Starts `llama-server` in the background, waits until `/health` answers, and prints whether vision is on, the URL and GPU memory. Log: `~/llm/logs/llama-server.log`, PID: `~/llm/llama-server.pid`. |
| `stop.sh` | Stops it (SIGTERM, then SIGKILL after 30 s). |

How `start.sh` runs the server, and what that means for WhereWeWere:

| Setting | Default | Effect on WhereWeWere |
|---|---|---|
| `HOST` / `PORT` | `0.0.0.0` / `8000` | Listens on the LAN. API URL: `http://<llm-machine-ip>:8000/v1`. |
| `--alias qwen4` | | Model name to enter in Settings: `qwen4`. |
| `CTX` | `262144` | Context window. Enter the same number in Settings (the app's default is 262144). The model's native context is 1,048,576, but `UD-Q6_K_XL` plus vision doesn't fit 1M in 2×24 GB. For a bigger context, start with `CTX=...` (or use `QUANT=UD-Q5_K_XL`, downloaded with `install.sh`, for the full 1M) and raise the Settings value to match. A Settings value above the server's `CTX` makes long periods fail with a context-size error. |
| `-np 1` | | One request slot. Requests run one at a time; when a long period is condensed in chunks, the chunks queue rather than run in parallel. A request may wait up to an hour for its turn, and once a streamed reply has started, up to 15 minutes between pieces of it. |
| `--jinja` | | Uses the model's chat template, so the reasoning level `none` can turn thinking off (see below). |
| `MTP_DRAFT` | `1` | Speculative decoding with the model's MTP head; speed only. |
| Sampling | temp 1.0, top-p 0.95, top-k 20, min-p 0 | Set on the server; WhereWeWere sends no sampling parameters. |
| `VISION` | `1` | Loads the vision projector (`--mmproj`), so Qwen can see images: tick **Image support** and Life Summary sends up to 10 Immich photos from the period. If `start.sh` prints `Vision: OFF` (projector missing: re-run `install.sh`) or you start it with `VISION=0`, untick Image support, or requests that include photos are rejected. |
| No `--embeddings` | | This server doesn't serve `/v1/embeddings`; Notes analysis needs a separate embedding endpoint. |

Check it from the WhereWeWere host (the server container must be able to reach the LLM machine's IP):

```bash
curl http://<llm-machine-ip>:8000/health
curl http://<llm-machine-ip>:8000/v1/models   # lists "qwen4"
```

## Settings for the LLM machine

| Field | For the LLM machine | Notes |
|---|---|---|
| API URL | `http://<llm-machine-ip>:8000/v1` | Include `/v1`; the app appends `/chat/completions`. |
| Model | `qwen4` | The `--alias` in `start.sh`. |
| Reasoning | `medium`, or `none` | `low`/`medium`/`high` are sent as `reasoning_effort`, which vLLM and gpt-oss-style models honour and llama-server ignores for Qwen (Qwen thinks as usual). `none` (or `off`) sends `chat_template_kwargs: {"enable_thinking": false}`, which turns Qwen's thinking off: faster, usually a little less thoughtful. |
| Context Window (tokens) | `262144` | Must match the server's `CTX`. Used to decide whether a period fits in one request or is condensed in chunks first. |
| Image support | on | Needs the server started with vision (`start.sh` prints `Vision: on`). Each photo reserves about 1,200 tokens of the context. |

Thinking is returned by llama-server separately from the answer, so it never shows up in summaries; if a server returns `<think>…</think>` inside the answer instead, WhereWeWere strips it.

## Other servers

Any OpenAI-compatible server works (vLLM, another llama-server, a hosted API). Enter its URL, its key if it needs one, its model and its context window. With vLLM, the reasoning level is passed through as `reasoning_effort`.
