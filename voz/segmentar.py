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
def segmentar(linhas):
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
    out=[]
    def add(tipo,t,pausa,ref=None):
        t=numeros(t).strip(' ;,')
        if not re.search(r'\w',t):
            if out and t=='' : pass
            if out and pausa>out[-1]['pausa']: out[-1]['pausa']=pausa
            return
        if ref is None: ref='r1215' if re.search(PESO,t,re.I) else 'r1124'
        if t.endswith(':') and pausa>0.3: pausa=0.3
        titulo=re.match(r'^(capítulo|prefácio|introdução|conclusão|epílogo|parte)\b',t,re.I) and len(t)<90
        if titulo: pausa=1.3
        out.append({'tipo':tipo,'ref':ref,'txt':t,'pausa':pausa})
    for tipo,t in pecas:
        if tipo=='fala':
            add('fala',' '.join(t.split()),0.3,voz_personagem(t))
        else:
            linhas_=t.split('\n')
            for k,l in enumerate(linhas_):
                ult = k==len(linhas_)-1
                add('narr',l,0.25 if ult else 0.55)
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
