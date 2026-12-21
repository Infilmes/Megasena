// Narrow compatibility adapter for the synchronous actor closure; based on expo/expo#52754.
import {readFileSync,writeFileSync} from 'node:fs';
const path='node_modules/expo-modules-jsi/apple/Sources/ExpoModulesJSI/Runtime/Values/JavaScriptObject.swift';
let s=readFileSync(path,'utf8');
const start=s.lastIndexOf('private func withEncodedValue(');
if(start<0)throw Error('Expected upstream function absent');
const before=s.slice(0,start);let body=s.slice(start);
if(body.includes('let slotAddress = UInt(bitPattern: slot)')){console.log('Compatibility patch already applied');process.exit(0)}
const old='nonisolated(unsafe) let slot = buffer.baseAddress!';
const anchor='try JavaScriptActor.assumeIsolated {\n        try encode(JavaScriptValue.Slot(slot), runtime)';
if(!body.includes(old)||!body.includes(anchor))throw Error('Upstream source changed; refusing unsafe blind edit');
body=body.replace(old,'let slot = buffer.baseAddress!\n    let slotAddress = UInt(bitPattern: slot)').replace(anchor,'try JavaScriptActor.assumeIsolated {\n        let slot = UnsafeMutablePointer<facebook.jsi.Value>(bitPattern: slotAddress)!\n        try encode(JavaScriptValue.Slot(slot), runtime)');
writeFileSync(path,before+body);
console.log('Applied exact synchronous pointer compatibility patch; allocation and destruction unchanged.');
