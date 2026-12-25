import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { samplePng } from './binary';
import { cleanBase64, detectFormat } from './base64Text';

describe('cleanBase64', () => {
  it('takes the code out of what people paste', () => {
    for (const [text, body, mime] of [
      ['SG9sYQ==', 'SG9sYQ==', null],
      ['  "SG9sYQ=="\n', 'SG9sYQ==', null],
      ['data:image/png;base64,SG9s', 'SG9s', 'image/png'],
      ['DATA:text/plain;charset=utf-8;base64,SG9s', 'SG9s', 'text/plain'],
      ['data:;base64,SG9s', 'SG9s', null],
      ['<img alt="a" src="data:image/gif;base64,SG9s" width="1">', 'SG9s', 'image/gif'],
      ["background: url('data:image/png;base64,SG9s') no-repeat", 'SG9s', 'image/png'],
      ['"SG9s\\r\\nYQ\\/="', 'SG9sYQ/=', null],
    ] as const) expect(cleanBase64(text), text).toEqual({ body, mime });
  });
  it('leaves what is not a wrapping, so the decoder can explain it', () => {
    expect(cleanBase64('¡Hola!').body).toBe('¡Hola!');
    expect(cleanBase64('').body).toBe('');
    expect(cleanBase64('data:text/plain,hola').body).toBe('data:text/plain,hola');
  });
  it('handles a long code quickly', () => {
    const long = 'QUJD'.repeat(6_000_000);
    expect(cleanBase64(`data:application/pdf;base64,${long}`).body.length).toBe(long.length);
  });
});

describe('detectFormat', () => {
  const text = (s: string) => Uint8Array.from(s.padEnd(80, '\x00'), (c) => c.charCodeAt(0));
  it('recognizes files by their content', () => {
    const packed = (name: string) => zipSync({ '[Content_Types].xml': new Uint8Array(3), [name]: new Uint8Array(3) });
    expect(detectFormat(samplePng())?.mime).toBe('image/png');
    expect([packed('word/document.xml'), packed('xl/workbook.xml'), packed('ppt/presentation.xml'), packed('a.txt')].map((b) => detectFormat(b)?.extension)).toEqual(['docx', 'xlsx', 'pptx', 'zip']);
    expect(['%PDF-1.7', 'ID3', 'RIFF\x01\x01\x01\x01WAVE', 'OggS', '\x00\x00\x00\x18ftypisom', '\x00\x00\x00\x18ftypM4A '].map((s) => detectFormat(text(s))?.extension)).toEqual(['pdf', 'mp3', 'wav', 'ogg', 'mp4', 'm4a']);
  });
  it('does not take text for a file', () => {
    for (const s of ['BM es una sigla', 'Hola', '{"a":1}', '']) expect(detectFormat(new TextEncoder().encode(s)), s).toBeNull();
  });
});
