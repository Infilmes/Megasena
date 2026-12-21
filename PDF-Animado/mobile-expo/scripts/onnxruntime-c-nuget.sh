#!/bin/bash
# download.onnxruntime.ai está fora do ar (certificado *.azureedge.net; microsoft/onnxruntime#34408).
# Monta o pod onnxruntime-c 1.24.3 (mesma versão do onnxruntime-react-native) a partir do pacote
# oficial da Microsoft no NuGet, conferindo o SHA-512 publicado pelo próprio NuGet.
set -euo pipefail
IOS="$1"; V=1.24.3; D="$IOS/ort-c"; T=$(mktemp -d); rm -rf "$D"
curl -fsSL -o "$T/ort.nupkg" "https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/$V/microsoft.ml.onnxruntime.$V.nupkg"
esperado=$(curl -fsSL "https://api.nuget.org/v3/registration5-gz-semver2/microsoft.ml.onnxruntime/$V.json" --compressed | python3 -c 'import json,sys,urllib.request;c=json.load(sys.stdin)["catalogEntry"];c=json.load(urllib.request.urlopen(c)) if isinstance(c,str) else c;print(c["packageHash"])')
obtido=$(openssl dgst -sha512 -binary "$T/ort.nupkg" | base64)
echo "NuGet SHA-512 esperado $esperado / obtido $obtido"
test "$esperado" = "$obtido"
mkdir -p "$D/Headers"; (cd "$T" && unzip -oq ort.nupkg 'runtimes/ios/native/*'; unzip -oq ort.nupkg 'LICENSE*' 'ThirdPartyNotices*' || true)
unzip -q "$T/runtimes/ios/native/onnxruntime.xcframework.zip" -d "$D"
unzip -l "$T/ort.nupkg" | grep -i -E "ios|licen|notice" || true
find "$D" -maxdepth 4 | head -40
test -d "$D/onnxruntime.xcframework"
h=$(find "$D/onnxruntime.xcframework" -path '*ios-arm64/*' -type d -name Headers | head -1)
cp "$h"/*.h "$D/Headers/"
cp "$T"/LICENSE* "$D/LICENSE" 2>/dev/null || true
cat > "$D/onnxruntime-c.podspec" <<POD
Pod::Spec.new do |s|
  s.name = 'onnxruntime-c'; s.version = '$V'; s.summary = 'ONNX Runtime C/C++ (NuGet Microsoft.ML.OnnxRuntime $V)'
  s.homepage = 'https://github.com/microsoft/onnxruntime'; s.license = { :type => 'MIT' }; s.authors = { 'ONNX Runtime' => 'onnxruntime@microsoft.com' }
  s.source = { :http => 'file:///dev/null' }
  s.platforms = { :ios => '15.1' }
  s.vendored_frameworks = 'onnxruntime.xcframework'
  s.static_framework = true
  s.weak_framework = ['CoreML']
  s.source_files = 'Headers/*.h'
  s.preserve_paths = ['LICENSE']
  s.library = 'c++'
  s.pod_target_xcconfig = { 'OTHER_CPLUSPLUSFLAGS' => '-fvisibility=hidden -fvisibility-inlines-hidden' }
end
POD
python3 - "$IOS/Podfile" <<'PY'
import re,sys
p=sys.argv[1]; s=open(p).read()
if "pod 'onnxruntime-c'" not in s:
    s,n=re.subn(r"^([ \t]*)use_expo_modules!.*$", lambda m: m.group(0)+"\n"+m.group(1)+"pod 'onnxruntime-c', :path => './ort-c'", s, count=1, flags=re.M)
    assert n==1, 'use_expo_modules! not found'
    open(p,'w').write(s)
PY
grep -n "onnxruntime-c\|use_expo_modules" "$IOS/Podfile"
ls "$D" "$D/Headers" | head -30
