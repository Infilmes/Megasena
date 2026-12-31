import React, {useEffect, useRef, useState} from 'react';
import {Alert, Image, Modal, Pressable} from 'react-native';
import * as Crypto from 'expo-crypto';
import {activateKeepAwakeAsync, deactivateKeepAwake} from 'expo-keep-awake';
import {Directory, File, Paths} from 'expo-file-system';
import IlustrarLimpo, {ESTILOS, type Acao} from './IlustrarLimpo';
import IlustrarResultado, {type ImagemGerada} from './IlustrarResultado';
import IllustrationStudio from './IllustrationStudio';
import type {SpatialPair} from './SpatialStudio';
import {gerar, montarPedido, forcaDosPoros, ajustar, codificarImagem, ESTILOS_EXTRAS, type Etapa} from './zimagePipeline';
import {gradePara, FICHAS, type Grade} from './zimageGrade';
import {resolverContradicoes} from './comandosCamera';
import {escolherFichas} from './zimageRemendo';
import {motorNovoDisponivel, nivelDoAparelho, prontosDoNivel, baixarNivel, baixaDoNivel, gerarNovo, cancelarMotor} from './motorImagemNativo';
import {etapasPara} from './motorImagemNiveis';
import type {Imagem} from './profundidadeImagem';
import {codificarPng, lerPng} from './zimageArquivos';
import {decodificarImagem} from './profundidadeImagem';
import {escolherImagem} from './galeria';
import {paraReferencia, suavizarReferencia, rgbParaFloat, rgbParaImagem, recortarBytes, recortarRegiao, infoResultados, FORCA} from './ilustrarReferencia';
import {ampliar} from './realce';
import {ampliadorDoAparelho, baixarAmpliador, ampliadorPronto, BYTES_AMPLIADOR, LICENCA_AMPLIADOR} from './realceNativo';
import {ESTILOS_EXTRAS_IMG} from './ilustrarEstilosExtras';
import {MANIFESTO_ZIMAGE, avisoDeMemoria, espacoNecessario, estadoDeFalhas, gb, totalBytes} from './zimageModelo';
import {arquivosProntos, textoLicencas, baixarModelo, cancelarBaixa, lerFalhas, lerTokenizador, memoriaDoAparelho, modeloPronto, motorDoAparelho, terminouGeracao, type Progresso} from './zimageNativo';
import {comecarDitado, type Ditado} from './dictationNative';
import {baixarTradutor, bytesTradutor, cancelarBaixaTradutor, pedidoParaOMotor, tradutorPronto} from './traducaoNativo';
import {LICENCA_TRADUTOR} from './traducaoModelo';
import {executarAcao} from './compartilhar';
import {AJUDA_ILUSTRAR, textoAjuda} from './ajudaTelas';
import {avisar} from './studioNotifications';
import {entregarImagem} from './ilustrarEntrega';
import {Botao, Grade as Colunas, T, cor} from './pmi/kit';
import {ArteEstilo, Folha, Progresso as BarraProgresso} from './pmi/ilustrar';

// Ilustrar: página de trabalho aprovada (IlustrarLimpo) + motor Z-Image Turbo no próprio aparelho.
const NOMES_FASE: Record<Etapa['fase'], string> = {texto: 'Lendo a descrição', passo: 'Desenhando', decodificar: 'Revelando a imagem', pronto: 'Pronto'};
const pastaResultados = () => { const d = new Directory(Paths.document, 'ilustrar-resultados'); d.create({idempotent: true, intermediates: true}); return d; };

function carregarResultados(): ImagemGerada[] {
  try {
    return pastaResultados().list().filter((f): f is File => f instanceof File && f.name.endsWith('.json'))
      .map(f => { try { return JSON.parse(f.textSync()) as ImagemGerada; } catch { return null; } })
      .filter((x): x is ImagemGerada => !!x && new File(x.uri).exists)
      .sort((a, b) => b.id.localeCompare(a.id)).slice(0, 4);
  } catch { return []; }
}

export default function IlustrarTela(p: {initialPrompt: string; onConsumedPrompt: () => void; onBack: () => void; onUse: (pair: SpatialPair) => void; onPdf: (imagem: ImagemGerada) => void; onAnimar: () => void}) {
  const [prompt, setPrompt] = useState(p.initialPrompt), [estilo, setEstilo] = useState('Realista'), [proporcao, setProporcao] = useState('9:16');
  const [resultados, setResultados] = useState<ImagemGerada[]>([]), [sel, setSel] = useState(0), [aberto, setAberto] = useState<ImagemGerada | null>(null);
  const [mensagem, setMensagem] = useState(''), [ocupado, setOcupado] = useState(false);
  const [baixa, setBaixa] = useState<Progresso | null>(null), [pedirBaixa, setPedirBaixa] = useState(false), [etapa, setEtapa] = useState<Etapa | null>(null), [previa, setPrevia] = useState('');
  const [avancado, setAvancado] = useState(false);
  const [referencia, setReferencia] = useState<{uri: string; img: Imagem} | null>(null), [verMais, setVerMais] = useState(false), [ouvindo, setOuvindo] = useState(false);
  const cancelado = useRef(false), ditado = useRef<Ditado | null>(null);

  useEffect(() => { if (p.initialPrompt) { setPrompt(p.initialPrompt); p.onConsumedPrompt(); } }, [p.initialPrompt]);
  useEffect(() => {
    setResultados(carregarResultados());
    const f = estadoDeFalhas(lerFalhas()), m = motorNovoDisponivel() && nivelDoAparelho() ? '' : avisoDeMemoria(memoriaDoAparelho());
    if (f.aviso || m) setMensagem([f.aviso, m].filter(Boolean).join(' '));
    return () => ditado.current?.parar();
  }, []);

  async function baixar() {
    setPedirBaixa(false); setOcupado(true); setMensagem('');
    try {
      // Motor novo (stable-diffusion.cpp) quando o app o tem e o aparelho aguenta; senão o LiteRT (reserva).
      const nivel = motorNovoDisponivel() ? nivelDoAparelho() : null;
      if (nivel) await baixarNivel(nivel, setBaixa); else await baixarModelo(setBaixa);
      await baixarTradutor(setBaixa);
      setMensagem('Motor de imagens instalado e conferido. Agora a geração funciona sem internet.');
      avisar({titulo: 'Motor de imagens pronto', texto: 'O Ilustrar já desenha no próprio aparelho, sem internet.', tipo: 'sucesso'});
    } catch (e) { setMensagem(String(e instanceof Error ? e.message : e)); }
    finally { setBaixa(null); setOcupado(false); }
  }

  // partida: imagem de onde o motor parte (imagem de referência, ou a imagem que está sendo editada/variada).
  type Opcoes = {semente?: number; passos?: number; base?: ImagemGerada; partida?: Imagem; forca?: number; rotulo?: string};
  async function criar(o: Opcoes = {}) {
    if (ocupado) return;
    const escrito = (o.base && !prompt.trim() ? o.base.pedido : prompt).trim();
    if (!escrito) { setMensagem('Escreva no campo o que a imagem deve mostrar.'); return; }
    // Dois comandos que não cabem na mesma foto ("plano aberto" e "close"): avisa e segue o primeiro.
    const {texto, pares} = resolverContradicoes(escrito);
    if (pares.length && !(await confirmar('Você pediu "' + pares[0].fica + '" e "' + pares[0].sai + '" na mesma imagem, e os dois não cabem juntos. Vou seguir "' + pares[0].fica + '". Continuar?'))) return;
    const nivel = motorNovoDisponivel() ? nivelDoAparelho() : null;
    if (!(nivel ? prontosDoNivel(nivel) : modeloPronto()) || !tradutorPronto()) { setPedirBaixa(true); return; }
    if (estadoDeFalhas(lerFalhas()).bloqueado && !(await confirmar('Este aparelho já fechou o app durante a geração. Tentar mesmo assim?'))) return;
    setOcupado(true); setMensagem(''); cancelado.current = false; ditado.current?.parar();
    const est = o.base?.estilo ?? estilo, prop = o.base?.proporcao ?? proporcao, semente = o.semente ?? Math.floor(Math.random() * 1e9), passos = o.passos ?? 4;
    try { await activateKeepAwakeAsync('ilustrar'); } catch { /* segue sem manter a tela acesa */ }
    try {
      // A pessoa escreve (ou dita) em português; o motor entende inglês. Traduz no próprio aparelho e libera o tradutor
      // antes de desenhar. Na tela continua só o texto dela.
      setEtapa({fase: 'texto', parte: 'tradutor', feito: 0, total: 1});
      const preparado = await pedidoParaOMotor(texto);
      if (cancelado.current) throw Error('Cancelado.');
      const pedido = montarPedido(preparado.pedidoIngles, est, o.base || o.partida || referencia ? undefined : semente);
      if (nivel) {
        // Motor novo: stable-diffusion.cpp + Z-Image-Turbo GGUF, no tamanho do nível do aparelho (motorImagemNiveis).
        const {final: t, rascunho} = etapasPara(nivel, prop), id = new Date().toISOString().replace(/[:.]/g, '-') + '-' + Crypto.randomUUID().slice(0, 8), dir = pastaResultados();
        const fi = new File(dir, id + '.png');
        let partidaUri: string | undefined;
        const partidaImg = o.partida ?? (o.base ? undefined : referencia?.img);
        if (partidaImg) {
          let rgb = paraReferencia(partidaImg, t.largura, t.altura);
          if (!o.partida && est !== 'Realista') rgb = suavizarReferencia(rgb, t.largura, t.altura);
          const b = new Uint8Array(rgb.length); for (let i = 0; i < rgb.length; i++) b[i] = Math.round(Math.max(0, Math.min(1, rgb[i])) * 255);
          const fp = new File(dir, id + '-partida.png'); fp.create(); fp.writeSync(codificarPng(t.largura, t.altura, b)); partidaUri = fp.uri;
        }
        const andar = (parte: string, total: number) => (etapa: string, feito: number, tot: number) => setEtapa(etapa === 'sampling' ? {fase: 'passo', parte, feito, total: tot || total, passo: feito, passos: tot || total} : etapa === 'vae' || /decode/i.test(etapa) ? {fase: 'decodificar', parte: 'vae', feito, total: tot || 1} : {fase: 'texto', parte: etapa, feito, total: tot || 1});
        const comum = {prompt: pedido, semente, partida: partidaUri, forca: partidaUri ? (o.forca ?? FORCA.referencia) : undefined};
        let segundos = 0, saiu = t, sobrou = '';
        if (nivel.rascunho && rascunho) {
          // Duas etapas: a prévia aparece logo; depois a mesma foto é refeita no dobro do tamanho, com dentes, olhos e fios definidos.
          const fr = new File(dir, id + '-previa.png');
          segundos += (await gerarNovo(nivel, {...comum, ...rascunho, saida: fr.uri}, andar('motor', nivel.passos))).segundos;
          if (cancelado.current) { fr.delete(); throw Error('Cancelado.'); }
          setPrevia(fr.uri);
          try {
            segundos += (await gerarNovo(nivel, {prompt: pedido, semente, ...t, saida: fi.uri, partida: fr.uri, forca: 0.99, ruido: nivel.rascunho.ruido, poros: est === 'Realista' ? forcaDosPoros(pedido) : 0}, andar('nitidez', 1))).segundos;
            setPrevia(''); fr.delete();
          } catch (e) {
            // Cancelou ou falhou na segunda etapa: a pessoa não perde o que já esperou.
            setPrevia(''); if (fi.exists) fi.delete(); fr.moveSync(fi); saiu = rascunho;
            sobrou = cancelado.current ? 'Você parou antes do acabamento: a prévia ficou guardada, com menos nitidez.' : 'O acabamento não terminou; a prévia ficou guardada, com menos nitidez. ' + String(e instanceof Error ? e.message : e);
          }
        } else segundos = (await gerarNovo(nivel, {...comum, ...t, saida: fi.uri}, andar('motor', nivel.passos))).segundos;
        terminouGeracao(true);
        const img: ImagemGerada = {id, uri: fi.uri, nome: 'ilustracao-' + id.slice(0, 10) + '.png', largura: saiu.largura, altura: saiu.altura, pedido: texto, estilo: est, proporcao: prop, semente, passos: nivel.passos, segundos, quadrado: fi.uri, motor: 'sdcpp-' + nivel.dit};
        const meta = new File(dir, id + '.json'); meta.create(); meta.writeSync(JSON.stringify(img));
        setResultados(l => [img, ...l.filter(x => x.id !== img.id)].slice(0, 4)); setSel(0); setAberto(img); if (sobrou) setMensagem(sobrou);
        avisar({titulo: o.rotulo ?? 'Ilustração pronta', texto: texto.slice(0, 80), tipo: 'sucesso'});
        return;
      }
      // Motor LiteRT (reserva): só abre os arquivos dele aqui, depois de saber que o motor novo não vai ser usado.
      const motor = motorDoAparelho(), tok = lerTokenizador();
      // Imagem de partida (referência ou Editar): o codificador "enc" leva a imagem para o espaço do motor,
      // e o desenho começa no meio do caminho (img2img) em vez de começar do ruído puro.
      // A proporção é desenhada de verdade: as 400 fichas do motor ficam numa grade com a forma pedida (zimageGrade).
      // Nítido (2304 fichas, 9:16 = 576 x 1024) por padrão; rápido (400 fichas) se o aparelho já fechou o app gerando.
      const fichas = o.base?.fichas ?? escolherFichas(lerFalhas()?.falhas ?? 0, memoriaDoAparelho());
      const g: Grade = gradePara(prop, fichas);
      const partidaImg = o.partida ?? (o.base ? undefined : referencia?.img);
      let partida: Float32Array | undefined;
      if (partidaImg) { setEtapa({fase: 'texto', parte: 'enc', feito: 0, total: 1}); let rgbPartida = paraReferencia(partidaImg, g.largura, g.altura);
        // Referência de estilo (outro estilo que não Realista): só formas e cores da referência, e força maior.
        if (!o.partida && est !== 'Realista') rgbPartida = suavizarReferencia(rgbPartida, g.largura, g.altura);
        partida = await codificarImagem(motor, rgbPartida, g); if (cancelado.current) throw Error('Cancelado.'); }
      const r = await gerar(motor, tok, {texto: pedido, passos, semente, partida, forca: partida ? (o.forca ?? FORCA.referencia) : undefined, grade: g}, setEtapa, () => cancelado.current);
      terminouGeracao(true);
      const id = new Date().toISOString().replace(/[:.]/g, '-') + '-' + Crypto.randomUUID().slice(0, 8);
      const corte = ajustar(r.rgb, g), dir = pastaResultados();
      // "-quadrado.png" guarda a imagem inteira da grade (fonte de Editar, Variar e Aprimorar); o nome ficou pelo histórico.
      const inteira = ajustar(r.rgb, {...g, final: {largura: g.largura, altura: g.altura, x: 0, y: 0}});
      const fq = new File(dir, id + '-quadrado.png'), fi = new File(dir, id + '.png');
      fq.create(); fq.writeSync(codificarPng(inteira.largura, inteira.altura, inteira.rgb));
      fi.create(); fi.writeSync(codificarPng(corte.largura, corte.altura, corte.rgb));
      const img: ImagemGerada = {id, uri: fi.uri, nome: 'ilustracao-' + id.slice(0, 10) + '.png', largura: corte.largura, altura: corte.altura, pedido: texto, estilo: est, proporcao: prop, semente, passos, segundos: r.segundos, quadrado: fq.uri, colunas: g.colunas, fichas: g.fichas};
      const meta = new File(dir, id + '.json'); meta.create(); meta.writeSync(JSON.stringify(img));
      setResultados(l => [img, ...l.filter(x => x.id !== img.id)].slice(0, 4)); setSel(0); setAberto(img);
      setMensagem(r.cortadas ? 'A descrição era longa: as últimas ' + r.cortadas + ' partes não couberam.' : '');
      avisar({titulo: o.rotulo ?? 'Ilustração pronta', texto: texto.slice(0, 80), tipo: 'sucesso'});
    } catch (e) {
      terminouGeracao(false);
      setMensagem(String(e instanceof Error ? e.message : e));
    } finally { setEtapa(null); setPrevia(''); setOcupado(false); try { deactivateKeepAwake('ilustrar'); } catch { /* nada */ } }
  }

  function confirmar(texto: string, sim = 'Tentar') { return new Promise<boolean>(r => Alert.alert('Ilustrar', texto, [{text: 'Cancelar', style: 'cancel', onPress: () => r(false)}, {text: sim, onPress: () => r(true)}])); }
  const escolhido = () => resultados[sel] ?? null;
  async function fonte(img: ImagemGerada): Promise<Imagem | null> {
    try { const q = lerPng(await new File(img.quadrado).bytes()); return rgbParaImagem(q.rgb, q.largura, q.altura); } catch { return null; }
  }
  // Editar: parte dos pontos da PRÓPRIA imagem escolhida (codificador "enc", img2img) e redesenha com o texto novo do campo.
  async function editar(img: ImagemGerada | null) {
    if (!img) { setMensagem('Gere uma imagem primeiro.'); return; }
    if (!prompt.trim() || prompt.trim() === img.pedido) { setAberto(null); setPrompt(img.pedido); setMensagem('Mude a descrição no campo (o que deve mudar na imagem) e toque em Editar de novo.'); return; }
    const partida = await fonte(img);
    if (!partida) { setMensagem('Não consegui ler esta imagem para editar. Gere de novo.'); return; }
    setAberto(null);
    await criar({base: {...img, pedido: prompt}, partida, forca: FORCA.editar, passos: img.passos, rotulo: 'Edição pronta'});
  }
  // Variar: mesma descrição e proporção, outra semente, partindo da própria imagem (mantém o clima, muda os detalhes).
  async function variar(img: ImagemGerada | null) {
    if (!img) { setMensagem('Gere uma imagem primeiro.'); return; }
    const partida = await fonte(img);
    setAberto(null);
    await criar({base: {...img, pedido: prompt.trim() || img.pedido}, partida: partida ?? undefined, forca: FORCA.variar, passos: img.passos, rotulo: 'Variação pronta'});
  }
  // Aprimorar: amplia 4 vezes (320 -> 1280 px no quadrado) com o Real-ESRGAN no próprio aparelho, e recorta na proporção.
  async function aprimorar(img: ImagemGerada | null) {
    if (!img) { setMensagem('Gere uma imagem primeiro.'); return; }
    if (ocupado) return;
    if (img.ampliada) { setMensagem('Esta imagem já foi aprimorada (' + img.largura + ' x ' + img.altura + ' px).'); return; }
    if (!ampliadorPronto()) {
      if (!(await confirmar('Aprimorar baixa uma vez o ampliador de imagens (' + (BYTES_AMPLIADOR / 1e6).toFixed(1).replace('.', ',') + ' MB, licença BSD). Depois funciona sem internet.', 'Baixar'))) return;
      setOcupado(true);
      try { await baixarAmpliador(setBaixa); } catch (e) { setMensagem(String(e instanceof Error ? e.message : e)); setBaixa(null); setOcupado(false); return; }
      setBaixa(null); setOcupado(false);
    }
    setAberto(null); setOcupado(true); setMensagem(''); cancelado.current = false;
    try { await activateKeepAwakeAsync('ilustrar'); } catch { /* segue */ }
    let ampl: Awaited<ReturnType<typeof ampliadorDoAparelho>> | null = null;
    try {
      const q = lerPng(await new File(img.quadrado).bytes());
      ampl = await ampliadorDoAparelho();
      const t0 = Date.now();
      const g = await ampliar(rgbParaFloat(q.rgb), q.largura, q.altura, ampl, (feito, total) => setEtapa({fase: 'decodificar', parte: 'ampliar', feito, total}), () => cancelado.current);
      // Imagem da grade: amplia a imagem inteira e aplica o mesmo ajuste final x4. Imagens antigas (quadrado): recorte.
      const gi = gradePara(img.proporcao, img.fichas ?? FICHAS), f = img.colunas ? gi.final : null;
      const corte = img.motor ? {largura: g.largura, altura: g.altura, rgb: g.rgb} : f && img.colunas === gi.colunas
        ? recortarRegiao(g.rgb, g.largura, {x: f.x * 4, y: f.y * 4, largura: f.largura * 4, altura: f.altura * 4})
        : recortarBytes(g.rgb, g.largura, img.proporcao);
      const id = new Date().toISOString().replace(/[:.]/g, '-') + '-' + Crypto.randomUUID().slice(0, 8), dir = pastaResultados();
      const fq = new File(dir, id + '-quadrado.png'), fi = new File(dir, id + '.png');
      fq.create(); fq.writeSync(new File(img.quadrado).bytesSync());
      fi.create(); fi.writeSync(codificarPng(corte.largura, corte.altura, corte.rgb));
      const nova: ImagemGerada = {...img, id, uri: fi.uri, nome: 'ilustracao-' + id.slice(0, 10) + '-hd.png', largura: corte.largura, altura: corte.altura, quadrado: fq.uri, segundos: (Date.now() - t0) / 1000, ampliada: true};
      const meta = new File(dir, id + '.json'); meta.create(); meta.writeSync(JSON.stringify(nova));
      setResultados(l => [nova, ...l.filter(x => x.id !== nova.id)].slice(0, 4)); setSel(0); setAberto(nova);
      avisar({titulo: 'Imagem aprimorada', texto: corte.largura + ' x ' + corte.altura + ' px', tipo: 'sucesso'});
    } catch (e) { setMensagem(String(e instanceof Error ? e.message : e)); }
    finally { ampl?.liberar(); setEtapa(null); setOcupado(false); try { deactivateKeepAwake('ilustrar'); } catch { /* nada */ } }
  }
  // Imagem de referência: foto da galeria ou de Arquivos (JPEG/PNG; no iPhone o sistema converte HEIC/WEBP para JPEG).
  async function escolherReferencia() {
    try {
      const r = await escolherImagem({type: ['image/png', 'image/jpeg', 'image/webp']});
      if (r.canceled || !r.assets?.[0]) return;
      const a = r.assets[0];
      const foto = decodificarImagem(await new File(a.uri).bytes());
      paraReferencia(foto, 16, 16); // confere já que a imagem abre; o tamanho certo é feito na hora de gerar
      setReferencia({uri: a.uri, img: foto});
      setMensagem('Imagem de referência escolhida: a próxima imagem parte dela e segue a sua descrição.');
    } catch (e) { setMensagem(String(e instanceof Error ? e.message : e).replace('Use uma foto JPEG ou PNG', 'Use uma imagem JPEG ou PNG (WEBP: abra pela Galeria/Fotos, que converte)')); }
  }
  async function microfone() {
    if (ditado.current) { ditado.current.parar(); ditado.current = null; setOuvindo(false); return; }
    setOuvindo(true);
    ditado.current = await comecarDitado(prompt, setPrompt, (msg, fim) => { if (fim) { ditado.current = null; setOuvindo(false); } setMensagem(msg); });
    if (!ditado.current) setOuvindo(false);
  }
  async function sair(acao: 'fotos' | 'arquivos' | 'compartilhar') {
    const img = escolhido(); if (!img) { setMensagem('Gere uma imagem primeiro.'); return; }
    try { setMensagem(await executarAcao(acao, {uri: img.uri, nome: img.nome})); } catch (e) { setMensagem(String(e instanceof Error ? e.message : e)); }
  }
  function acao(a: Acao) {
    const img = escolhido();
    if (a === 'voltar') { if (!ocupado) p.onBack(); return; }
    if (a === 'gerar' || a === 'enviar') return void criar();
    if (a === 'variar') return void variar(img);
    if (a === 'aprimorar') return void aprimorar(img);
    if (a === 'editar') return void editar(img);
    if (a === 'microfone') return void microfone();
    if (a === 'referencia') return void escolherReferencia();
    if (a === 'removerReferencia') { setReferencia(null); setMensagem('Imagem de referência removida.'); return; }
    if (a === 'salvar') return void sair('fotos');
    if (a === 'exportar') { Alert.alert('Exportar', undefined, [{text: 'Salvar em Arquivos', onPress: () => void sair('arquivos')}, {text: 'Compartilhar', onPress: () => void sair('compartilhar')}, {text: 'Cancelar', style: 'cancel'}]); return; }
    if (a === 'verMais') { setVerMais(true); return; }
    if (a === 'ajuda') {
      const prontos = arquivosProntos().size, total = MANIFESTO_ZIMAGE.arquivos.length;
      Alert.alert('Ajuda: Ilustrar', textoAjuda(AJUDA_ILUSTRAR) + '\n\nComo funciona: a imagem é desenhada no próprio aparelho (cerca de 2 a 4 minutos), sem internet, depois de baixar o motor uma vez (' + gb(totalBytes(MANIFESTO_ZIMAGE) + bytesTradutor()) + '). Você escreve em português: o próprio aparelho traduz por dentro para o motor, que entende melhor inglês. A proporção escolhida é desenhada de verdade (9:16 sai com 576 x 1024 px direto do motor no modo nítido; se o aparelho fechar o app por falta de memória, o Ilustrar passa ao modo rápido, 234 x 416). Aprimorar amplia 4 vezes no próprio aparelho. Imagem de referência, Editar e Variar partem da própria imagem.\n\nMotor: ' + prontos + ' de ' + total + ' arquivos prontos. Tradutor: ' + (tradutorPronto() ? 'pronto' : 'falta baixar') + '.', [
        {text: 'Licenças', onPress: () => Alert.alert('Licenças do motor de imagens', LICENCA_TRADUTOR + '\n\n' + LICENCA_AMPLIADOR + '\n\n' + textoLicencas())}, {text: 'Importar arte pronta', onPress: () => setAvancado(true)}, {text: 'OK'}]);
    }
  }

  const fase = etapa?.parte === 'nitidez' ? 'Dando nitidez à imagem — última etapa' : etapa?.parte === 'ampliar' ? 'Aprimorando a imagem — bloco ' + etapa.feito + ' de ' + etapa.total : etapa?.parte === 'enc' ? 'Lendo a imagem de partida' : etapa ? NOMES_FASE[etapa.fase] + (etapa.passo ? ' — passo ' + etapa.passo + ' de ' + etapa.passos : '') : '';
  const frac = baixa ? baixa.bytesFeitos / Math.max(1, baixa.bytesTotal) : etapa ? etapa.feito / Math.max(1, etapa.total) : 0;
  const nivelBaixa = pedirBaixa && motorNovoDisponivel() ? nivelDoAparelho() : null, novo = nivelBaixa ? baixaDoNivel(nivelBaixa) : null;
  const precisa = (novo ? novo.livres : espacoNecessario(MANIFESTO_ZIMAGE, pedirBaixa ? arquivosProntos() : new Set())) + (pedirBaixa && tradutorPronto() ? 0 : bytesTradutor());
  const todosEstilos = [...ESTILOS.map(e => ({nome: e.nome, img: null})), ...ESTILOS_EXTRAS.map(n => ({nome: n, img: ESTILOS_EXTRAS_IMG[n]}))];
  // Folhas da tela: ficam por cima da página e usam as mesmas medidas (kit PMI).
  const folhas = <>
    <Folha visivel={verMais} titulo="Estilos" onFechar={() => setVerMais(false)} largura={640}>
      <T c={cor.apoio}>O estilo escolhido é somado à sua descrição.</T>
      <Colunas cols={3} esticar={false}>{todosEstilos.map(e => {
        const marcado = e.nome === estilo;
        return <Pressable key={e.nome} testID={'ilustrar-estilo-mais-' + e.nome} accessibilityRole="radio" accessibilityState={{checked: marcado}} accessibilityLabel={'Estilo ' + e.nome}
          onPress={() => { setEstilo(e.nome); setVerMais(false); }} style={{borderRadius: 14, borderWidth: 1.6, padding: 4, gap: 4, borderColor: marcado ? '#5fe6e4' : '#fff', backgroundColor: marcado ? '#bdf6f3' : 'rgba(255,255,255,0.55)'}}>
          {e.img ? <Image source={e.img} resizeMode="cover" style={{width: '100%', aspectRatio: 1.3, borderRadius: 10}}/> : <ArteEstilo nome={e.nome}/>}
          <T tam={12} peso="700" numberOfLines={2} style={{textAlign: 'center'}}>{e.nome}</T></Pressable>;
      })}</Colunas>
      <Botao rotulo="Fechar" onPress={() => setVerMais(false)}/>
    </Folha>
    <Folha visivel={pedirBaixa} titulo="Baixar o motor de imagens" onFechar={() => setPedirBaixa(false)}>
      <T tam={14}>Para desenhar no próprio aparelho, o Ilustrar precisa baixar o motor e o tradutor uma única vez ({gb((novo ? novo.total : totalBytes(MANIFESTO_ZIMAGE)) + bytesTradutor())}, licenças Apache-2.0 e MIT). Use Wi-Fi: se a internet cair, continua de onde parou. Precisa de {gb(precisa)} livres. Depois, funciona sem internet.</T>
      <Colunas cols={2}>{[<Botao key="n" rotulo="Agora não" onPress={() => setPedirBaixa(false)}/>, <Botao key="b" rotulo="Baixar" teal onPress={() => void baixar()}/>]}</Colunas>
    </Folha>
    <Folha visivel={!!baixa || !!etapa} titulo={baixa ? (baixa.fase === 'baixando' ? 'Baixando o motor' : 'Conferindo o motor') : fase || 'Preparando'} onFechar={() => {}}>
      <BarraProgresso fracao={frac}/>
      {previa && !baixa ? <><Image testID="ilustrar-previa" accessibilityLabel="Prévia da imagem" source={{uri: previa}} resizeMode="contain" style={{width: '100%', height: 260, borderRadius: 14}}/><T tam={13} c={cor.apoio}>Esta é a prévia. O acabamento deixa rosto, olhos e detalhes nítidos.</T></> : null}
      <T tam={14}>{baixa ? 'Arquivo ' + baixa.indice + ' de ' + baixa.total + ' · ' + gb(baixa.bytesFeitos) + ' de ' + gb(baixa.bytesTotal) : Math.round(frac * 100) + '% · deixe o app aberto; a tela fica acesa.'}</T>
      <Botao rotulo="Cancelar" onPress={() => { if (baixa) { cancelarBaixa(); cancelarMotor(); cancelarBaixaTradutor(); } else { cancelado.current = true; cancelarMotor(); } }}/>
    </Folha>
    <Modal visible={!!aberto} animationType="slide" onRequestClose={() => setAberto(null)}>
      {aberto && <IlustrarResultado imagem={aberto} ocupado={ocupado} onFechar={() => setAberto(null)}
        onVariar={() => void variar(aberto)}
        onEditar={() => void editar(aberto)}
        onAprimorar={() => void aprimorar(aberto)}
        onPdf={() => { const b = aberto; setAberto(null); p.onPdf(b); }}
        onAnimar={() => { const b = aberto; setAberto(null); entregarImagem(b.uri, b.nome); p.onAnimar(); }}/>}
    </Modal>
    <Modal visible={avancado} animationType="slide" onRequestClose={() => setAvancado(false)}>
      <IllustrationStudio initialPrompt="" onConsumedPrompt={() => {}} onBack={() => setAvancado(false)} onUse={pair => { setAvancado(false); p.onUse(pair); }}/>
    </Modal></>;
  return <IlustrarLimpo prompt={prompt} onPrompt={setPrompt} estilo={estilo} onEstilo={setEstilo} proporcao={proporcao} onProporcao={setProporcao}
    resultados={resultados.map(r => ({uri: r.uri}))} selecionado={sel} onSelecionar={i => { setSel(i); setAberto(resultados[i] ?? null); }}
    referencia={referencia?.uri ?? null} ocupado={ocupado} mensagem={mensagem} onFecharMensagem={() => setMensagem('')} onAcao={acao} ouvindo={ouvindo}
    estiloExtra={ESTILOS_EXTRAS.includes(estilo) ? {nome: estilo, img: ESTILOS_EXTRAS_IMG[estilo]} : null}
    infoResultados={infoResultados(resultados.length, resultados[0]?.id ?? null)} sobre={folhas}/>;
}
