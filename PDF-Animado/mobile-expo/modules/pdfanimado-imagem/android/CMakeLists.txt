cmake_minimum_required(VERSION 3.22)
project(pdfanimado_imagem LANGUAGES C CXX)
# Fonte do stable-diffusion.cpp (MIT): baixada pela montagem em third_party/ (commit fixo em integrations/ilustrar-sdcpp/baixar.sh).
set(SD_DIR "${CMAKE_CURRENT_LIST_DIR}/../third_party/stable-diffusion.cpp" CACHE PATH "stable-diffusion.cpp")
include("${CMAKE_CURRENT_LIST_DIR}/../cpp/motor.cmake")
set(IMAGEM_NOME pdfanimado_imagem CACHE STRING "nome da biblioteca")
add_library(${IMAGEM_NOME} SHARED src/main/cpp/jni.cpp)
target_link_libraries(${IMAGEM_NOME} PRIVATE pdfanimado_imagem_motor android log)
# Vozes e legenda levam o próprio ggml: cada um fica escondido na sua biblioteca.
target_link_options(${IMAGEM_NOME} PRIVATE -Wl,--exclude-libs,ALL -Wl,--gc-sections -s)
# arm64: outras versões da mesma biblioteca; o Kotlin escolhe pelo aparelho.
#  _rapida: dotprod+fp16 (celulares desde 2018).  _placa: a rápida mais a placa gráfica (Vulkan 1.1, só Android 9 em diante).
if(ANDROID_ABI STREQUAL "arm64-v8a" AND IMAGEM_NOME STREQUAL "pdfanimado_imagem")
  include(ExternalProject)
  function(outra_versao nome plataforma vulkan arch llamafile)
    ExternalProject_Add(${nome} SOURCE_DIR "${CMAKE_CURRENT_LIST_DIR}" BINARY_DIR "${CMAKE_BINARY_DIR}/${nome}"
      CMAKE_ARGS -DIMAGEM_NOME=pdfanimado_${nome} -DGGML_CPU_ARM_ARCH=${arch} -DIMAGEM_LLAMAFILE=${llamafile} -DSD_DIR=${SD_DIR} -DPDFANIMADO_VULKAN=${vulkan} -DVK_DIR=${VK_DIR}
        -DCMAKE_TOOLCHAIN_FILE=${CMAKE_TOOLCHAIN_FILE} -DANDROID_ABI=${ANDROID_ABI} -DANDROID_PLATFORM=${plataforma} -DANDROID_STL=${ANDROID_STL}
        -DCMAKE_BUILD_TYPE=Release -DCMAKE_MAKE_PROGRAM=${CMAKE_MAKE_PROGRAM} -DCMAKE_LIBRARY_OUTPUT_DIRECTORY=${CMAKE_LIBRARY_OUTPUT_DIRECTORY}
      INSTALL_COMMAND "" BUILD_BYPRODUCTS "${CMAKE_LIBRARY_OUTPUT_DIRECTORY}/libpdfanimado_${nome}.so")
    add_dependencies(pdfanimado_imagem ${nome})
  endfunction()
  outra_versao(imagem_rapida ${ANDROID_PLATFORM} OFF armv8.2-a+dotprod+fp16 ON)
  # _nova: i8mm (celulares de 2022 em diante); sem as contas do llamafile, que ali ficam mais lentas (306 s contra 359 s).
  outra_versao(imagem_nova ${ANDROID_PLATFORM} OFF armv8.2-a+dotprod+fp16+i8mm OFF)
  if(PDFANIMADO_VULKAN)
    outra_versao(imagem_placa android-28 ON armv8.2-a+dotprod+fp16 ON)
  endif()
endif()
# Intel/AMD (Chromebook e emulador): versão com AVX2, escolhida pelo Kotlin só quando o processador tem.
if(ANDROID_ABI STREQUAL "x86_64" AND IMAGEM_NOME STREQUAL "pdfanimado_imagem")
  include(ExternalProject)
  ExternalProject_Add(imagem_rapida SOURCE_DIR "${CMAKE_CURRENT_LIST_DIR}" BINARY_DIR "${CMAKE_BINARY_DIR}/imagem_rapida"
    CMAKE_ARGS -DIMAGEM_NOME=pdfanimado_imagem_rapida -DGGML_AVX=ON -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON -DSD_DIR=${SD_DIR}
      -DCMAKE_TOOLCHAIN_FILE=${CMAKE_TOOLCHAIN_FILE} -DANDROID_ABI=${ANDROID_ABI} -DANDROID_PLATFORM=${ANDROID_PLATFORM} -DANDROID_STL=${ANDROID_STL}
      -DCMAKE_BUILD_TYPE=Release -DCMAKE_MAKE_PROGRAM=${CMAKE_MAKE_PROGRAM} -DCMAKE_LIBRARY_OUTPUT_DIRECTORY=${CMAKE_LIBRARY_OUTPUT_DIRECTORY}
    INSTALL_COMMAND "" BUILD_BYPRODUCTS "${CMAKE_LIBRARY_OUTPUT_DIRECTORY}/libpdfanimado_imagem_rapida.so")
  add_dependencies(pdfanimado_imagem imagem_rapida)
endif()
