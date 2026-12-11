"""Divide um bloco do livro em falas do narrador e falas de personagens e escolhe o trecho do Leonardo para cada uma."""
import re
from num2words import num2words
DIZER=r'(diz|dizem|disse|repete|pressiona|grita|cobra|insiste|propõe|pergunta|responde|afirma|falou|fala|sussurra|promete|exige|avisa|declara|anuncia|escreve|estampa|garante|jura|ordena|implora|murmura|comenta|explica|alega|ameaça)\s*:?\s*$'
PESO=r'\b(dor|morte|morre|perda|culpa|medo|peso|solid|luto|lágrima|choro|chora|sofr|ferida|abandon|vazio|silêncio|inocência|tristeza|desespero|vergonha|humilha|trauma|vítima|cicatriz|sangue)'
def numeros(t): return re.sub(r'\d+',lambda m: num2words(int(m.group()),lang='pt_BR'),t)
def voz_personagem(t):
    if '!' in t or re.search(r'\b(agora|hoje|já|rápido|corra|última|acaba|só hoje)\b',t,re.I): return 'n4'
    if re.search(r'\b(deve|deves|precisa|não pode|obedece|escolhe|deus|cientistas|ordem|nunca|jamais|faça|entregue)\b',t,re.I): return 'n1'
    return 'n5'
import json as _j, os as _o
_EL=_j.load(open(_o.path.join(_o.path.dirname(_o.path.abspath(__file__)),'elenco.json'),encoding='utf-8'))
EMO=[('peso',r'\b(dor|morte|morre|perda|perdeu|luto|lágrima|chor|sofr|ferid|abandon|vazio|solid|tristeza|desespero|vergonha|humilh|trauma|cicatriz|peso|pesa|corrente|saída|nunca mais)'),
 ('sombrio',r'\b(ocult|sombra|veneno|armadilha|prisão|coleira|grades|controle|domina|manipul|macabro|faca|carne|nervos|invisível|segredo|escuro|medo|terror)'),
 ('ironia',r'\b(sorri|promete|mente|mentira|finge|fingir|aplaud|abraça|apunhala|eternidade|bonzinho|gentil|amável|charme)'),
 ('provocacao',r'(^|[.!?]\s)(você|tu)\b|\bvocê (acredita|pensa|acha|já|ainda|não|vai)')]
def emocao_texto(t):
    for nome,rx in EMO:
        if re.search(rx,t,re.I): return nome
    return 'neutro'
_alt={}
def ref_emocao(t):
    e=emocao_texto(t); n=_alt.get(e,0); _alt[e]=n+1
    ops={'neutro':2,'sombrio':2,'provocacao':2,'ironia':2,'peso':1}
    return f'e-{e}-{n%ops[e]}'
def provoca(t):
    t=t.strip()
    if re.match(r'^(o|a|os|as)\s+\S+.*\bque\b',t,re.I): return False
    return len(t)<=55 and not t.endswith(':')
def segmentar(linhas,bloco=''):
    texto='\n'.join(l.strip() for l in linhas if l.strip())
    pecas=[]; pos=0
    for m in re.finditer(r'["“]([^"“”]{1,400}?)["”]',texto):
        antes=texto[pos:m.start()]; ultima=antes.split('\n')[-1].strip()
        fala= ultima=='' or ultima.endswith(':') or re.search(DIZER,ultima,re.I) is not None
        if fala:
            pecas.append(('narr',antes)); pecas.append(('fala',m.group(1))); pos=m.end()
        else:
            pecas.append(('narr',antes+m.group(1))); pos=m.end()
    pecas.append(('narr',texto[pos:]))
    out=[]; _n_linha=[0]
    def add(tipo,t,pausa,ref=None):
        t=numeros(t).strip(' ;,')
        if not re.search(r'\w',t):
            if out and t=='' : pass
            if out and pausa>out[-1]['pausa']: out[-1]['pausa']=pausa
            return
        if ref is None: ref=ref_emocao(t)
        _n_linha[0]+=1
        if t.endswith(':') and pausa>0.3: pausa=0.3
        titulo=re.match(r'^(capítulo|prefácio|introdução|conclusão|epílogo|parte)\b',t,re.I) and len(t)<90
        if titulo: pausa=1.3
        out.append({'tipo':tipo,'ref':ref,'txt':t,'pausa':pausa})
    _m=[]
    for tp,tx in pecas:
        if _m and tp=='narr' and _m[-1][0]=='narr': _m[-1]=('narr',_m[-1][1]+tx)
        else: _m.append((tp,tx))
    pecas=_m
    # junta as linhas do livro em frases completas (a quebra de linha do arquivo não é pausa de leitura)
    for tipo,t in pecas:
        if tipo=='fala':
            add('fala',' '.join(t.split()),0.25,voz_personagem(t)); continue
        buf=''
        linhas_=[l.strip() for l in t.split('\n')]
        for k,l in enumerate(linhas_):
            if not l: continue
            titulo=re.match(r'^(capítulo|prefácio|introdução|conclusão|epílogo|parte)\b',l,re.I) and len(l)<120
            if titulo:
                if buf: add('narr',buf,0.45); buf=''
                add('narr',l,0.9); continue
            buf=(buf+' '+l).strip()
            fim_frase=re.search(r'[.!?…]["”»]?$',l) is not None
            if fim_frase and (len(buf)>=60 or k==len(linhas_)-1) or len(buf)>220:
                add('narr',buf,0.35); buf=''
        if buf: add('narr',buf,0.2)
    # quem termina o bloco pausa normal
    if out: out[-1]['pausa']=max(out[-1]['pausa'],0.55)
    # fala seguida de pontuação de fim de linha: pausa normal
    return out
if __name__=='__main__':
    import sys,json,glob,collections
    c=collections.Counter(); n=0
    for f in sorted(glob.glob('voz/livro/*.txt')):
        s=segmentar(open(f,encoding='utf-8').read().splitlines()); n+=len(s); c.update(x['ref'] for x in s)
    print(n,c)
    s=segmentar(open(sys.argv[1],encoding='utf-8').read().splitlines())
    for x in s[:int(sys.argv[2])]: print(x['ref'],x['pausa'],'|',x['txt'][:90])
