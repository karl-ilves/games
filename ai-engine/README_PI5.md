# Playard Game AI — Pi 5 Upgrade Guide

The architecture in `ai-engine/` runs identically on both **RPi 3B (`s.2`)** and **Raspberry Pi 5**:

## Running Today on RPi 3B (`rpi3b` profile)
- Pure Python 3 stdlib (< 30 MB RAM)
- 2-Layer Causal Self-Attention + Positional Embeddings + RMSNorm + Feed-Forward (`L=2`, `D=48`, `H=4`, `context=36`, `max_vocab=1400`)
- Morphological stem + täpitäht normalization + typo tolerance (`language_nlu.py`)
- Symbolic math, algebra, sequences, geometry, riddles & logic verifier (`math_solver.py`, `logic_and_memory.py`)
- Batched Wikipedia reading comprehension (`knowledge_researcher.py`) + Critic Verification (`reasoning_engine.py`)
- Persistent checkpoint (`data/checkpoint.json`) and 15-message working memory (`data/memory.json`)

## Switching to Raspberry Pi 5 (`pi5` profile)
1. Copy `/opt/playard-ai/` to the Pi 5 and set environment variable in systemd service:
   ```ini
   Environment=PLAYARD_AI_PROFILE=pi5
   ```
   This unlocks `L=3`, `D_MODEL=128`, `N_HEADS=8`, `CONTEXT_LEN=96`, `MAX_VOCAB=6000` without changing `agent_tools.py`, `server.py`, or `/ai/` UI.
