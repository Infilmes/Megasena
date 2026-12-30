cmake_minimum_required(VERSION 3.22)
project(pdfanimado_legenda LANGUAGES C CXX)
set(FALA_DIR "${CMAKE_CURRENT_LIST_DIR}/../third_party/whisper" CACHE PATH "raiz do whisper.cpp")
include("${CMAKE_CURRENT_LIST_DIR}/../cpp/motor.cmake")
set(LEG_NOME pdfanimado_legenda CACHE STRING "nome da biblioteca")
add_library(${LEG_NOME} SHARED src/main/cpp/jni.cpp)
target_link_libraries(${LEG_NOME} PRIVATE pdfanimado_legenda_motor android log)
# O motor de imagem também leva um ggml: aqui ele fica escondido dentro desta biblioteca, para um não usar o do outro.
target_link_options(${LEG_NOME} PRIVATE -Wl,--exclude-libs,ALL -Wl,--gc-sections -s)
# arm64: segunda versão com dotprod+fp16, compilada à parte porque leva o próprio ggml; o Kotlin escolhe pelo processador.
if(ANDROID_ABI STREQUAL "arm64-v8a" AND LEG_NOME STREQUAL "pdfanimado_legenda")
  include(ExternalProject)
  ExternalProject_Add(legenda_rapida SOURCE_DIR "${CMAKE_CURRENT_LIST_DIR}" BINARY_DIR "${CMAKE_BINARY_DIR}/rapida"
    CMAKE_ARGS -DLEG_NOME=pdfanimado_legenda_rapida -DGGML_CPU_ARM_ARCH=armv8.2-a+dotprod+fp16 -DFALA_DIR=${FALA_DIR}
      -DCMAKE_TOOLCHAIN_FILE=${CMAKE_TOOLCHAIN_FILE} -DANDROID_ABI=${ANDROID_ABI} -DANDROID_PLATFORM=${ANDROID_PLATFORM} -DANDROID_STL=${ANDROID_STL}
      -DCMAKE_BUILD_TYPE=Release -DCMAKE_MAKE_PROGRAM=${CMAKE_MAKE_PROGRAM} -DCMAKE_LIBRARY_OUTPUT_DIRECTORY=${CMAKE_LIBRARY_OUTPUT_DIRECTORY}
    INSTALL_COMMAND "" BUILD_BYPRODUCTS "${CMAKE_LIBRARY_OUTPUT_DIRECTORY}/libpdfanimado_legenda_rapida.so")
  add_dependencies(pdfanimado_legenda legenda_rapida)
endif()
