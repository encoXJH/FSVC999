"""Render one line with an optional local ZipVoice reference. No network I/O."""

import array
from pathlib import Path
import sys
import wave

import sherpa_onnx


def read_reference(path):
    with wave.open(str(path), 'rb') as audio:
        rate = audio.getframerate()
        frames = audio.getnframes()
        if audio.getnchannels() != 1 or audio.getsampwidth() != 2 or not rate <= frames <= 12 * rate:
            raise ValueError('reference_audio_format')
        pcm = array.array('h')
        pcm.frombytes(audio.readframes(frames))
    if sys.byteorder != 'little':
        pcm.byteswap()
    return [sample / 32768 for sample in pcm], rate


def main():
    base, gender, raw, speed = sys.argv[1:]
    if gender not in ('male', 'female'):
        raise ValueError('reference_voice')
    base = Path(base)
    model = base / 'sherpa-onnx-zipvoice-distill-int8-zh-en-emilia'
    config = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
        zipvoice=sherpa_onnx.OfflineTtsZipvoiceModelConfig(
            tokens=str(model / 'tokens.txt'),
            encoder=str(model / 'encoder.int8.onnx'),
            decoder=str(model / 'decoder.int8.onnx'),
            lexicon=str(model / 'lexicon.txt'),
            data_dir=str(model / 'espeak-ng-data'),
            vocoder=str(model / 'vocos_24khz.onnx'),
        ),
        num_threads=3,
        provider='cpu',
    ))
    if not config.validate():
        raise ValueError('reference_model_config')
    engine = sherpa_onnx.OfflineTts(config)
    generation = sherpa_onnx.GenerationConfig()
    generation.reference_audio, generation.reference_sample_rate = read_reference(base / f'{gender}.wav')
    generation.reference_text = (base / f'{gender}.txt').read_text(encoding='utf-8-sig').strip()
    if not generation.reference_text:
        raise ValueError('reference_text_empty')
    generation.speed = float(speed)
    generation.num_steps = 4
    text = sys.stdin.buffer.read().decode('utf-8').strip()
    output = engine.generate(text, generation)
    if not len(output.samples) or not sherpa_onnx.write_wave(raw, output.samples, output.sample_rate):
        raise ValueError('reference_synthesis_empty')


if __name__ == '__main__':
    main()
