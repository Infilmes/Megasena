cmake_minimum_required(VERSION 3.22)
project(pdfanimado_voz LANGUAGES C CXX)
set(ZONOS_DIR "${CMAKE_CURRENT_LIST_DIR}/../third_party/zonos/servers/ggml" CACHE PATH "servers/ggml do ZONOS3-Mini")
include("${CMAKE_CURRENT_LIST_DIR}/../cpp/motor.cmake")
set(VOZ_NOME pdfanimado_voz CACHE STRING "nome da biblioteca")
add_library(${VOZ_NOME} SHARED src/main/cpp/jni.cpp)
target_link_libraries(${VOZ_NOME} PRIVATE pdfanimado_voz_motor android log)
# O motor de imagem também leva um ggml: aqui ele fica escondido dentro desta biblioteca, para um não usar o do outro.
target_link_options(${VOZ_NOME} PRIVATE -Wl,--exclude-libs,ALL -Wl,--gc-sections -s)
# arm64: segunda versão com dotprod+fp16, compilada à parte porque leva o próprio ggml; o Kotlin escolhe pelo processador.
if(ANDROID_ABI STREQUAL "arm64-v8a" AND VOZ_NOME STREQUAL "pdfanimado_voz")
  include(ExternalProject)
  ExternalProject_Add(voz_rapida SOURCE_DIR "${CMAKE_CURRENT_LIST_DIR}" BINARY_DIR "${CMAKE_BINARY_DIR}/rapida"
    CMAKE_ARGS -DVOZ_NOME=pdfanimado_voz_rapida -DGGML_CPU_ARM_ARCH=armv8.2-a+dotprod+fp16 -DZONOS_DIR=${ZONOS_DIR}
      -DCMAKE_TOOLCHAIN_FILE=${CMAKE_TOOLCHAIN_FILE} -DANDROID_ABI=${ANDROID_ABI} -DANDROID_PLATFORM=${ANDROID_PLATFORM} -DANDROID_STL=${ANDROID_STL}
      -DCMAKE_BUILD_TYPE=Release -DCMAKE_MAKE_PROGRAM=${CMAKE_MAKE_PROGRAM} -DCMAKE_LIBRARY_OUTPUT_DIRECTORY=${CMAKE_LIBRARY_OUTPUT_DIRECTORY}
    INSTALL_COMMAND "" BUILD_BYPRODUCTS "${CMAKE_LIBRARY_OUTPUT_DIRECTORY}/libpdfanimado_voz_rapida.so")
  add_dependencies(pdfanimado_voz voz_rapida)
endif()
