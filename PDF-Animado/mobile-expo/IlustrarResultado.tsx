import React, {useState} from 'react';
import {Image, Pressable, ScrollView, Text, View, StyleSheet, useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {executarAcao, type AcaoArquivo} from './compartilhar';

// Tela de resultado do Ilustrar: a imagem gerada grande, e o que fazer com ela.
// Mesmo fundo branco e verde-turquesa da página de trabalho aprovada.
export type ImagemGerada = {id: string; uri: string; nome: string; largura: number; altura: number; pedido: string; estilo: string; proporcao: string; semente: number; passos: number; segundos: number; quadrado: string; ampliada?: boolean; colunas?: number; fichas?: number};
const ink = '#0b2233', cinza = '#5b6b78', teal = '#0f9ea6', linha = '#e3ebef';

export default function IlustrarResultado(p: {imagem: ImagemGerada; ocupado?: boolean; onFechar: () => void; onVariar: () => void; onEditar: () => void; onAprimorar: () => void; onPdf: () => void; onAnimar: () => void}) {
  const {width, height} = useWindowDimensions();
  const [msg, setMsg] = useState(''), [salvando, setSalvando] = useState(false);
  const deitada = width / height > 1.05, max = deitada ? Math.min(height * 0.8, width * 0.5) : Math.min(width - 32, height * 0.55);
  const k = Math.min(max / p.imagem.largura, max / p.imagem.altura);
  async function sair(acao: AcaoArquivo) {
    if (salvando) return; setSalvando(true); setMsg('');
    try { setMsg(await executarAcao(acao, {uri: p.imagem.uri, nome: p.imagem.nome})); } catch (e) { setMsg(String(e instanceof Error ? e.message : e)); } finally { setSalvando(false); }
  }
  const B = ({t, f, cheio, off}: {t: string; f: () => void; cheio?: boolean; off?: boolean}) => (
    <Pressable accessibilityRole="button" accessibilityLabel={t} disabled={off || p.ocupado || salvando} onPress={f} style={[s.botao, cheio ? {backgroundColor: teal, borderColor: teal} : null, (off || p.ocupado || salvando) && {opacity: .45}]}>
      <Text style={[s.botaoTxt, cheio && {color: '#fff'}]}>{t}</Text>
    </Pressable>);
  const foto = <View style={{alignItems: 'center'}}>
    <Image accessibilityLabel={'Imagem gerada: ' + p.imagem.pedido} source={{uri: p.imagem.uri}} style={{width: p.imagem.largura * k, height: p.imagem.altura * k, borderRadius: 18, backgroundColor: '#f6f9fa'}} resizeMode="contain"/>
    <Text style={s.detalhe}>{p.imagem.largura} × {p.imagem.altura} px · {p.imagem.estilo} · {p.imagem.proporcao} · {Math.round(p.imagem.segundos)} s no aparelho{p.imagem.ampliada ? ' · aprimorada 4x' : ''}</Text>
  </View>;
  const acoes = <View style={{gap: 12}}>
    <Text style={s.titulo}>Guardar</Text>
    <View style={s.linha}><B t="Salvar em Fotos" f={() => void sair('fotos')} cheio/><B t="Salvar em Arquivos" f={() => void sair('arquivos')}/></View>
    <View style={s.linha}><B t="Compartilhar" f={() => void sair('compartilhar')}/></View>
    <Text style={s.titulo}>Usar</Text>
    <View style={s.linha}><B t="Usar no PDF Animado" f={p.onPdf} cheio/><B t="Animar" f={p.onAnimar}/></View>
    <Text style={s.titulo}>Refazer</Text>
    <View style={s.linha}><B t="Variar" f={p.onVariar}/><B t="Editar" f={p.onEditar}/><B t={p.imagem.ampliada ? 'Aprimorada' : 'Aprimorar'} f={p.onAprimorar} off={p.imagem.ampliada}/></View>
    <Text style={s.ajuda}>Variar: mesma descrição, outra versão desta imagem. Editar: escreva no campo o que deve mudar; o motor parte desta própria imagem e redesenha. Aprimorar: amplia 4 vezes com mais nitidez, no próprio aparelho.</Text>
    {!!msg && <Text accessibilityLiveRegion="polite" style={s.msg}>{msg}</Text>}
  </View>;
  return <SafeAreaView style={s.raiz}>
    <View style={s.topo}>
      <Pressable accessibilityRole="button" accessibilityLabel="Voltar ao Ilustrar" onPress={p.onFechar} style={s.voltar}><Text style={{fontSize: 22, color: ink}}>‹</Text></Pressable>
      <Image source={require('./assets/approved/ilustrar-pecas/logo.png')} accessibilityLabel="PDF Animado" style={{width: 150, height: 40}} resizeMode="contain"/><Text accessibilityRole="header" style={s.cabecalho}>Resultado</Text>
    </View>
    <ScrollView contentContainerStyle={[{padding: 16, gap: 18}, deitada && {flexDirection: 'row', alignItems: 'flex-start'}]}>
      <View style={deitada ? {flex: 1} : undefined}>{foto}<Text style={s.pedido} numberOfLines={4}>{p.imagem.pedido}</Text></View>
      <View style={deitada ? {flex: 1} : undefined}>{acoes}</View>
    </ScrollView>
  </SafeAreaView>;
}
const s = StyleSheet.create({
  raiz: {flex: 1, backgroundColor: '#fff'},
  topo: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 6, borderBottomWidth: 1, borderColor: linha},
  voltar: {width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: linha, alignItems: 'center', justifyContent: 'center'},
  cabecalho: {fontSize: 22, fontWeight: '900', color: ink},
  detalhe: {fontSize: 13, color: cinza, marginTop: 8},
  pedido: {fontSize: 14, color: ink, marginTop: 8, textAlign: 'center'},
  titulo: {fontSize: 17, fontWeight: '800', color: ink},
  linha: {flexDirection: 'row', gap: 10, flexWrap: 'wrap'},
  botao: {flexGrow: 1, minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: linha, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14},
  botaoTxt: {fontSize: 16, fontWeight: '700', color: ink},
  ajuda: {fontSize: 13, color: cinza, lineHeight: 18},
  msg: {fontSize: 15, color: ink, backgroundColor: '#f1fafa', padding: 10, borderRadius: 12},
});
