# O C++ chama este método pelo nome: o encolhimento do APK o apagava e o app fechava ao gerar a legenda (Android, run 52698130792).
-keep interface expo.modules.pdfanimadolegenda.AvisoProgresso { *; }
-keepclassmembers class * implements expo.modules.pdfanimadolegenda.AvisoProgresso { void progresso(double); }
