import {
  ALL_FORMATS, AudioSample, AudioSampleSink, AudioSampleSource, BlobSource, BufferTarget, canEncodeAudio,
  EncodedAudioPacketSource, EncodedPacketSink, Input, Mp4OutputFormat, Output, Quality,
  type AudioCodec, type InputAudioTrack,
} from 'mediabunny';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { formatBytes } from '@/core/limits';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { mixChannels, Resampler } from './resampler';
import { AUDIO_MIME, flacWriter, mp3Writer, wavWriter, type AudioFormat, type PcmWriter } from './writers';

/** Files are read in pieces, so they may be far larger than other tools allow */
export const MAX_MEDIA_BYTES = 4 * 1024 ** 3;
const MAX_OUTPUT_BYTES = 1024 ** 3;

export interface AudioInfo {
  input: Input<BlobSource>;
  track: InputAudioTrack;
  name: string;
  codec: AudioCodec | null;
  rate: number;
  channels: number;
  /** Seconds, counted from the start of the file */
  duration: number;
  /** Some files (.ts) start their clock above zero; players hide that, so times here do too */
  origin: number;
  decodable: boolean;
  /** Bits worth keeping when the result is lossless */
  bits: 16 | 24;
  /** Files with the same key can be joined without decoding. Null when that is not possible. */
  copyKey: string | null;
}

export interface Segment {
  source: AudioInfo;
  start?: number;
  end?: number;
}

export interface JoinOptions {
  format: AudioFormat;
  kbps: number;
  /** Keep the original compressed audio. Requires matching copyKey values and a format that holds the codec. */
  copy: boolean;
  signal: AbortSignal;
  onProgress: (fraction: number) => void;
  tr: Tr;
}

export interface AudioResult {
  blob: Blob;
  duration: number;
  format: AudioFormat;
}

const LOSSLESS = /^(flac|pcm-)/;

export async function openAudio(file: File, tr: Tr = ES): Promise<ToolResult<AudioInfo>> {
  const name = file.name;
  if (file.size > MAX_MEDIA_BYTES) return fail('SIZE', tr(`'${name}' supera ${formatBytes(MAX_MEDIA_BYTES)}.`, `'${name}' exceeds ${formatBytes(MAX_MEDIA_BYTES)}.`));
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const reject = (code: string, es: string, en: string) => {
    input.dispose();
    return fail<AudioInfo>(code, tr(es, en));
  };
  try {
    if (!(await input.canRead())) {
      return reject('TYPE', `No se reconoce el formato de '${name}'. Funcionan MP4, MOV, MKV, WebM, MP3, M4A, WAV, OGG y FLAC. AVI, WMV y WMA no son compatibles.`, `The format of '${name}' is not recognized. MP4, MOV, MKV, WebM, MP3, M4A, WAV, OGG and FLAC work. AVI, WMV and WMA are not supported.`);
    }
    const track = await input.getPrimaryAudioTrack();
    if (!track) return reject('NO_AUDIO', `'${name}' no tiene audio.`, `'${name}' has no audio.`);
    const codec = await track.getCodec();
    let rate = await track.getSampleRate();
    let channels = await track.getNumberOfChannels();
    const config = await track.getDecoderConfig();
    const decodable = await track.canDecode();
    const origin = Math.max(0, await input.getFirstTimestamp());
    const duration = (await track.computeDuration()) - origin;
    if (!(duration > 0)) return reject('EMPTY', `'${name}' no contiene audio.`, `'${name}' contains no audio.`);
    let bits: 16 | 24 = 16;
    const description = config?.description ? [...new Uint8Array(ArrayBuffer.isView(config.description) ? config.description.buffer.slice(config.description.byteOffset, config.description.byteOffset + config.description.byteLength) : config.description)].join('.') : '';
    const copyKey = codec === 'mp3' || codec === 'aac' ? [codec, rate, channels, description].join('|') : null;
    if (decodable) {
      // Headers can understate what the decoder really produces (HE-AAC), so the first sample decides
      const first = await new AudioSampleSink(track).getSample(await track.getFirstTimestamp());
      if (first) {
        rate = first.sampleRate;
        channels = first.numberOfChannels;
        if (codec && LOSSLESS.test(codec) && !/^(u8|s16)/.test(first.format)) bits = 24;
        first.close();
      }
    } else if (!copyKey) {
      return reject('CODEC', `Tu navegador no puede leer el audio de '${name}'${codec ? ` (${codec})` : ''}.`, `Your browser cannot read the audio in '${name}'${codec ? ` (${codec})` : ''}.`);
    }
    return ok({ input, track, name, codec, rate, channels, duration, origin, decodable, bits, copyKey });
  } catch {
    return reject('DAMAGED', `'${name}' está dañado o usa un formato no compatible.`, `'${name}' is damaged or uses an unsupported format.`);
  }
}

export const copyFormat = (codec: AudioCodec | null): AudioFormat | null => (codec === 'mp3' ? 'mp3' : codec === 'aac' ? 'm4a' : null);

/** The format every file already shares, or null when they must be converted */
export function sharedFormat(sources: AudioInfo[]): AudioFormat | null {
  const first = sources[0];
  if (!first?.copyKey || sources.some((s) => s.copyKey !== first.copyKey)) return null;
  return copyFormat(first.codec);
}

/** MP3 and AAC only exist at a few sample rates */
export function outputRate(rate: number, format: AudioFormat): number {
  if (format === 'wav' || format === 'flac') return rate;
  if (rate === 44100 || rate === 48000 || (rate === 32000 && format === 'mp3')) return rate;
  return rate % 11025 === 0 ? 44100 : 48000;
}

const range = (s: Segment): [number, number] => [Math.max(0, s.start ?? 0), Math.min(s.source.duration, s.end ?? Infinity)];

/** Lets the page repaint and react to Cancel during long work */
function pacer(signal: AbortSignal) {
  // Not setTimeout: browsers slow it down to once per second when the tab is in the background
  const { port1, port2 } = new MessageChannel();
  let last = performance.now();
  return async () => {
    if (performance.now() - last > 40) {
      await new Promise((resolve) => {
        port1.onmessage = resolve;
        port2.postMessage(null);
      });
      last = performance.now();
    }
    signal.throwIfAborted();
  };
}

async function copyPackets(segments: Segment[], format: AudioFormat, total: number, o: JoinOptions): Promise<Blob> {
  const pause = pacer(o.signal);
  const parts: Uint8Array[] = [];
  let output: Output<Mp4OutputFormat, BufferTarget> | null = null;
  let source: EncodedAudioPacketSource | null = null;
  if (format === 'm4a') {
    output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    source = new EncodedAudioPacketSource('aac');
    output.addAudioTrack(source);
    await output.start();
  }
  try {
    let done = 0;
    for (const segment of segments) {
      const { origin } = segment.source;
      const [start, end] = range(segment).map((v) => v + origin) as [number, number];
      const sink = new EncodedPacketSink(segment.source.track);
      const first = (await sink.getPacket(start)) ?? (await sink.getFirstPacket());
      if (!first) continue;
      const config = await segment.source.track.getDecoderConfig();
      for await (const packet of sink.packets(first)) {
        if (packet.timestamp >= end) break;
        const at = done + Math.max(0, packet.timestamp - first.timestamp);
        if (source) await source.add(packet.clone({ timestamp: at }), config ? { decoderConfig: config } : undefined);
        else parts.push(packet.data);
        o.onProgress(Math.min(1, at / total));
        await pause();
      }
      done += end - Math.max(start, first.timestamp);
    }
    if (!output) return new Blob(parts as BlobPart[], { type: AUDIO_MIME[format] });
    await output.finalize();
    return new Blob([output.target.buffer!], { type: AUDIO_MIME[format] });
  } catch (error) {
    if (output && output.state !== 'finalized') await output.cancel();
    throw error;
  }
}

async function aacWriter(rate: number, channels: number, kbps: number, warn: (used: number) => void): Promise<PcmWriter | null> {
  // Each system accepts its own set of bitrates; Windows stops at 192
  const steps = [320, 256, 192, 160, 128, 96].filter((b) => b <= kbps);
  let used = 0;
  for (const b of steps) {
    if (await canEncodeAudio('aac', { sampleRate: rate, numberOfChannels: channels, bitrate: b * 1000 })) {
      used = b;
      break;
    }
  }
  if (!used) return null;
  if (used !== kbps) warn(used);
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const source = new AudioSampleSource({ codec: 'aac', quality: new Quality({ bitrate: used * 1000 }) });
  output.addAudioTrack(source);
  await output.start();
  let frames = 0;
  return {
    async write(planes) {
      const n = planes[0]!.length;
      if (n === 0) return;
      const data = new Float32Array(n * planes.length);
      planes.forEach((p, c) => data.set(p, c * n));
      const sample = new AudioSample({ data, format: 'f32-planar', numberOfChannels: planes.length, sampleRate: rate, timestamp: frames / rate });
      frames += n;
      await source.add(sample);
      sample.close();
    },
    async finish() {
      await output.finalize();
      return new Blob([output.target.buffer!], { type: AUDIO_MIME.m4a });
    },
  };
}

async function convert(segments: Segment[], total: number, o: JoinOptions, warnings: string[]): Promise<Blob | ToolResult<never>> {
  const { format, tr } = o;
  const sources = segments.map((s) => s.source);
  const rate = outputRate(Math.max(...sources.map((s) => s.rate)), format);
  const channels = sources.some((s) => s.channels > 1) ? 2 : 1;
  const bits = sources.some((s) => s.bits === 24) ? 24 : 16;
  if ((format === 'wav' || format === 'flac') && (total * rate * channels * bits) / 8 > MAX_OUTPUT_BYTES) {
    return fail('OUTPUT', tr('El resultado sería demasiado grande para este formato. Elige MP3 o un fragmento más corto.', 'The result would be too large for this format. Choose MP3 or a shorter clip.'));
  }
  let writer: PcmWriter | null;
  if (format === 'wav') writer = wavWriter(rate, channels, bits);
  else if (format === 'flac') writer = flacWriter(rate, channels, bits);
  else if (format === 'mp3') writer = await mp3Writer(rate, channels, o.kbps);
  else writer = await aacWriter(rate, channels, o.kbps, (used) => warnings.push(tr(`Tu equipo crea M4A de hasta ${used} kbps; se usó esa calidad.`, `Your device creates M4A up to ${used} kbps; that quality was used.`)));
  if (!writer) return fail('ENCODER', tr('Tu navegador no puede crear M4A. Elige MP3, WAV o FLAC.', 'Your browser cannot create M4A. Choose MP3, WAV or FLAC.'));
  if (sources.some((s) => s.channels > 2)) warnings.push(tr('El audio envolvente se mezcló en estéreo.', 'Surround audio was mixed down to stereo.'));

  const pause = pacer(o.signal);
  let done = 0;
  for (const segment of segments) {
    const { origin } = segment.source;
    const [start, end] = range(segment).map((v) => v + origin) as [number, number];
    let resamplers: Resampler[] | null = null;
    for await (const sample of new AudioSampleSink(segment.source.track).samples(start, end)) {
      try {
        const from = Math.max(0, Math.round((start - sample.timestamp) * sample.sampleRate));
        const to = Math.min(sample.numberOfFrames, Math.round((end - sample.timestamp) * sample.sampleRate));
        if (to > from) {
          const planes = Array.from({ length: sample.numberOfChannels }, (_, planeIndex) => {
            const plane = new Float32Array(to - from);
            sample.copyTo(plane, { planeIndex, format: 'f32-planar', frameOffset: from, frameCount: to - from });
            return plane;
          });
          const mixed = mixChannels(planes, channels);
          if (sample.sampleRate !== rate) resamplers ??= mixed.map(() => new Resampler(sample.sampleRate, rate));
          await writer.write(resamplers ? mixed.map((p, c) => resamplers![c]!.push(p)) : mixed);
        }
        o.onProgress(Math.min(1, (done + Math.max(0, sample.timestamp - start)) / total));
      } finally {
        sample.close();
      }
      await pause();
    }
    if (resamplers) await writer.write(resamplers.map((r) => r.flush()));
    done += end - start;
  }
  return writer.finish();
}

/** Extracts one clip or joins several, in order. Everything happens in the browser. */
export async function joinAudio(segments: Segment[], o: JoinOptions): Promise<ToolResult<AudioResult>> {
  const { tr } = o;
  if (segments.length === 0) return fail('COUNT', tr('Agrega un archivo.', 'Add a file.'));
  if (segments.some((s) => { const [a, b] = range(s); return !(b > a); })) return fail('RANGE', tr('El final debe ser mayor que el inicio.', 'The end must be after the start.'));
  const total = segments.reduce((n, s) => { const [a, b] = range(s); return n + b - a; }, 0);
  const warnings: string[] = [];
  try {
    if (o.copy) {
      const format = sharedFormat(segments.map((s) => s.source));
      if (!format) return fail('COPY', tr('Estos archivos no se pueden unir sin convertirlos.', 'These files cannot be joined without converting them.'));
      return ok({ blob: await copyPackets(segments, format, total, o), duration: total, format });
    }
    const blocked = segments.find((s) => !s.source.decodable);
    if (blocked) return fail('CODEC', tr(`Tu navegador no puede convertir '${blocked.source.name}'.`, `Your browser cannot convert '${blocked.source.name}'.`));
    const result = await convert(segments, total, o, warnings);
    if (!(result instanceof Blob)) return result;
    return ok({ blob: result, duration: total, format: o.format }, warnings);
  } catch (error) {
    if (o.signal.aborted) return fail('CANCELLED', tr('Operación cancelada.', 'Operation cancelled.'));
    if (error instanceof RangeError) return fail('MEMORY', tr('No hay memoria suficiente. Prueba con un fragmento más corto o con MP3.', 'Not enough memory. Try a shorter clip or MP3.'));
    return fail('DAMAGED', tr('No se pudo procesar el audio. El archivo puede estar dañado.', 'The audio could not be processed. The file may be damaged.'));
  }
}

/** "1:02:03.5", "2:03" or "45.2" to seconds; null when it is not a time */
export function parseTime(text: string): number | null {
  const m = /^(?:(?:(\d{1,3}):)?(\d{1,3}):)?(\d{1,5}(?:[.,]\d{1,3})?)$/.exec(text.trim());
  if (!m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3]!.replace(',', '.'));
}

export function formatTime(seconds: number, decimals = 0): string {
  const f = 10 ** decimals;
  const t = Math.round(seconds * f) / f;
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = (t % 60).toFixed(decimals).padStart(decimals ? decimals + 3 : 2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
