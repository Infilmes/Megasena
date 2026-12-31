// Arquivos do motor de imagem novo (stable-diffusion.cpp). Tamanhos e SHA-256 lidos do LFS do Hugging Face no
// GitHub Actions (Infilmes/Megasena, ramo ilustrar-sha, run 52113416876), em revisões fixas. Apache-2.0, menos o TAEF1 (MIT).
import type {Nivel} from './motorImagemNiveis.ts';

export type ArquivoMotor = {nome: string; url: string; bytes: number; sha256: string};
const hf = (repo: string, rev: string, caminho: string) => `https://huggingface.co/${repo}/resolve/${rev}/${caminho}`;
const ZI = 'c61c0e422dc8b541b7548cf33a4ef8302b0f8085', QW = 'a06e946bb6b655725eafa393f4a9745d460374c9', VAE = 'f332072aa78be7aecdf3ee76d5c247082da564a6';
export const ARQUIVOS_MOTOR: Record<string, ArquivoMotor> = {
  Q2_K: {nome: 'z_image_turbo-Q2_K.gguf', url: hf('leejet/Z-Image-Turbo-GGUF', ZI, 'z_image_turbo-Q2_K.gguf'), bytes: 2592442304, sha256: 'a9cf1b0368e24c2f9d542d2951c01f6f7fc85ed8c9ed39b5b37b15375508d58a'},
  Q3_K: {nome: 'z_image_turbo-Q3_K.gguf', url: hf('leejet/Z-Image-Turbo-GGUF', ZI, 'z_image_turbo-Q3_K.gguf'), bytes: 3143559104, sha256: '4b44bdaa7814f20d7cf144e3939bd93aa32f50660204dd0c2aea5c5376232980'},
  Q4_K: {nome: 'z_image_turbo-Q4_K.gguf', url: hf('leejet/Z-Image-Turbo-GGUF', ZI, 'z_image_turbo-Q4_K.gguf'), bytes: 3864250304, sha256: '14b375ab4f226bc5378f68f37e899ef3c2242b8541e61e2bc1aff40976086fbd'},
  // Q4_0: no processador ARM fica ~1,5x mais rápido que o Q3_K e saiu mais limpo (run 52919966222).
  Q4_0: {nome: 'z_image_turbo-Q4_0.gguf', url: hf('leejet/Z-Image-Turbo-GGUF', ZI, 'z_image_turbo-Q4_0.gguf'), bytes: 3683370944, sha256: '2bc57986874c84f7ec6d02d9d7070a53b0029954a0e38a6e1342eb91095572f5'},
  // Texto Q3_K_M (2,08 GB): mesma qualidade de rosto que o Q4_K_M no teste (run 52181080078) e 0,4 GB a menos.
  texto: {nome: 'Qwen3-4B-Instruct-2507-Q3_K_M.gguf', url: hf('unsloth/Qwen3-4B-Instruct-2507-GGUF', QW, 'Qwen3-4B-Instruct-2507-Q3_K_M.gguf'), bytes: 2075618400, sha256: '9c6e0763577125a994a9bea0bbd7a737ac4498b8a6a4e0f788727553af1806c9'},
  textoQ4: {nome: 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf', url: hf('unsloth/Qwen3-4B-Instruct-2507-GGUF', QW, 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf'), bytes: 2497281120, sha256: '3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597'},
  vae: {nome: 'z_image_vae.safetensors', url: hf('Tongyi-MAI/Z-Image-Turbo', VAE, 'vae/diffusion_pytorch_model.safetensors'), bytes: 167666902, sha256: 'f5b59a26851551b67ae1fe58d32e76486e1e812def4696a4bea97f16604d40a3'},
  // Decodificador leve TAEF1 (MIT): o fim da imagem cai de ~35-140 s para ~3 s, com o mesmo resultado à vista.
  vaeLeve: {nome: 'taef1.safetensors', url: hf('madebyollin/taef1', 'b1b2d00e9e440cfbf3dedb34266864da86016ceb', 'diffusion_pytorch_model.safetensors'), bytes: 9848636, sha256: '47a6c2bff850da04b267cab70fe3553fef57255eb9a8e76852baa0a87850e54d'},
};
export const LICENCA_MOTOR = 'Motor de imagem: stable-diffusion.cpp (MIT, leejet). Z-Image-Turbo (Alibaba Tongyi Lab) e Qwen3-4B-Instruct (Alibaba Cloud): Apache License 2.0; versões GGUF de leejet e unsloth. Decodificador leve TAEF1 (madebyollin): MIT.';
/** Arquivos que um nível precisa (imagem do nível + texto + VAE). */
export function arquivosDoNivel(n: Nivel) { return [ARQUIVOS_MOTOR[n.dit], ARQUIVOS_MOTOR.texto, ARQUIVOS_MOTOR.vae, ARQUIVOS_MOTOR.vaeLeve]; }
