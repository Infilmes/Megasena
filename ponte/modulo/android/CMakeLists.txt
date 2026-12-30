cmake_minimum_required(VERSION 3.22)
project(pdfanimado_voz LANGUAGES C CXX)
set(ZONOS_DIR "${CMAKE_CURRENT_LIST_DIR}/../third_party/zonos/servers/ggml" CACHE PATH "servers/ggml do ZONOS3-Mini")
include("${CMAKE_CURRENT_LIST_DIR}/../cpp/motor.cmake")
add_library(pdfanimado_voz SHARED src/main/cpp/jni.cpp)
target_link_libraries(pdfanimado_voz PRIVATE pdfanimado_voz_motor android log)
# O motor de imagem também leva um ggml: aqui ele fica escondido dentro desta biblioteca, para um não usar o do outro.
target_link_options(pdfanimado_voz PRIVATE -Wl,--exclude-libs,ALL -Wl,--gc-sections -s)
