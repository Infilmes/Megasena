# Vozes no iPhone/iPad: a montagem compila cpp/motor.cmake para o alvo (aparelho ou simulador) e deixa tudo numa .a só em ios/lib.
Pod::Spec.new do |s|
  s.name = 'PdfAnimadoVoz'
  s.version = '0.1.0'
  s.summary = 'Vozes no aparelho (zonos3.cpp, ZONOS3-Mini)'
  s.author = 'PMI'
  s.homepage = 'https://pdfanimado.com.br'
  s.license = { :type => 'UNLICENSED' }
  s.platforms = { :ios => '16.4' }
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift', 'lib/pdfanimado_voz.h'
  s.public_header_files = 'lib/pdfanimado_voz.h'
  s.vendored_libraries = 'lib/libpdfanimado_voz.a'
  s.frameworks = 'Accelerate', 'Foundation'
  s.libraries = 'c++'
end
