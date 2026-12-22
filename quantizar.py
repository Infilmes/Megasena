from onnxruntime.quantization import quantize_dynamic, QuantType
for n in ['encoder_model', 'decoder_model']:
    quantize_dynamic(f'grande-fp32/{n}.onnx', f'grande/{n}_quantized.onnx', weight_type=QuantType.QInt8)
