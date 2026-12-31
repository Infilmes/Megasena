# Motor de imagem no iPhone/iPad: a montagem compila cpp/motor.cmake (Metal) para o alvo e deixa tudo numa .a só em ios/lib.
Pod::Spec.new do |s|
  s.name = 'PdfAnimadoImagem'
  s.version = '0.1.0'
  s.summary = 'Motor de imagem no aparelho (stable-diffusion.cpp, Z-Image-Turbo GGUF)'
  s.author = 'PMI'
  s.homepage = 'https://pdfanimado.com.br'
  s.license = { :type => 'UNLICENSED' }
  s.platforms = { :ios => '16.4' }
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift', 'lib/pdfanimado_imagem.h'
  s.public_header_files = 'lib/pdfanimado_imagem.h'
  s.vendored_libraries = 'lib/libpdfanimado_imagem.a'
  s.frameworks = 'Metal', 'MetalKit', 'Accelerate', 'Foundation'
  s.libraries = 'c++'
end
