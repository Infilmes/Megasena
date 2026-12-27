#!/usr/bin/env bash
# Compila PdfAnimadoTvModule.kt contra stubs mínimos do Android/Expo e roda harness.kt na JVM:
# http() (GET/POST, chunked, recusa fora da rede local) e o servidor do arquivo (200, Range 206, 416, 404).
# Não substitui o Gradle do Android nem o teste com TV real. Uso: bash rodar.sh [pasta do Kotlin do Gradle]
set -e; aqui="$(cd "$(dirname "$0")" && pwd)"; L="${1:-/opt/gradle-8.14.3/lib}"; out="$(mktemp -d)"
CP="$L/kotlin-compiler-embeddable-2.0.21.jar:$L/kotlin-stdlib-2.0.21.jar:$L/kotlin-script-runtime-2.0.21.jar:$L/kotlin-reflect-2.0.21.jar:$L/kotlinx-coroutines-core-jvm-1.6.4.jar:$L/annotations-24.0.1.jar:$(ls $L/trove4j*.jar)"
java -cp "$CP" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect -cp "$L/kotlin-stdlib-2.0.21.jar" -d "$out" "$aqui"/stubs*.kt "$aqui/harness.kt" "$aqui/../android/src/main/java/expo/modules/pdfanimadotv/PdfAnimadoTvModule.kt"
java -cp "$out:$L/kotlin-stdlib-2.0.21.jar" HarnessKt
