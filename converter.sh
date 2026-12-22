set -x
mkdir -p saida
optimum-cli export onnx --model Helsinki-NLP/opus-mt-tc-bible-big-itc-deu_eng_fra_por_spa --task text2text-generation grande-fp32 > saida/converter.log 2>&1 || { tail -50 saida/converter.log; exit 1; }
mkdir -p grande && cp grande-fp32/*.json grande-fp32/*.spm grande/
python quantizar.py >> saida/converter.log 2>&1 || { tail -50 saida/converter.log; exit 1; }
ls -la grande | tee -a saida/converter.log
