# Legenda pela fala no iPhone/iPad: a montagem compila cpp/motor.cmake para o alvo (aparelho ou simulador) e deixa tudo numa .a só em ios/lib.
Pod::Spec.new do |s|
  s.name = 'PdfAnimadoLegenda'
  s.version = '0.1.0'
  s.summary = 'Legenda pela fala no aparelho (whisper.cpp, Parakeet)'
  s.author = 'PMI'
  s.homepage = 'https://pdfanimado.com.br'
  s.license = { :type => 'UNLICENSED' }
  s.platforms = { :ios => '16.4' }
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift', 'lib/pdfanimado_legenda.h'
  s.public_header_files = 'lib/pdfanimado_legenda.h'
  s.vendored_libraries = 'lib/libpdfanimado_legenda.a'
  s.frameworks = 'Accelerate', 'Foundation'
  s.libraries = 'c++'
end
