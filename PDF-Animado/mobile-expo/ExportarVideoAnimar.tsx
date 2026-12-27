// Exportar do Animar: vídeo MP4 (H.264 + AAC) feito no aparelho, ou enviar ao Criar meu PDF Animado.
// Os quadros são fotografados da própria prévia (AnimationStage) em cada instante e o módulo
// nativo junta quadros + faixas de áudio da linha do tempo.
import React, {useRef, useState} from 'react';
import {Modal, SafeAreaView, ScrollView, View, Text, Pressable, StyleSheet, useWindowDimensions, findNodeHandle} from 'react-native';
import {File} from 'expo-file-system';
import AnimationStage from './AnimationStage';
import {palette} from './ApprovedGlass';
import {fitAspect} from './animarEfeitos';
import {settingsOf, type Timeline} from './timelineModel';
import {fotografarView, montarMP4, cancelarMP4, videoNativoDisponivel} from './videoNativo';
import {nomeDoVideo, tamanhoSaida, temposDosQuadros, textoProgresso, trabalhoVideo, VIDEO_MAX_MS} from './videoExportPlano';
import {apagarPasta, pastaQuadros, pastaVideos, type VideoPronto} from './exportarVideo';
import {executarAcao, acoesPara, rotuloDaAcao, type AcaoArquivo} from './compartilhar';
import {avisar} from './studioNotifications';
import {aguardarTelao} from './AnimarTelao';
import {partesSoNoAparelho} from './quadroAnimar';
import {gerarQuadros} from './exportarAnimarQuadros';
import {conferirMP4, exigirVideo} from './mp4Conferir';

const doisQuadros = () => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
const esperar = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

export default function ExportarVideoAnimar({timeline, visible, onClose, onEnviarPDF}: {timeline: Timeline; visible: boolean; onClose: () => void; onEnviarPDF: () => void}) {
  const {width, height} = useWindowDimensions();
  const [tempo, setTempo] = useState(0), [trabalhando, setTrabalhando] = useState(false), [status, setStatus] = useState(''), [pronto, setPronto] = useState<VideoPronto | null>(null), [ladoCurto, setLadoCurto] = useState(720);
  const area = useRef<React.ComponentRef<typeof View>>(null), cancelar = useRef(false);
  const ajustes = settingsOf(timeline), caixa = fitAspect(ajustes.aspect, width - 24, height * 0.55);
  const fps = ajustes.fps;

  async function exportarMP4() {
    if (trabalhando) return;
    cancelar.current = false; setPronto(null); setTrabalhando(true);
    const pasta = pastaQuadros();
    try {
      if (!videoNativoDisponivel()) throw Error('Exportar vídeo precisa do app instalado (montagem iOS/Android).');
      if (timeline.duration > VIDEO_MAX_MS) throw Error('O vídeo pode ter até 10 minutos. Encurte a animação em Ajustes.');
      const {largura, altura} = tamanhoSaida(ajustes.aspect, ladoCurto), nome = nomeDoVideo('animacao'), saida = new File(pastaVideos(), nome);
      const tempos = temposDosQuadros(timeline.duration, fps), soAparelho = partesSoNoAparelho(timeline);
      let quadros: string[] = [];
      if (!soAparelho.length) {
        // Camadas de texto, imagem e efeitos: desenhadas em código (quadroAnimar.ts), o mesmo desenho conferido no teste com FFmpeg.
        quadros = await gerarQuadros(timeline, {largura, altura, fps,
          arquivos: {ler: uri => new File(uri).bytes(), gravar: async (i, png) => { const f = new File(pasta, 'q-' + String(i + 1).padStart(5, '0') + '.png'); f.write(png); return f.uri; }},
          aoProgredir: (feito, total) => { setTempo(tempos[Math.min(feito, total) - 1] ?? 0); setStatus(textoProgresso('quadros', feito, total)); },
          cancelado: () => cancelar.current, ceder: () => esperar(0)});
      } else for (let i = 0; i < tempos.length; i++) {
        if (cancelar.current) throw Error('Exportação cancelada.');
        setTempo(tempos[i]);
        await doisQuadros();
        if (i === 0) await esperar(400); // imagens e capa do Livro 3D terminam de carregar
        await aguardarTelao(); // quadros do Telão 3D viram imagem antes da foto
        await doisQuadros();
        const tag = findNodeHandle(area.current);
        if (!tag) throw Error('Área da animação não encontrada.');
        const f = new File(pasta, 'q-' + String(i + 1).padStart(5, '0') + '.jpg');
        await fotografarView(tag, f.uri);
        quadros.push(f.uri);
        if (i % 5 === 0 || i === tempos.length - 1) setStatus(textoProgresso('quadros', i + 1, tempos.length));
      }
      const job = trabalhoVideo({quadros, fps, largura, altura, duracaoMs: timeline.duration, saida: saida.uri, media: timeline.media});
      const r = await montarMP4(job, p => setStatus(textoProgresso(p.etapa, p.feito, p.total)));
      // Lê o arquivo de volta e confere imagem, tamanho, quadros, duração e som antes de dizer que está pronto.
      setStatus('Conferindo o vídeo…');
      const conferido = r.bytes <= 512 * 1048576 ? exigirVideo(conferirMP4(await new File(r.uri).bytes()), {largura, altura, duracaoMs: timeline.duration, fps, comAudio: job.audio.length > 0}) : 'Vídeo grande demais para conferir no aparelho.';
      setPronto({uri: r.uri, nome, bytes: r.bytes});
      setStatus('Vídeo MP4 pronto: ' + nome + ' (' + (r.bytes / 1048576).toFixed(1) + ' MB), salvo em Documentos/videos. ' + conferido + '.' + (soAparelho.length ? ' (' + soAparelho.join(', ') + ' fotografados da prévia.)' : ''));
      avisar({titulo: 'Vídeo exportado', texto: nome + ' está pronto para compartilhar.', tipo: 'sucesso'});
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e));
    } finally {
      apagarPasta(pasta);
      setTempo(0);
      setTrabalhando(false);
    }
  }

  async function sair(acao: AcaoArquivo) {
    if (!pronto) return;
    try { setStatus(await executarAcao(acao, {uri: pronto.uri, nome: pronto.nome})); } catch (e) { setStatus(e instanceof Error ? e.message : String(e)); }
  }

  const botao = (rotulo: string, fn: () => void, desligado = false, destaque = false) => <Pressable accessibilityRole="button" disabled={desligado} onPress={fn} style={[s.botao, destaque && s.destaque, desligado && {opacity: .4}]}><Text style={[s.texto, destaque && {color: '#fff'}]}>{rotulo}</Text></Pressable>;

  return <Modal visible={visible} animationType="slide" onRequestClose={() => { if (!trabalhando) onClose(); }}>
    <SafeAreaView style={s.raiz}><ScrollView contentContainerStyle={s.corpo} scrollEnabled={!trabalhando}>
      <View style={s.linha}>{botao('Fechar', onClose, trabalhando)}<Text style={s.titulo}>Exportar</Text></View>
      <View ref={area} collapsable={false} style={{width: caixa.width, height: caixa.height, alignSelf: 'center', overflow: 'hidden'}}>
        <AnimationStage timeline={timeline} time={tempo} playing={false} height={caixa.height} exportando={trabalhando}/>
      </View>
      <Text style={s.titulo}>Vídeo MP4</Text>
      <Text style={s.texto}>{ajustes.aspect} · {fps} qps · {(timeline.duration / 1000).toFixed(1)} s · com as faixas de áudio da linha do tempo.</Text>
      <View style={s.linha}>{[720, 1080].map(n => <React.Fragment key={n}>{botao((n === 720 ? 'HD 720p' : 'Full HD 1080p') + (ladoCurto === n ? ' ✓' : ''), () => setLadoCurto(n), trabalhando)}</React.Fragment>)}</View>
      {trabalhando
        ? botao('Cancelar exportação', () => { cancelar.current = true; cancelarMP4(); })
        : botao('Exportar vídeo MP4', () => void exportarMP4(), false, true)}
      {pronto && <View style={s.linha}>{acoesPara(pronto.nome).map(a => <React.Fragment key={a}>{botao(rotuloDaAcao[a], () => void sair(a), trabalhando)}</React.Fragment>)}</View>}
      <Text style={s.titulo}>PDF Animado</Text>
      {botao('Enviar ao Criar meu PDF Animado', () => { onClose(); onEnviarPDF(); }, trabalhando)}
      <Text testID="animar-exportar-status" accessibilityLiveRegion="polite" style={s.texto}>{status}</Text>
    </ScrollView></SafeAreaView>
  </Modal>;
}

const s = StyleSheet.create({
  raiz: {flex: 1, backgroundColor: palette.background},
  corpo: {padding: 12, gap: 10},
  titulo: {color: palette.ink, fontSize: 18, fontWeight: '700'},
  texto: {color: palette.ink, fontSize: 14},
  linha: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center'},
  botao: {padding: 12, backgroundColor: palette.panel, borderWidth: 1, borderColor: '#fff', borderRadius: 14},
  destaque: {backgroundColor: '#0f8f86'},
});
