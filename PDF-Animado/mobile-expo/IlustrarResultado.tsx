import React, {useState} from 'react';
import {Image, View, useWindowDimensions} from 'react-native';
import {executarAcao, type AcaoArquivo} from './compartilhar';
import {Aviso, Botao, Grade, Redondo, Secao, T, Tela, TituloTela, Vidro, cor, por, usePmi} from './pmi/kit';

// Tela de resultado do Ilustrar: a imagem gerada grande, e o que fazer com ela. Mesma identidade PMI da página.
export type ImagemGerada = {id: string; uri: string; nome: string; largura: number; altura: number; pedido: string; estilo: string; proporcao: string; semente: number; passos: number; segundos: number; quadrado: string; ampliada?: boolean; colunas?: number; fichas?: number; motor?: string};
type Props = {imagem: ImagemGerada; ocupado?: boolean; onFechar: () => void; onVariar: () => void; onEditar: () => void; onAprimorar: () => void; onPdf: () => void; onAnimar: () => void};
export default function IlustrarResultado(p: Props) { return <Tela testID="ilustrar-resultado-rolagem"><Conteudo {...p}/></Tela>; }
function Conteudo(p: Props) {
  const m = usePmi(), {height} = useWindowDimensions(), lado = m.formato !== 'celular', [msg, setMsg] = useState(''), [salvando, setSalvando] = useState(false);
  const util = m.w - 2 * m.margem, maxL = (lado ? util * 0.56 : util) - m.d(30), maxA = Math.max(220, height * (lado ? 0.74 : 0.55));
  const k = Math.min(maxL / p.imagem.largura, maxA / p.imagem.altura), off = !!p.ocupado || salvando;
  async function sair(acao: AcaoArquivo) {
    if (salvando) return; setSalvando(true); setMsg('');
    try { setMsg(await executarAcao(acao, {uri: p.imagem.uri, nome: p.imagem.nome})); } catch (e) { setMsg(String(e instanceof Error ? e.message : e)); } finally { setSalvando(false); }
  }
  const foto = <Vidro raio={18} style={{padding: m.d(13), gap: m.d(9), alignItems: 'center'}}>
    <Image accessibilityLabel={'Imagem gerada: ' + p.imagem.pedido} source={{uri: p.imagem.uri}} style={{width: p.imagem.largura * k, height: p.imagem.altura * k, borderRadius: m.d(14), backgroundColor: '#dceef4'}} resizeMode="contain"/>
    <T tam={por(m, 11.5, 12, 14)} c={cor.apoio} style={{textAlign: 'center'}}>{p.imagem.largura} × {p.imagem.altura} px · {p.imagem.estilo} · {p.imagem.proporcao} · {Math.round(p.imagem.segundos)} s no aparelho{p.imagem.ampliada ? ' · aprimorada 4x' : ''}</T>
    <T tam={por(m, 13, 13, 15)} numberOfLines={4} style={{textAlign: 'center'}}>{p.imagem.pedido}</T></Vidro>;
  const acoes = <View style={{gap: m.vao}}>
    <Secao icone="salvar" titulo="Guardar"><Grade cols={2}>{[<Botao key="f" rotulo="Salvar em Fotos" teal desligado={off} onPress={() => void sair('fotos')}/>, <Botao key="a" rotulo="Salvar em Arquivos" desligado={off} onPress={() => void sair('arquivos')}/>, <Botao key="c" icone="compartilhar" rotulo="Compartilhar" desligado={off} onPress={() => void sair('compartilhar')}/>]}</Grade></Secao>
    <Secao icone="avancar" titulo="Usar"><Grade cols={2}>{[<Botao key="p" rotulo="Usar em Criar PDF Animado" teal desligado={off} onPress={p.onPdf}/>, <Botao key="n" icone="varinha" rotulo="Animar" desligado={off} onPress={p.onAnimar}/>]}</Grade></Secao>
    <Secao icone="brilho" titulo="Refazer"><Grade cols={3}>{[<Botao key="v" rotulo="Variar" desligado={off} onPress={p.onVariar}/>, <Botao key="e" rotulo="Editar" desligado={off} onPress={p.onEditar}/>, <Botao key="h" rotulo={p.imagem.ampliada ? 'Aprimorada' : 'Aprimorar'} desligado={off || !!p.imagem.ampliada} onPress={p.onAprimorar}/>]}</Grade>
      <T tam={por(m, 12, 12, 14)} c={cor.apoio}>Variar: mesma descrição, outra versão desta imagem. Editar: escreva no campo o que deve mudar; o motor parte desta própria imagem e redesenha. Aprimorar: amplia 4 vezes com mais nitidez, no próprio aparelho.</T></Secao>
    <Aviso texto={msg} onFechar={() => setMsg('')}/></View>;
  return <><TituloTela icone="imagem" titulo="Resultado" sub="Sua ilustração está guardada neste aparelho." acoes={<Redondo icone="fechar" rotulo="Voltar ao Ilustrar" onPress={p.onFechar}/>}/>
    {lado ? <View style={{flexDirection: 'row', gap: m.vao, alignItems: 'flex-start'}}><View style={{flex: 56, minWidth: 0}}>{foto}</View><View style={{flex: 44, minWidth: 0}}>{acoes}</View></View> : <>{foto}{acoes}</>}</>;
}
