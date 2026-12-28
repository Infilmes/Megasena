---
language:
- pt
license: apache-2.0
pipeline_tag: text-to-speech
base_model: hexgrad/Kokoro-82M
tags:
- onnx
- brazilian-portuguese
- prosody
- text-to-speech
datasets:
- google/fleurs
---

# Sopro · português brasileiro

“Eu achei que você não vinha.”

Lê essa frase com um sorriso. Agora fala baixinho, com medo de parecer triste.
O Sopro nasceu da vontade de ouvir essa diferença sem mudar uma palavra.

Este repositório traz o **modelo compacto do Sopro** da Vogal Lab, em ONNX,
com as vozes sintéticas Luma e Bento. A saída é WAV mono a 24 kHz. O grafo
de 327 MB roda em CPU. O código completo, os textos de treino e os testes
estão no [GitHub](https://github.com/davi-1337/sopro).
O [relatório técnico](./sopro.pdf) descreve o que funcionou e os limites.

## Ouvir a mesma frase

Os quatro arquivos desta tabela são saídas do próprio `sopro.onnx` com os
perfis de interpretação da versão publicada.

| Voz | Alegre | Triste |
| --- | --- | --- |
| Luma | [Ouvir](./examples/luma-sopro-alegre.wav) | [Ouvir](./examples/luma-sopro-triste.wav) |
| Bento | [Ouvir](./examples/bento-sopro-alegre.wav) | [Ouvir](./examples/bento-sopro-triste.wav) |

## Rodar no Mac

Use [uv](https://docs.astral.sh/uv/) e Python 3.12. O checkout do GitHub
baixa o grafo daqui na primeira síntese compacta e verifica o SHA-256.

```sh
git clone https://github.com/davi-1337/sopro.git
cd sopro
uv run --locked python -m sopro say 'Eu achei que você não vinha.' --voice luma --emotion alegre --out luma.wav
uv run --locked python -m sopro say 'Eu achei que você não vinha.' --voice bento --emotion triste --out bento.wav
uv run --locked python -m sopro studio
```

Se você já baixou uma cópia completa deste repositório do Hub, pode executar
os comandos `uv run` diretamente na pasta que contém `sopro.json`, `sopro.onnx`
e `pyproject.toml`. O exemplo com emoção explícita dispensa outros pesos.

Abra [o estúdio](http://127.0.0.1:7860) para editar o texto, mudar a velocidade
e baixar o áudio. O modo automático pode baixar à parte o MiniLM multilíngue.
Ele estima a intenção pelo texto. Há seis interpretações para escolher à mão.

![Estúdio com a opção Expressivo instalada](./docs/preview.png)

Em Apple Silicon, o comando abaixo também habilita **Expressivo**
([Qwen3-TTS](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice))
e **Conversa** ([VoxCPM2](https://huggingface.co/openbmb/VoxCPM2)).
O estúdio passa a abrir no Expressivo. Os dois modelos têm downloads próprios
e pesos congelados. Os timbres variam entre motores.

```sh
uv run --locked --extra expressivo python -m sopro studio
```

Nos [exemplos](./examples), os nomes contendo `expressivo` são do Qwen.
Os quatro arquivos `luma-empolgada`, `luma-triste`, `bento-calma` e
`bento-surpresa` são do VoxCPM2. As duas referências de identidade em
`sopro/anchors` foram criadas por descrição textual.

## Dentro do grafo

Adaptamos o [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M).
A base acústica ficou congelada. Buscamos duas combinações de estilos e
treinamos um controlador residual de 3.682 parâmetros em pares de fala lida
do [FLEURS](https://huggingface.co/datasets/google/fleurs) e síntese da
mesma frase. Das 2.672 gravações, 2.155 ficaram no treino. A rede ajusta a
duração e a frequência fundamental antes da geração da onda.

O arquivo `contour.safetensors` contém o controlador isolado. A versão
incorporada ao grafo usa força 0,70 para as duas vozes. A calibração de
interpretação em `sopro/performance.json` é externa ao grafo. Inclui estatísticas
de altura do [emoUERJ](https://doi.org/10.5281/zenodo.5427549) para alegria
e tristeza. A procedência e as transformações estão no [NOTICE](./NOTICE).

O programa prepara os fonemas e os descritores de texto. Para consumir
o ONNX diretamente, consulte [engine.py](./sopro/engine.py).

| Entrada ONNX | Tipo e forma | Valor |
| --- | --- | --- |
| tokens | int64 [1,T] | IDs fonéticos com 0 nas duas extremidades |
| speaker | int64 [1] | 0 para Luma, 1 para Bento |
| features | float32 [8,15] | Janelas de texto da função windows |
| speed | float32 [1] | Velocidade de fala |
| performance | float32 [8,1] | Ajuste de altura em semitons |

## Medidas e limites

No Apple M4 Pro de 24 GB, a síntese compacta aquecida levou 0,175 segundo por
segundo de fala, com pico de 671 MiB no processo. Em 40 leituras naturais
de 20 textos, o Whisper Small mediu 1,69% de erro de palavras. A base teve
1,91%. A diferença se concentra em uma frase e o intervalo inclui zero.
Confira os [resultados por arquivo](./results/final.json) e o
[protocolo](https://github.com/davi-1337/sopro/blob/main/bench/README.md).

Em [174 pares de grupos de leitura](./results/paired.json), a versão compacta
reduziu em 6,7% o erro do contorno de altura e em 33,2% o erro do logaritmo
da duração em relação à base. As [faixas de incerteza](./results/paired-interval.json)
consideram os 130 textos distintos do teste interno do FLEURS.

Em seis frases reservadas, a nova calibração ampliou a diferença mediana
entre alegria e tristeza de 0,68 para 3,65 semitons no Bento. A taxa de erro
de palavras permaneceu em 2,50% nas 36 leituras de cada versão dessa comparação.

As vozes ainda podem errar uma palavra, acentuar a sílaba errada ou soar
como leitura. Num teste cego exploratório por IA, o avaliador do compacto
identificou as gravações humanas nos 12 pares. Não houve ouvintes humanos
nesta rodada. Identifique a fala sintética quando houver risco de confusão.
