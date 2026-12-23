import React, {useEffect, useRef, useState} from 'react';
import {Alert, Image, Modal, Pressable, ScrollView, Text, View, StyleSheet} from 'react-native';
import * as Crypto from 'expo-crypto';
import {activateKeepAwakeAsync, deactivateKeepAwake} from 'expo-keep-awake';
import {Directory, File, Paths} from 'expo-file-system';
import IlustrarLimpo, {ESTILOS, type Acao} from './IlustrarLimpo';
import IlustrarResultado, {type ImagemGerada} from './IlustrarResultado';
import IllustrationStudio from './IllustrationStudio';
import type {SpatialPair} from './SpatialStudio';
import {gerar, montarPedido, recortar, codificarImagem, PIXELS, ESTILOS_EXTRAS, type Etapa} from './zimagePipeline';
import {codificarPng, lerPng} from './zimageArquivos';
import {decodificarImagem} from './profundidadeImagem';
import {escolherImagem} from './galeria';
import {paraReferencia, rgbParaFloat, recortarBytes, infoResultados, FORCA} from './ilustrarReferencia';
import {ampliar} from './realce';
import {ampliadorDoAparelho, baixarAmpliador, ampliadorPronto, BYTES_AMPLIADOR, LICENCA_AMPLIADOR} from './realceNativo';
import {ESTILOS_EXTRAS_IMG} from './ilustrarEstilosExtras';
import {MANIFESTO_ZIMAGE, avisoDeMemoria, espacoNecessario, estadoDeFalhas, gb, totalBytes} from './zimageModelo';
import {arquivosProntos, textoLicencas, baixarModelo, cancelarBaixa, lerFalhas, lerTokenizador, memoriaDoAparelho, modeloPronto, motorDoAparelho, terminouGeracao, type Progresso} from './zimageNativo';
import {comecarDitado, type Ditado} from './dictationNative';
import {baixarTradutor, bytesTradutor, cancelarBaixaTradutor, pedidoParaOMotor, tradutorPronto} from './traducaoNativo';
import {LICENCA_TRADUTOR} from './traducaoModelo';
import {executarAcao} from './compartilhar';
import {avisar} from './studioNotifications';
import {entregarImagem} from './ilustrarEntrega';

// Ilustrar: página de trabalho aprovada (IlustrarLimpo) + motor Z-Image Turbo no próprio aparelho.
const ink = '#0b2233', teal = '#0f9ea6';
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
  const [baixa, setBaixa] = useState<Progresso | null>(null), [pedirBaixa, setPedirBaixa] = useState(false), [etapa, setEtapa] = useState<Etapa | null>(null);
  const [avancado, setAvancado] = useState(false);
  const [referencia, setReferencia] = useState<{uri: string; rgb: Float32Array} | null>(null), [verMais, setVerMais] = useState(false), [ouvindo, setOuvindo] = useState(false);
  const cancelado = useRef(false), ditado = useRef<Ditado | null>(null);

  useEffect(() => { if (p.initialPrompt) { setPrompt(p.initialPrompt); p.onConsumedPrompt(); } }, [p.initialPrompt]);
  useEffect(() => {
    setResultados(carregarResultados());
    const f = estadoDeFalhas(lerFalhas()), m = avisoDeMemoria(memoriaDoAparelho());
    if (f.aviso || m) setMensagem([f.aviso, m].filter(Boolean).join(' '));
    return () => ditado.current?.parar();
  }, []);

  async function baixar() {
    setPedirBaixa(false); setOcupado(true); setMensagem('');
    try {
      await baixarModelo(setBaixa);
      await baixarTradutor(setBaixa);
      setMensagem('Motor de imagens instalado e conferido. Agora a geração funciona sem internet.');
      avisar({titulo: 'Motor de imagens pronto', texto: 'O Ilustrar já desenha no próprio aparelho, sem internet.', tipo: 'sucesso'});
    } catch (e) { setMensagem(String(e instanceof Error ? e.message : e)); }
    finally { setBaixa(null); setOcupado(false); }
  }

  // partida: imagem 320x320 (RGB 0..1) de onde o motor parte (imagem de referência ou a imagem que está sendo editada).
  type Opcoes = {semente?: number; passos?: number; base?: ImagemGerada; partida?: Float32Array; forca?: number; rotulo?: string};
  async function criar(o: Opcoes = {}) {
    if (ocupado) return;
    const texto = (o.base && !prompt.trim() ? o.base.pedido : prompt).trim();
    if (!texto) { setMensagem('Escreva no campo o que a imagem deve mostrar.'); return; }
    if (!modeloPronto() || !tradutorPronto()) { setPedirBaixa(true); return; }
    if (estadoDeFalhas(lerFalhas()).bloqueado && !(await confirmar('Este aparelho já fechou o app durante a geração. Tentar mesmo assim?'))) return;
    setOcupado(true); setMensagem(''); cancelado.current = false; ditado.current?.parar();
    const est = o.base?.estilo ?? estilo, prop = o.base?.proporcao ?? proporcao, semente = o.semente ?? Math.floor(Math.random() * 1e9), passos = o.passos ?? 4;
    try { await activateKeepAwakeAsync('ilustrar'); } catch { /* segue sem manter a tela acesa */ }
    try {
      const motor = motorDoAparelho(), tok = lerTokenizador();
      // A pessoa escreve (ou dita) em português; o motor entende inglês. Traduz no próprio aparelho e libera o tradutor
      // antes de desenhar. Na tela continua só o texto dela.
      setEtapa({fase: 'texto', parte: 'tradutor', feito: 0, total: 1});
      const preparado = await pedidoParaOMotor(texto);
      if (cancelado.current) throw Error('Cancelado.');
      const pedido = montarPedido(preparado.pedidoIngles, est);
      // Imagem de partida (referência ou Editar): o codificador "enc" leva a imagem para o espaço do motor,
      // e o desenho começa no meio do caminho (img2img) em vez de começar do ruído puro.
      const partidaImg = o.partida ?? (o.base ? undefined : referencia?.rgb);
      let partida: Float32Array | undefined;
      if (partidaImg) { setEtapa({fase: 'texto', parte: 'enc', feito: 0, total: 1}); partida = await codificarImagem(motor, partidaImg); if (cancelado.current) throw Error('Cancelado.'); }
      const r = await gerar(motor, tok, {texto: pedido, passos, semente, partida, forca: partida ? (o.forca ?? FORCA.referencia) : undefined}, setEtapa, () => cancelado.current);
      terminouGeracao(true);
      const id = new Date().toISOString().replace(/[:.]/g, '-') + '-' + Crypto.randomUUID().slice(0, 8);
      const corte = recortar(r.rgb, PIXELS, prop), dir = pastaResultados();
      const fq = new File(dir, id + '-quadrado.png'), fi = new File(dir, id + '.png');
      fq.create(); fq.writeSync(codificarPng(PIXELS, PIXELS, recortar(r.rgb, PIXELS, '1:1').rgb));
      fi.create(); fi.writeSync(codificarPng(corte.largura, corte.altura, corte.rgb));
      const img: ImagemGerada = {id, uri: fi.uri, nome: 'ilustracao-' + id.slice(0, 10) + '.png', largura: corte.largura, altura: corte.altura, pedido: texto, estilo: est, proporcao: prop, semente, passos, segundos: r.segundos, quadrado: fq.uri};
      const meta = new File(dir, id + '.json'); meta.create(); meta.writeSync(JSON.stringify(img));
      setResultados(l => [img, ...l.filter(x => x.id !== img.id)].slice(0, 4)); setSel(0); setAberto(img);
      setMensagem(r.cortadas ? 'A descrição era longa: as últimas ' + r.cortadas + ' partes não couberam.' : '');
      avisar({titulo: o.rotulo ?? 'Ilustração pronta', texto: texto.slice(0, 80), tipo: 'sucesso'});
    } catch (e) {
      terminouGeracao(false);
      setMensagem(String(e instanceof Error ? e.message : e));
    } finally { setEtapa(null); setOcupado(false); try { deactivateKeepAwake('ilustrar'); } catch { /* nada */ } }
  }

  function confirmar(texto: string, sim = 'Tentar') { return new Promise<boolean>(r => Alert.alert('Ilustrar', texto, [{text: 'Cancelar', style: 'cancel', onPress: () => r(false)}, {text: sim, onPress: () => r(true)}])); }
  const escolhido = () => resultados[sel] ?? null;
  // Editar: parte dos pontos da PRÓPRIA imagem escolhida (codificador "enc", img2img) e redesenha com o texto novo do campo.
  async function editar(img: ImagemGerada | null) {
    if (!img) { setMensagem('Gere uma imagem primeiro.'); return; }
    if (!prompt.trim() || prompt.trim() === img.pedido) { setAberto(null); setPrompt(img.pedido); setMensagem('Mude a descrição no campo (o que deve mudar na imagem) e toque em Editar de novo.'); return; }
    let rgb: Float32Array;
    try { rgb = rgbParaFloat(lerPng(await new File(img.quadrado).bytes()).rgb); } catch { setMensagem('Não consegui ler esta imagem para editar. Gere de novo.'); return; }
    setAberto(null);
    await criar({base: {...img, pedido: prompt}, partida: rgb, forca: FORCA.editar, passos: img.passos, rotulo: 'Edição pronta'});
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
      const corte = recortarBytes(g.rgb, g.largura, img.proporcao);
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
      const rgb = paraReferencia(decodificarImagem(await new File(a.uri).bytes()));
      setReferencia({uri: a.uri, rgb});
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
    if (a === 'variar') return img ? void criar({base: {...img, pedido: prompt.trim() || img.pedido}}) : setMensagem('Gere uma imagem primeiro.');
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
      Alert.alert('Ilustrar', 'Descreva a imagem em português e toque em Gerar imagem. A imagem é desenhada no próprio aparelho (cerca de 2 a 4 minutos), sem internet, depois de baixar o motor uma vez (' + gb(totalBytes(MANIFESTO_ZIMAGE) + bytesTradutor()) + '). Você escreve em português: o próprio aparelho traduz por dentro para o motor, que entende melhor inglês. O motor desenha quadrado de 320 px (o modelo só aceita esse tamanho); outras proporções são um recorte do centro. Aprimorar amplia 4 vezes (até 1280 px) no próprio aparelho. Imagem de referência e Editar partem da própria imagem.\n\nMotor: ' + prontos + ' de ' + total + ' arquivos prontos. Tradutor: ' + (tradutorPronto() ? 'pronto' : 'falta baixar') + '.', [
        {text: 'Licenças', onPress: () => Alert.alert('Licenças do motor de imagens', LICENCA_TRADUTOR + '\n\n' + LICENCA_AMPLIADOR + '\n\n' + textoLicencas())}, {text: 'Importar arte pronta', onPress: () => setAvancado(true)}, {text: 'OK'}]);
    }
  }

  const fase = etapa?.parte === 'ampliar' ? 'Aprimorando a imagem — bloco ' + etapa.feito + ' de ' + etapa.total : etapa?.parte === 'enc' ? 'Lendo a imagem de partida' : etapa ? NOMES_FASE[etapa.fase] + (etapa.passo ? ' — passo ' + etapa.passo + ' de ' + etapa.passos : '') : '';
  const frac = baixa ? baixa.bytesFeitos / Math.max(1, baixa.bytesTotal) : etapa ? etapa.feito / Math.max(1, etapa.total) : 0;
  const precisa = espacoNecessario(MANIFESTO_ZIMAGE, pedirBaixa ? arquivosProntos() : new Set()) + (pedirBaixa && tradutorPronto() ? 0 : bytesTradutor());
  return <View style={{flex: 1}}>
    <IlustrarLimpo prompt={prompt} onPrompt={setPrompt} estilo={estilo} onEstilo={setEstilo} proporcao={proporcao} onProporcao={setProporcao}
      resultados={resultados.map(r => ({uri: r.uri}))} selecionado={sel} onSelecionar={i => { setSel(i); setAberto(resultados[i] ?? null); }}
      referencia={referencia?.uri ?? null} ocupado={ocupado} mensagem={mensagem} onAcao={acao} ouvindo={ouvindo}
      estiloExtra={ESTILOS_EXTRAS.includes(estilo) ? {nome: estilo, img: ESTILOS_EXTRAS_IMG[estilo]} : null}
      infoResultados={infoResultados(resultados.length, resultados[0]?.id ?? null)}/>
    <Modal visible={verMais} transparent animationType="fade" onRequestClose={() => setVerMais(false)}>
      <View style={s.fundo}><View style={[s.cartao, {maxHeight: '86%'}]}>
        <Text style={s.titulo}>Estilos</Text>
        <Text style={s.texto}>O estilo escolhido é somado à sua descrição. Cada miniatura foi desenhada pelo próprio motor com esse estilo.</Text>
        <ScrollView contentContainerStyle={{flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between'}}>
          {[...ESTILOS.map(e => ({nome: e.nome, img: e.img})), ...ESTILOS_EXTRAS.map(n => ({nome: n, img: ESTILOS_EXTRAS_IMG[n]}))].map(e => {
            const marcado = e.nome === estilo;
            return <Pressable key={e.nome} testID={'ilustrar-estilo-mais-' + e.nome} accessibilityRole="radio" accessibilityState={{checked: marcado}} accessibilityLabel={'Estilo ' + e.nome}
              onPress={() => { setEstilo(e.nome); setVerMais(false); }} style={[s.estilo, marcado && {borderColor: teal, backgroundColor: '#e3f7f8'}]}>
              <Image source={e.img} style={{width: '100%', aspectRatio: 1, borderRadius: 12}}/>
              <Text numberOfLines={1} style={[s.estiloTxt, marcado && {color: teal}]}>{e.nome}</Text></Pressable>;
          })}
        </ScrollView>
        <Botao t="Fechar" f={() => setVerMais(false)}/>
      </View></View>
    </Modal>
    {!!mensagem && !aberto && <View pointerEvents="none" style={s.faixa}><Text style={s.faixaTxt} accessibilityLiveRegion="polite">{mensagem}</Text></View>}
    <Modal transparent visible={pedirBaixa} animationType="fade" onRequestClose={() => setPedirBaixa(false)}>
      <View style={s.fundo}><View style={s.cartao}>
        <Text style={s.titulo}>Baixar o motor de imagens</Text>
        <Text style={s.texto}>Para desenhar no próprio aparelho, o Ilustrar precisa baixar o motor e o tradutor uma única vez ({gb(totalBytes(MANIFESTO_ZIMAGE) + bytesTradutor())}, licença Apache-2.0). Use Wi-Fi. Precisa de {gb(precisa)} livres. Depois, funciona sem internet.</Text>
        <View style={s.linha}><Botao t="Agora não" f={() => setPedirBaixa(false)}/><Botao t="Baixar" f={() => void baixar()} cheio/></View>
      </View></View>
    </Modal>
    <Modal transparent visible={!!baixa || !!etapa} animationType="fade" onRequestClose={() => {}}>
      <View style={s.fundo}><View style={s.cartao}>
        <Text style={s.titulo}>{baixa ? (baixa.fase === 'baixando' ? 'Baixando o motor' : 'Conferindo o motor') : fase || 'Preparando'}</Text>
        <View style={s.barra}><View style={[s.cheio, {width: Math.round(frac * 100) + '%'}]}/></View>
        <Text style={s.texto}>{baixa ? 'Arquivo ' + baixa.indice + ' de ' + baixa.total + ' · ' + gb(baixa.bytesFeitos) + ' de ' + gb(baixa.bytesTotal) : Math.round(frac * 100) + '% · deixe o app aberto; a tela fica acesa.'}</Text>
        <Botao t="Cancelar" f={() => { if (baixa) { cancelarBaixa(); cancelarBaixaTradutor(); } else cancelado.current = true; }}/>
      </View></View>
    </Modal>
    <Modal visible={!!aberto} animationType="slide" onRequestClose={() => setAberto(null)}>
      {aberto && <IlustrarResultado imagem={aberto} ocupado={ocupado} onFechar={() => setAberto(null)}
        onVariar={() => { const b = aberto; setAberto(null); void criar({base: b}); }}
        onEditar={() => void editar(aberto)}
        onAprimorar={() => void aprimorar(aberto)}
        onPdf={() => { const b = aberto; setAberto(null); p.onPdf(b); }}
        onAnimar={() => { const b = aberto; setAberto(null); entregarImagem(b.uri, b.nome); p.onAnimar(); }}/>}
    </Modal>
    <Modal visible={avancado} animationType="slide" onRequestClose={() => setAvancado(false)}>
      <IllustrationStudio initialPrompt="" onConsumedPrompt={() => {}} onBack={() => setAvancado(false)} onUse={pair => { setAvancado(false); p.onUse(pair); }}/>
    </Modal>
  </View>;
}
function Botao({t, f, cheio}: {t: string; f: () => void; cheio?: boolean}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={t} onPress={f} style={[s.botao, cheio && {backgroundColor: teal, borderColor: teal}]}><Text style={[s.botaoTxt, cheio && {color: '#fff'}]}>{t}</Text></Pressable>;
}
const s = StyleSheet.create({
  fundo: {flex: 1, backgroundColor: 'rgba(11,34,51,.45)', alignItems: 'center', justifyContent: 'center', padding: 24},
  cartao: {backgroundColor: '#fff', borderRadius: 24, padding: 22, gap: 14, width: '100%', maxWidth: 480},
  titulo: {fontSize: 20, fontWeight: '800', color: ink},
  texto: {fontSize: 15, color: ink, lineHeight: 21},
  linha: {flexDirection: 'row', gap: 10},
  barra: {height: 12, borderRadius: 6, backgroundColor: '#e3ebef', overflow: 'hidden'},
  cheio: {height: 12, backgroundColor: teal},
  botao: {flex: 1, minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: '#e3ebef', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14},
  botaoTxt: {fontSize: 16, fontWeight: '700', color: ink},
  estilo: {width: '31%', borderRadius: 16, borderWidth: 2, borderColor: '#e3ebef', padding: 4, alignItems: 'center'},
  estiloTxt: {fontSize: 14, fontWeight: '700', color: ink, marginTop: 4},
  faixa: {position: 'absolute', left: 12, right: 12, bottom: 12, backgroundColor: 'rgba(11,34,51,.9)', borderRadius: 14, padding: 12},
  faixaTxt: {color: '#fff', fontSize: 14},
});
