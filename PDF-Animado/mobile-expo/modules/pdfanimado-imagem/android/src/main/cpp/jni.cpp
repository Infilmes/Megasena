// JNI do motor de imagem: Kotlin -> pa_gerar (pdfanimado_imagem.h). O progresso volta por um objeto Kotlin.
#include <jni.h>
#include <string>
#include "pdfanimado_imagem.h"

struct Retorno { JNIEnv* env; jobject alvo; jmethodID metodo; };
static void progresso(const char* etapa, int64_t feito, int64_t total, void* d) {
  auto* r = static_cast<Retorno*>(d);
  if (!r->metodo) return;  // sem o aviso de progresso a imagem continua; nunca fecha o app
  jstring s = r->env->NewStringUTF(etapa ? etapa : "");
  r->env->CallVoidMethod(r->alvo, r->metodo, s, (jlong)feito, (jlong)total);
  r->env->DeleteLocalRef(s);
  if (r->env->ExceptionCheck()) r->env->ExceptionClear();
}
static std::string str(JNIEnv* env, jobjectArray a, int i) {
  auto s = (jstring)env->GetObjectArrayElement(a, i);
  if (!s) return "";
  const char* c = env->GetStringUTFChars(s, nullptr); std::string r(c ? c : ""); env->ReleaseStringUTFChars(s, c); env->DeleteLocalRef(s);
  return r;
}
extern "C" JNIEXPORT jstring JNICALL
Java_expo_modules_pdfanimadoimagem_MotorNativo_gerar(JNIEnv* env, jobject, jobjectArray textos, jintArray numeros, jlong semente, jfloat forca, jobject ouvinte) {
  // textos: dit, llm, vae, prompt, saida, partida, vaeLeve ; numeros: largura, altura, passos, threads, mmap, vae_ladrilhos, ruido em milésimos, poros em milésimos
  std::string t[7]; const int nt = env->GetArrayLength(textos); for (int i = 0; i < 7 && i < nt; i++) t[i] = str(env, textos, i);
  jint n[8] = {0}; const int nn = env->GetArrayLength(numeros); env->GetIntArrayRegion(numeros, 0, nn < 8 ? nn : 8, n);
  pa_pedido p{};
  p.dit = t[0].c_str(); p.llm = t[1].c_str(); p.vae = t[2].c_str(); p.prompt = t[3].c_str(); p.saida_png = t[4].c_str(); p.partida_png = t[5].empty() ? nullptr : t[5].c_str();
  p.vae_leve = t[6].empty() ? nullptr : t[6].c_str();
  p.largura = n[0]; p.altura = n[1]; p.passos = n[2]; p.threads = n[3]; p.mmap = n[4]; p.vae_ladrilhos = n[5]; p.semente = semente; p.forca = forca; p.ruido = n[6] / 1000.f; p.poros = n[7] / 1000.f;
  jclass cls = env->GetObjectClass(ouvinte);
  Retorno r{env, ouvinte, env->GetMethodID(cls, "progresso", "(Ljava/lang/String;JJ)V")};
  if (env->ExceptionCheck()) env->ExceptionClear();
  char erro[1024] = {0};
  int c = pa_gerar(&p, progresso, &r, erro, sizeof erro);
  if (c == 0) return nullptr;
  return env->NewStringUTF((c == 2 ? std::string("CANCELADO: ") : std::string()) .append(erro).c_str());
}
extern "C" JNIEXPORT void JNICALL Java_expo_modules_pdfanimadoimagem_MotorNativo_cancelar(JNIEnv*, jobject) { pa_cancelar(); }
extern "C" JNIEXPORT jstring JNICALL Java_expo_modules_pdfanimadoimagem_MotorNativo_versao(JNIEnv* env, jobject) { return env->NewStringUTF(pa_versao()); }
