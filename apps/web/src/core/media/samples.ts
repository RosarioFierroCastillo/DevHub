import { AudioSample, AudioSampleSource, BufferTarget, CanvasSource, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, Output, QUALITY_MEDIUM, WebMOutputFormat } from 'mediabunny';
import { wavWriter } from './writers';

/** A short made-up tune, so samples are easy to tell apart by ear */
function tune(notes: number[], rate: number): Float32Array {
  const each = Math.round(rate * 0.4);
  return Float32Array.from({ length: each * notes.length }, (_, i) => {
    const t = (i % each) / rate;
    return 0.35 * Math.sin(2 * Math.PI * notes[Math.floor(i / each)]! * t) * Math.min(1, t * 60) * Math.exp(-t * 4);
  });
}

export async function sampleAudios(): Promise<File[]> {
  const make = async (name: string, notes: number[], rate: number) => {
    const w = wavWriter(rate, 1, 16);
    await w.write([tune(notes, rate)]);
    return new File([await w.finish()], name, { type: 'audio/wav' });
  };
  return [await make('entrada.wav', [262, 330, 392, 523], 44100), await make('salida.wav', [523, 392, 330, 262], 22050)];
}

/** Null when the browser cannot create video */
export async function sampleVideo(): Promise<File | null> {
  const video = await getFirstEncodableVideoCodec(['vp8', 'vp9'], { width: 320, height: 180 });
  const audio = await getFirstEncodableAudioCodec(['opus'], { sampleRate: 48000, numberOfChannels: 1 });
  if (!video || !audio) return null;
  const rate = 48000;
  const data = tune([262, 330, 392, 523, 392, 330, 262, 330, 392, 523], rate);
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 180;
  const ctx = canvas.getContext('2d')!;
  const output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() });
  const frames = new CanvasSource(canvas, { codec: video, quality: QUALITY_MEDIUM });
  const sound = new AudioSampleSource({ codec: audio, quality: QUALITY_MEDIUM });
  output.addVideoTrack(frames, { frameRate: 10 });
  output.addAudioTrack(sound);
  await output.start();
  const sample = new AudioSample({ data, format: 'f32', numberOfChannels: 1, sampleRate: rate, timestamp: 0 });
  await sound.add(sample);
  sample.close();
  const count = Math.floor((data.length / rate) * 10);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = `hsl(${(i * 360) / count} 55% 35%)`;
    ctx.fillRect(0, 0, 320, 180);
    ctx.fillStyle = 'white';
    ctx.fillRect(20, 140, (280 * (i + 1)) / count, 10);
    await frames.add(i / 10, 0.1);
  }
  await output.finalize();
  return new File([output.target.buffer!], 'video-ejemplo.webm', { type: 'video/webm' });
}
