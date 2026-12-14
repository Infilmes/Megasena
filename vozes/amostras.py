import sys, os, numpy as np, soundfile as sf
FR = ["Você acha que controla a sua vida.",
      "Acredita que seus amigos gostam de você, e que suas decisões são suas.",
      "Mas e se eu te disser que cada escolha foi preparada por alguém que estudou você antes?"]
os.makedirs('vozes/saida', exist_ok=True)
def salvar(nome, partes, sr):
    pausa = np.zeros(int(0.4*sr), np.float32); x = []
    for p in partes: x += [np.asarray(p, np.float32).reshape(-1), pausa]
    sf.write(f'vozes/saida/{nome}.wav', np.concatenate(x), sr); print('ok', nome, flush=True)
qual = sys.argv[1]
if qual == 'kokoro':
    from kokoro import KPipeline
    pipe = KPipeline(lang_code='p')
    for v in ['pf_dora', 'pm_alex', 'pm_santa']:
        partes = [np.concatenate([a for _, _, a in pipe(f, voice=v)]) for f in FR]
        salvar('kokoro-' + v, partes, 24000)
elif qual == 'rapido':
    sys.path.insert(0, '/tmp/rapido'); from rapido import Rapido, Config
    tts = Rapido(Config(device='cpu'))
    salvar('rapido', [tts.synthesize(f).output['audio'] for f in FR], 48000)
elif qual == 'rapido-falantes':
    sys.path.insert(0, '/tmp/rapido'); import torch
    from rapido import Rapido, Config
    from rapido.engine import normalize, encode, SAMPLE_RATE
    from huggingface_hub import hf_hub_download
    tts = Rapido(Config(device='cpu'))
    ck = torch.load(hf_hub_download('edwixx/rapido-tts', 'rapido.pt'), map_location='cpu', weights_only=False)
    ordem = ck['spk_order']; print('falantes:', len(ordem), ordem, flush=True)
    for i, nome in enumerate(ordem):
        partes = []
        with torch.inference_mode():
            for f in FR:
                z = tts.model.generate(torch.tensor(encode(normalize(f))), steps=8, guidance=4.0, speed=1.0, seed=0, speaker=i)
                partes.append(tts.vae.decode(z.T[None]).float().reshape(-1).numpy())
        salvar(f'rapido-falante-{i}-{nome}', partes, SAMPLE_RATE)
elif qual == 'rapido-catalogo':
    sys.path.insert(0, '/tmp/rapido'); import torch
    from rapido import Rapido, Config
    from rapido.engine import normalize, encode, SAMPLE_RATE
    from rapido.frontend import encode as enc
    tts = Rapido(Config(device='cpu'))
    def fala(t, spk):
        with torch.inference_mode():
            z = tts.model.generate(torch.tensor(encode(normalize(t))), steps=8, guidance=4.0, speed=1.0, seed=0, speaker=spk)
            return tts.vae.decode(z.T[None]).float().reshape(-1).numpy()
    ps = []; curta = np.zeros(int(0.3*SAMPLE_RATE), np.float32); longa = np.zeros(int(1.0*SAMPLE_RATE), np.float32)
    for i in range(tts.model.spk.num_embeddings):
        ps += [fala(f'Voz {i+1}.', 0), curta, fala(FR[1], i), longa]; print('voz', i+1, flush=True)
    sf.write('vozes/saida/catalogo-42-vozes.wav', np.concatenate(ps), SAMPLE_RATE); print('ok catalogo', flush=True)
elif qual == 'omni':
    import torch; from omnivoice import OmniVoice
    m = OmniVoice.from_pretrained('edwixx/omnivoice-brpt-v15', device_map='cpu', dtype=torch.float32)
    vozes = {'homem-grave': 'male, middle-aged, low pitch', 'homem-jovem': 'male, young adult, moderate pitch',
             'homem-idoso': 'male, elderly, low pitch', 'mulher-madura': 'female, middle-aged, moderate pitch',
             'mulher-jovem': 'female, young adult, high pitch', 'mulher-grave': 'female, middle-aged, low pitch',
             'crianca-menino': 'male, child, high pitch', 'crianca-menina': 'female, child, high pitch'}
    for nome, ins in vozes.items():
        try:
            partes = [m.generate(text=f, instruct=ins + ', portuguese accent')[0] for f in FR]
            salvar('omni-' + nome, partes, 24000)
        except Exception as e: print('falhou', nome, e, flush=True)
