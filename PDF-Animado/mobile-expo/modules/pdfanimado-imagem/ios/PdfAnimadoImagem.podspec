# Motor de imagem no iPhone/iPad: API C (../cpp) sobre as bibliotecas estáticas do stable-diffusion.cpp com Metal,
# montadas no CI (third_party/ios/*.a, ver integrations/ilustrar-sdcpp). Ainda não montado num app iOS.
Pod::Spec.new do |s|
  s.name = 'PdfAnimadoImagem'
  s.version = '0.1.0'
  s.summary = 'Motor de imagem local (stable-diffusion.cpp, Z-Image-Turbo GGUF)'
  s.author = 'PDF Animado'
  s.homepage = 'https://pdfanimado.com.br'
  s.license = { :type => 'UNLICENSED' }
  s.platforms = { :ios => '16.0' }
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift', 'cpp/*.{h,cpp}'
  s.public_header_files = 'cpp/pdfanimado_imagem.h'
  s.vendored_libraries = 'third_party/ios/*.a'
  s.frameworks = 'Metal', 'MetalKit', 'Accelerate', 'Foundation'
  s.libraries = 'c++'
  s.pod_target_xcconfig = {
    'HEADER_SEARCH_PATHS' => '"$(PODS_TARGET_SRCROOT)/third_party/stable-diffusion.cpp/include" "$(PODS_TARGET_SRCROOT)/third_party/stable-diffusion.cpp/thirdparty"',
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++17'
  }
  s.prepare_command = 'mkdir -p cpp && cp ../cpp/* cpp/ || true'
end
