# LLM (life summaries, day narratives, forecasts)

WhereWeWere's AI features call an OpenAI-compatible chat-completions API that you run yourself. They are configured per user in **Settings → Integrations → Life Summary (LLM)**, not with environment variables. These features use it:

- **Reflect → Life Summary** and postcards from the past
- **Day summary** narratives (`/summary/<date>`)
- **Profile → My Future** forecasts and look-backs
- **Notes → Analysis** theme naming
- **Food** meal suggestions (from your Mealie recipes)

Embeddings (Notes analysis) and audio transcription use their own endpoints, set in their own settings sections; see [Audio notes](audio-notes.md).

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
| `-np 1` | | One request slot. Requests run one at a time; when a long period is condensed in chunks, the chunks queue rather than run in parallel. Each request may take up to 15 minutes, queue time included. |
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

## Settings

| Field | For the LLM machine | Notes |
|---|---|---|
| OpenAI-Compatible API URL | `http://<llm-machine-ip>:8000/v1` | Include `/v1`; the app appends `/chat/completions`. |
| Model Name | `qwen4` | The `--alias` in `start.sh`. |
| Reasoning Level | `medium`, or `none` | `low`/`medium`/`high` are sent as `reasoning_effort`, which vLLM and gpt-oss-style models honour and llama-server ignores for Qwen (Qwen thinks as usual). `none` (or `off`) sends `chat_template_kwargs: {"enable_thinking": false}`, which turns Qwen's thinking off: faster, usually a little less thoughtful. |
| Context Window (tokens) | `262144` | Must match the server's `CTX`. Used to decide whether a period fits in one request or is condensed in chunks first. |
| Image support | on | Needs the server started with vision (`start.sh` prints `Vision: on`). Each photo reserves about 1,200 tokens of the context. |

Thinking is returned by llama-server separately from the answer, so it never shows up in summaries; if a server returns `<think>…</think>` inside the answer instead, WhereWeWere strips it.

## Other servers

Any OpenAI-compatible server works (vLLM, another llama-server, a hosted API without auth). Enter its URL, its model name, and its context window. With vLLM, the reasoning level is passed through as `reasoning_effort`.
