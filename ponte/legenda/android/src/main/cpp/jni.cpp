// JNI da legenda: Kotlin -> pl_* (pdfanimado_legenda.h). Textos em bytes UTF-8.
#include <jni.h>
#include <string>
#include "pdfanimado_legenda.h"
static std::string txt(JNIEnv* e, jbyteArray a) { jsize n = e->GetArrayLength(a); std::string s((size_t)n, '\0'); e->GetByteArrayRegion(a, 0, n, reinterpret_cast<jbyte*>(&s[0])); return s; }
static jbyteArray bytes(JNIEnv* e, const std::string& s) { auto a = e->NewByteArray((jsize)s.size()); e->SetByteArrayRegion(a, 0, (jsize)s.size(), reinterpret_cast<const jbyte*>(s.data())); return a; }
struct Quem { JNIEnv* e; jobject o; jmethodID m; };
// Devolve [0] = 1 (certo) ou 0 (erro) seguido do texto.
extern "C" JNIEXPORT jbyteArray JNICALL Java_expo_modules_pdfanimadolegenda_LegendaNativa_transcrever(JNIEnv* e, jobject, jbyteArray modelo, jbyteArray wav, jint threads, jobject aviso) {
  char erro[512] = {0}; Quem q{e, aviso, e->GetMethodID(e->GetObjectClass(aviso), "progresso", "(D)V")};
  if (!q.m) e->ExceptionClear();  // sem o método, só fica sem a porcentagem
  char* t = pl_transcrever(txt(e, modelo).c_str(), txt(e, wav).c_str(), threads, [](void* p, double f) { auto* x = static_cast<Quem*>(p); if (x->m) x->e->CallVoidMethod(x->o, x->m, f); }, &q, erro, sizeof erro);
  if (!t) return bytes(e, std::string(1, '\0') + erro);
  auto r = bytes(e, std::string(1, '\1') + t); pl_liberar(t); return r;
}
extern "C" JNIEXPORT void JNICALL Java_expo_modules_pdfanimadolegenda_LegendaNativa_cancelar(JNIEnv*, jobject) { pl_cancelar(); }
