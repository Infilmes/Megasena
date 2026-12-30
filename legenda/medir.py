# Compara reconhecedores no ARM com fala brasileira de pessoas reais (FLEURS pt_br, CC-BY-4.0) e com a amostra do app.
import os,re,subprocess,sys,time,glob,json,unicodedata
def norm(t):
    t=unicodedata.normalize('NFC',t.lower()); return re.sub(r'\s+',' ',re.sub(r"[^\w\s]",' ',t)).split()
def dist(a,b):
    d=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        p,d[0]=d[0],i
        for j,y in enumerate(b,1): p,d[j]=d[j],min(d[j]+1,d[j-1]+1,p+(x!=y))
    return d[-1]
refs=json.load(open('/tmp/f/refs.json')); B='/tmp/w/build/bin/'
def rodar(nome,cmd,nuc):
    err=tot=0; t=0; mem=0; ex=[]
    for f,r in refs.items():
        a=time.time(); p=subprocess.run(['/usr/bin/time','-f','MEM %M','taskset','-c',f'0-{nuc-1}',*cmd(f,nuc)],capture_output=True,text=True); t+=time.time()-a
        if p.returncode: print('FALHOU',nome,p.stderr[-600:]); return
        mem=max(mem,int(re.search(r'MEM (\d+)',p.stderr)[1])); h=re.sub(r'\[[^\]]*-->[^\]]*\]','',p.stdout); e=dist(norm(r),norm(h)); err+=e; tot+=len(norm(r)); ex.append((e,r,h.strip()))
    dur=sum(float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f])) for f in refs)
    print(f'RESULTADO {nome} nucleos={nuc} erro={100*err/tot:.1f}% tempo={t/dur:.2f}x (inclui abrir a cada audio) memoria={mem/1e6:.2f}GB audio={dur:.0f}s n={len(refs)}',flush=True)
    if nuc==4:
        for e,r,h in sorted(ex,reverse=True)[:2]: print('  PIOR',e,'|',r,'|',h)
for m in sorted(glob.glob('/tmp/m/*parakeet*')):
    for n in (4,2): rodar(os.path.basename(m)+f' {os.path.getsize(m)/1e6:.0f}MB',lambda f,k,m=m:[B+'parakeet-cli','-m',m,'-f',f,'-t',str(k),'-np'],n)
for m in sorted(glob.glob('/tmp/m/ggml-*[!t]-q5*')+glob.glob('/tmp/m/ggml-small*')):
    if 'parakeet' in m: continue
    for n in (4,2): rodar(os.path.basename(m)+f' {os.path.getsize(m)/1e6:.0f}MB',lambda f,k,m=m:[B+'whisper-cli','-m',m,'-f',f,'-t',str(k),'-l','pt','-nt','-np'],n)
