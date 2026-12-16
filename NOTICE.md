# Rápido TTS (42 vozes pt-BR) em ONNX

Arquivos do modelo usados pelo aplicativo PDF Animado para "Baixar vozes". Somente o modelo; nenhum outro conteúdo.

- Modelo acústico: Rápido TTS v1, edwixx/rapido-tts (código: github.com/anurag12-webster/rapido-tts), licença Apache-2.0.
- Decodificador de áudio: AudioVAE v2 do VoxCPM2 (openbmb/VoxCPM2), licença Apache-2.0.
- Convertidos para ONNX sem alteração dos pesos. Texto integral da licença: LICENSE (Apache License 2.0).
- decodificador.onnx está dividido em duas partes: `cat decodificador.onnx.parte-* > decodificador.onnx`; confira com SHA256SUMS.
