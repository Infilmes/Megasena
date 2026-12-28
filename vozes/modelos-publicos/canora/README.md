---
license: apache-2.0
library_name: kokoro
pipeline_tag: text-to-speech
language:
  - pt
base_model: hexgrad/Kokoro-82M
base_model_relation: finetune
tags:
  - text-to-speech
  - tts
  - canora
  - kokoro
  - portuguese
  - brazilian-portuguese
  - pt-br
  - speech-synthesis
  - onnx
  - transformers.js
---

<p align="center">
  <img src="https://media.empiriolabs.ai/assets/hf/org-banner-v3.png" alt="Canora Portuguese" width="100%">
</p>

<p align="center">
  <a href="https://empiriolabs.ai"><b>Website</b></a> &nbsp;·&nbsp;
  <a href="https://huggingface.co/empiriolabsai"><b>All models</b></a> &nbsp;·&nbsp;
  <a href="https://platform.empiriolabs.ai"><b>Platform</b></a> &nbsp;·&nbsp;
  <a href="https://discord.gg/bM52azW4ZD"><b>Discord</b></a>
</p>

# Canora Portuguese

Canora Portuguese is a Brazilian Portuguese text-to-speech (TTS) model with two voices, `beatriz` (female) and `rafael` (male). It has 82 million parameters, the size and speed of Kokoro-82M, and loads in the standard `kokoro` Python package. ONNX weights in full precision, half precision and int8 are included for ONNX Runtime and transformers.js.

**Em português:** Canora Portuguese é um modelo de síntese de voz (TTS) em português do Brasil com uma voz feminina e uma masculina, de uso livre sob a licença Apache 2.0, inclusive para fins comerciais.

Try it in your browser, with nothing to install: [Canora text-to-speech](https://huggingface.co/spaces/empiriolabsai/canora-text-to-speech).

<audio controls src="https://media.empiriolabs.ai/assets/hf/canora-portuguese/files/e768ec63a5213e43/beatriz_01.mp3"></audio>

## Highlights

- **Two voices:** `beatriz` (female) and `rafael` (male).
- **Numbers, dates, times and prices** are read the way a Brazilian Portuguese speaker says them.
- **More intelligible than every Piper voice** we tested: lower word error rate on 200 held-out sentences.
- **Higher naturalness score than every Piper voice and the Kokoro-82M voices `pf_dora`, `pm_alex` and `pm_santa`** we tested (UTMOS).
- **Sounds native:** `openai/whisper-large-v3` identifies every voice as Portuguese with a mean probability of 0.99 or more, as high as the native voices it was compared with.
- **Small and light:** 82 million parameters, the size and speed of Kokoro-82M; the int8 ONNX file is 115 MB.
- **Standard package:** stock `kokoro`, plus a one-file text-to-phoneme module in this repository.
- **Apache 2.0:** free for commercial use.

## Samples

| Voice | Text | Audio |
|---|---|---|
| `beatriz` (female) | Bom dia! Hoje teremos um dia ensolarado, com temperaturas de cerca de 21 graus. | <audio controls src="https://media.empiriolabs.ai/assets/hf/canora-portuguese/files/e768ec63a5213e43/beatriz_01.mp3"></audio> |
| `beatriz` (female) | O trem para São Paulo sai às 14h35 da plataforma 5. | <audio controls src="https://media.empiriolabs.ai/assets/hf/canora-portuguese/files/53b5cfbecff2ce0a/beatriz_02.mp3"></audio> |
| `beatriz` (female) | Aqui, uma xícara de café custa R$ 5,50, com biscoito incluído. | <audio controls src="https://media.empiriolabs.ai/assets/hf/canora-portuguese/files/ac9a04f5b8166a46/beatriz_05.mp3"></audio> |
| `rafael` (male) | Bom dia! Hoje teremos um dia ensolarado, com temperaturas de cerca de 21 graus. | <audio controls src="https://media.empiriolabs.ai/assets/hf/canora-portuguese/files/5bb0df5c2983d827/rafael_01.mp3"></audio> |
| `rafael` (male) | O trem para São Paulo sai às 14h35 da plataforma 5. | <audio controls src="https://media.empiriolabs.ai/assets/hf/canora-portuguese/files/0685367f9805d792/rafael_02.mp3"></audio> |
| `rafael` (male) | Aqui, uma xícara de café custa R$ 5,50, com biscoito incluído. | <audio controls src="https://media.empiriolabs.ai/assets/hf/canora-portuguese/files/5d318fca76c1492a/rafael_05.mp3"></audio> |

More samples (ten per voice) are in the `samples` folder.

## Results

<p align="center"><img src="https://media.empiriolabs.ai/assets/hf/canora-portuguese/v1/results.png" alt="Word error rate and naturalness of Canora Portuguese beatriz (2.97%, UTMOS 4.19), rafael (3.43%, UTMOS 4.04) against 7 other Portuguese voices, whose best scores are 2.97% and UTMOS 3.81" width="100%"></p>

Measured by EmpirioLabs on 2026-11-24 on 200 Portuguese sentences the model never saw. Every system read the same sentences; `openai/whisper-large-v3` transcribed each clip and the transcript was compared with the text (WER: word error rate, lower is better). UTMOS is an automatic estimate of naturalness on a 1 to 5 scale (higher is better). Bold marks the best score in a column.

| System | WER | UTMOS |
|---|---:|---:|
| **Canora Portuguese** `beatriz` | **2.97%** | **4.19** |
| **Canora Portuguese** `rafael` | 3.43% | 4.04 |
| Kokoro-82M `pf_dora` | **2.97%** | 3.73 |
| Kokoro-82M `pm_alex` | 3.14% | 3.51 |
| Kokoro-82M `pm_santa` | 4.42% | 3.03 |
| Piper `pt_BR-cadu-medium` | 5.30% | 3.81 |
| Piper `pt_BR-faber-medium` | 6.99% | 3.43 |
| Piper `pt_BR-edresson-low` | 11.93% | 2.84 |
| Piper `pt_BR-jeff-medium` | 15.72% | 2.43 |

Language ID, the mean probability `openai/whisper-large-v3` gives Portuguese on the same clips: `beatriz` 0.99, `rafael` 0.99; the other voices 0.99 to 1.00.

`pf_dora`, `pm_alex` and `pm_santa` are the Portuguese voices of [hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) itself, run with the stock `kokoro` package.

The int8 ONNX file measures `beatriz` 3.26% WER and UTMOS 3.43, `rafael` 3.38% WER and UTMOS 3.33 on the same sentences.

Speed, 60 sentences on 4 threads of an AMD EPYC 7713 64-Core Processor (audio seconds per second of computation): PyTorch 2.5x real time, ONNX full precision 2.8x, ONNX int8 3.2x. Speed depends on the processor and the number of threads; the architecture is Kokoro-82M's, so it matches Kokoro-82M on the same machine.

## Quickstart

Install the packages and the `espeak-ng` program, which the text-to-phoneme module calls (`apt install espeak-ng`, `brew install espeak-ng`, or the Windows installer from the espeak-ng releases).

```bash
pip install kokoro soundfile huggingface_hub
```

```python
import importlib, sys
from pathlib import Path
import soundfile as sf
import torch
from huggingface_hub import hf_hub_download
from kokoro import KModel

REPO = "empiriolabsai/canora-portuguese"
sys.path.insert(0, str(Path(hf_hub_download(REPO, "g2p_pt.py")).parent))
g2p = importlib.import_module("g2p_pt").PortugueseG2P()
model = KModel(repo_id=REPO, config=hf_hub_download(REPO, "config.json"),
               model=hf_hub_download(REPO, "canora-portuguese.pth")).eval()
voice = torch.load(hf_hub_download(REPO, "voices/beatriz.pt"), weights_only=True)

phonemes, _ = g2p("O trem para São Paulo sai às 14h35 da plataforma 5.")
with torch.no_grad():
    audio = model(phonemes, voice[len(phonemes) - 1], 1.0)
sf.write("speech.wav", audio.numpy(), 24000)
```

The third argument of `model(...)` is the speed (1.0 is normal). Keep one call to about 500 phonemes; split longer text into sentences and join the audio.

### ONNX Runtime

Continuing the example above, the same phonemes and voice run on ONNX Runtime (`pip install onnxruntime`):

```python
import json
import numpy as np
import onnxruntime as ort

vocab = json.load(open(hf_hub_download(REPO, "config.json")))["vocab"]
session = ort.InferenceSession(hf_hub_download(REPO, "onnx/model.onnx"))
ids = [0] + [vocab[p] for p in phonemes if p in vocab] + [0]
audio = session.run(None, {
    "input_ids": np.array([ids], dtype=np.int64),
    "style": voice[len(phonemes) - 1].numpy(),
    "speed": np.ones(1, dtype=np.float32),
})[0].reshape(-1)
```

`onnx/model.onnx` is full precision, `onnx/model_fp16.onnx` half precision and `onnx/model_quantized.onnx` int8, the smallest (its scores are in Results). In JavaScript, transformers.js loads the same files as `StyleTextToSpeech2Model` and takes the same inputs: phoneme ids from `config.json` and one row of `voices/<name>.bin` (raw float32, `[510, 256]`). The text-to-phoneme module itself is Python.

## Voices

| Voice | Description |
|---|---|
| `beatriz` | A clear, warm adult female voice, calm and even. |
| `rafael` | A clear, warm adult male voice, medium-low and calm. |

The voices are designed voices, not recordings or imitations of a real person.

## Intended use

Reading Portuguese text aloud with Brazilian Portuguese pronunciation, in applications, accessibility tools, voice assistants, audiobooks and prototypes, on a server, a laptop or in the browser.

## Limitations

- Brazilian Portuguese pronunciation only: Portuguese text written for other regions is read the Brazilian Portuguese way, and words from other languages are read with Brazilian Portuguese pronunciation.
- One speaking style per voice, with no emotion or emphasis control; the same text always gives the same audio.
- Pronunciation follows the text-to-phoneme module, which relies on `espeak-ng`; rare names and loanwords can be mispronounced.
- Scores above come from automatic measures (speech recognition and UTMOS), not from listening tests.
- Do not use it to impersonate a person or to mislead listeners about whether speech is synthetic.

## Other languages

Canora text-to-speech in other languages: [Dutch](https://huggingface.co/empiriolabsai/canora-dutch), [French](https://huggingface.co/empiriolabsai/canora-french), [German](https://huggingface.co/empiriolabsai/canora-german), [Italian](https://huggingface.co/empiriolabsai/canora-italian), [Korean](https://huggingface.co/empiriolabsai/canora-korean), [Norwegian](https://huggingface.co/empiriolabsai/canora-norwegian), [Polish](https://huggingface.co/empiriolabsai/canora-polish), [Russian](https://huggingface.co/empiriolabsai/canora-russian), [Spanish](https://huggingface.co/empiriolabsai/canora-spanish), [Turkish](https://huggingface.co/empiriolabsai/canora-turkish). They are listed together in the [Canora text-to-speech](https://huggingface.co/collections/empiriolabsai/canora-text-to-speech) collection.

## About EmpirioLabs AI

EmpirioLabs AI builds AI models, from decision models to open text-to-speech and classifier models, and offers
specialized AI model hosting for open, proprietary, and custom stacks, with GPU Cloud instances and hosted AI agents
on the same platform.
[Website](https://empiriolabs.ai) · [Platform](https://platform.empiriolabs.ai) · [Docs](https://docs.empiriolabs.ai)

## License

Apache 2.0. The weights and code in this repository may be used commercially. See
[LICENSE](https://huggingface.co/empiriolabsai/canora-portuguese/blob/main/LICENSE) and
[NOTICE](https://huggingface.co/empiriolabsai/canora-portuguese/blob/main/NOTICE).
