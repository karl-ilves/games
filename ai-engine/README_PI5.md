# Playard Game AI — Pi 5 Upgrade Guide

The current architecture in `ai-engine/` runs identically on both **RPi 3B (`s.2`)** and **Raspberry Pi 5**:

## Running Today on RPi 3B (`rpi3b` profile)
- Pure Python 3 stdlib (< 30 MB RAM)
- 2-Head Causal Self-Attention + Positional Embeddings + RMSNorm + Feed-Forward (`D=32`, `context=24`)
- Persistent checkpoint (`data/checkpoint.json`) and 15-message action memory (`data/memory.json`)
- Gemini-style `Think -> Tool -> Synthesize` pipeline (`math_calc`, `time_now`, `wiki_search`, `playard_info`, `memory_reflect`, `system_status`, `neural_transformer`)

## Switching to Raspberry Pi 5 (`pi5` profile)
1. Copy `/opt/playard-ai/` to the Pi 5 and set environment variable in systemd service:
   ```ini
   Environment=PLAYARD_AI_PROFILE=pi5
   ```
   This unlocks `D_MODEL=96`, `N_HEADS=4`, `CONTEXT_LEN=64`, `MAX_VOCAB=4000` (and can later swap `transformer_engine.py` with PyTorch on Pi 5 without changing `agent_tools.py`, `server.py`, or `/ai/` UI).
