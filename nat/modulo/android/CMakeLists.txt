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
# arm64: segunda versão com dotprod+fp16 (celulares desde 2018); o Kotlin escolhe pelo processador.
if(ANDROID_ABI STREQUAL "arm64-v8a" AND IMAGEM_NOME STREQUAL "pdfanimado_imagem")
  include(ExternalProject)
  ExternalProject_Add(imagem_rapida SOURCE_DIR "${CMAKE_CURRENT_LIST_DIR}" BINARY_DIR "${CMAKE_BINARY_DIR}/rapida"
    CMAKE_ARGS -DIMAGEM_NOME=pdfanimado_imagem_rapida -DGGML_CPU_ARM_ARCH=armv8.2-a+dotprod+fp16 -DSD_DIR=${SD_DIR} -DPDFANIMADO_VULKAN=${PDFANIMADO_VULKAN} -DVK_DIR=${VK_DIR}
      -DCMAKE_TOOLCHAIN_FILE=${CMAKE_TOOLCHAIN_FILE} -DANDROID_ABI=${ANDROID_ABI} -DANDROID_PLATFORM=${ANDROID_PLATFORM} -DANDROID_STL=${ANDROID_STL}
      -DCMAKE_BUILD_TYPE=Release -DCMAKE_MAKE_PROGRAM=${CMAKE_MAKE_PROGRAM} -DCMAKE_LIBRARY_OUTPUT_DIRECTORY=${CMAKE_LIBRARY_OUTPUT_DIRECTORY}
    INSTALL_COMMAND "" BUILD_BYPRODUCTS "${CMAKE_LIBRARY_OUTPUT_DIRECTORY}/libpdfanimado_imagem_rapida.so")
  add_dependencies(pdfanimado_imagem imagem_rapida)
endif()
