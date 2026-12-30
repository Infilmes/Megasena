// JNI das vozes: Kotlin -> pv_* (pdfanimado_voz.h). O texto vai em bytes UTF-8 (GetStringUTFChars usa outro formato para emoji).
#include <jni.h>
#include <string>
#include "pdfanimado_voz.h"
static std::string txt(JNIEnv* e, jbyteArray a) { jsize n = e->GetArrayLength(a); std::string s((size_t)n, '\0'); e->GetByteArrayRegion(a, 0, n, reinterpret_cast<jbyte*>(&s[0])); return s; }
static jbyteArray bytes(JNIEnv* e, const std::string& s) { auto a = e->NewByteArray((jsize)s.size()); e->SetByteArrayRegion(a, 0, (jsize)s.size(), reinterpret_cast<const jbyte*>(s.data())); return a; }
#define F(tipo, nome) extern "C" JNIEXPORT tipo JNICALL Java_expo_modules_pdfanimadovoz_VozNativa_##nome
F(jbyteArray, abrir)(JNIEnv* e, jobject, jbyteArray a, jbyteArray b, jint t, jboolean economia) {
  pv_economia(economia ? 1 : 0);
  char erro[512] = {0};
  return pv_abrir(txt(e, a).c_str(), txt(e, b).c_str(), t, erro, sizeof erro) ? bytes(e, erro) : nullptr;
}
F(jbyteArray, falar)(JNIEnv* e, jobject, jbyteArray texto, jbyteArray voz, jint semente, jdouble ritmo, jbyteArray saida, jdoubleArray segundos) {
  char erro[512] = {0}; double s = 0;
  const int c = pv_falar(txt(e, texto).c_str(), txt(e, voz).c_str(), (uint32_t)semente, ritmo, txt(e, saida).c_str(), &s, erro, sizeof erro);
  if (c) return bytes(e, (c == 2 ? "CANCELADO: " : "") + std::string(erro));
  e->SetDoubleArrayRegion(segundos, 0, 1, &s);
  return nullptr;
}
F(void, cancelar)(JNIEnv*, jobject) { pv_cancelar(); }
F(void, fechar)(JNIEnv*, jobject) { pv_fechar(); }
F(jboolean, aberto)(JNIEnv*, jobject) { return pv_aberto() != 0; }
