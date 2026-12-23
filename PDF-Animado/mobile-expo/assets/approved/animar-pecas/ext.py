from PIL import Image, ImageDraw, ImageFilter
import numpy as np, json, hashlib, os, sys
SRC='/home/claude/pdf-animado-app/PDF-Animado/docs/referencias-aprovadas-2026-12-07/07-animar.png'
OUT=sys.argv[1] if len(sys.argv)>1 else '/home/claude/pdf-animado-app/PDF-Animado/mobile-expo/assets/approved/animar-pecas/'
os.makedirs(OUT,exist_ok=True)
im=Image.open(SRC).convert('RGB')
def alpha_crop(name,box,scale=3,thr=12,soft=70):
  c=np.asarray(im.crop(box)).astype(float)
  border=np.concatenate([c[0],c[-1],c[:,0],c[:,-1]])
  bg=np.median(border,axis=0)
  diff=np.abs(c-bg).max(axis=2)
  a=np.clip((diff-thr)/soft,0,1)
  rgb=np.where(a[...,None]>0.02,(c-(1-a[...,None])*bg)/np.maximum(a[...,None],0.02),0)
  out=np.dstack([np.clip(rgb,0,255),a*255]).astype(np.uint8)
  o=Image.fromarray(out,'RGBA');o=o.resize((o.width*scale,o.height*scale),Image.LANCZOS);o.save(OUT+name+'.png')
def round_crop(name,box,radius,scale=2,feather=2):
  c=im.crop(box).convert('RGBA');w,h=c.size
  m=Image.new('L',(w,h),0);ImageDraw.Draw(m).rounded_rectangle((1,1,w-2,h-2),radius=radius,fill=255);m=m.filter(ImageFilter.GaussianBlur(feather))
  c.putalpha(m);c=c.resize((w*scale,h*scale),Image.LANCZOS);c.save(OUT+name+'.png')
def white_on_teal(name,box,scale=3):
  # pictograma branco sobre botao turquesa: alfa pela claridade
  c=np.asarray(im.crop(box)).astype(float)
  lum=c.min(axis=2)
  a=np.clip((lum-150)/80,0,1)
  out=np.dstack([np.full(a.shape+(3,),255.0),a*255]).astype(np.uint8)
  o=Image.fromarray(out,'RGBA');o=o.resize((o.width*scale,o.height*scale),Image.LANCZOS);o.save(OUT+name+'.png')
icons={
 'sino':(834,58,886,106),'camadas':(40,345,84,386),'mais':(266,348,306,384),'olho':(44,482,80,512),'alca':(282,480,304,512),
 'tela-cheia':(852,356,902,402),'anterior':(532,728,566,764),'proximo':(674,728,708,764),'volume':(800,724,842,766),'tela-cheia-2':(862,726,902,766),
 'linha-tempo':(44,806,92,848),'desfazer':(554,806,596,846),'refazer':(620,806,662,846),'cortar':(704,802,746,848),'duplicar':(776,804,820,848),'lixeira':(852,802,894,848),
 'faixa-livro':(50,906,92,944),'faixa-texto':(52,954,82,990),'faixa-efeitos':(50,1000,90,1036),
 'predefinicoes':(40,1076,86,1116),'seta':(422,1080,448,1112),'transformacao':(506,1074,546,1114),
 'posicao':(516,1140,570,1194),'escala':(624,1140,676,1194),'rotacao':(730,1140,782,1194),'opacidade':(836,1140,888,1194),
 'easing':(44,1286,90,1328),'mais-ferramentas':(554,1286,598,1328),
 'midia':(558,1356,614,1408),'microfone':(656,1352,710,1410),'ajustes':(750,1354,804,1408),'ia':(842,1354,898,1410),
 'olho-grande':(128,1570,190,1622),'texto-t':(108,538,148,580),'imagem-ic':(106,598,150,640),'trilha':(108,660,148,702),
}
for n,b in icons.items(): alpha_crop(n,b)
for n,b in {'entrada':(64,1150,114,1200),'fade':(166,1150,220,1200),'girar':(272,1150,324,1200),'zoom':(376,1150,430,1200),'play':(600,726,644,766),'exportar':(580,1566,636,1626)}.items(): white_on_teal(n,b)
round_crop('miniatura-livro',(90,410,166,462),10);round_crop('miniatura-efeitos',(90,473,166,522),10)
im.crop((350,346,912,696)).save(OUT+'previa.jpg',quality=86)
# claquete do cabecalho, bordas esfumadas
h=im.crop((22,136,190,304)).convert('RGBA');w,hh=h.size
m=Image.new('L',(w,hh),0);ImageDraw.Draw(m).rounded_rectangle((8,8,w-8,hh-8),radius=40,fill=255);m=m.filter(ImageFilter.GaussianBlur(8))
h.putalpha(m);h=h.resize((w*2,hh*2),Image.LANCZOS);h.save(OUT+'claquete.png')
man={f:hashlib.sha256(open(OUT+f,'rb').read()).hexdigest() for f in sorted(os.listdir(OUT)) if f.endswith(('.png','.jpg'))}
json.dump({'origem':'PDF-Animado/docs/referencias-aprovadas-2026-12-07/07-animar.png','origem_sha256':hashlib.sha256(open(SRC,'rb').read()).hexdigest(),'metodo':'recorte da arte aprovada; fundo retirado pela diferenca do fundo da borda; pictogramas brancos dos botoes turquesa pela claridade (ext.py)','arquivos':man},open(OUT+'pecas.json','w'),indent=1,ensure_ascii=False)
