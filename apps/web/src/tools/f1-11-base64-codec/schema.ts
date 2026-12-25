import { LIMITS } from '@/core/limits';

export type Base64Direction = 'encode' | 'decode';
export type Base64Variant = 'standard' | 'url-safe';
export type Base64DecodeTarget = 'auto' | 'utf8' | 'binary';

export interface Base64CodecOptions {
  direction: Base64Direction;
  variant: Base64Variant;
  /** Emit '=' padding characters when encoding (default true). Optional on decode. */
  padding: boolean;
  /** Wrap encoded standard Base64 lines at 76 chars per RFC 2045 (default false). */
  lineWrap76: boolean;
  /** Encode as a `data:` URI, ready for HTML or CSS. Only for the standard variant (default false). */
  dataUri: boolean;
  /** Target representation when decoding Base64 input (default 'utf8'). 'auto' decides by the content. */
  decodeTarget: Base64DecodeTarget;
  /** Suggested filename when downloading decoded binary payload. */
  outputFileName: string;
  /** Suggested MIME type when downloading decoded binary payload. */
  outputMimeType: string;
}

export const DEFAULT_BASE64_OPTIONS: Base64CodecOptions = {
  direction: 'encode',
  variant: 'standard',
  padding: true,
  lineWrap76: false,
  dataUri: false,
  decodeTarget: 'utf8',
  outputFileName: 'decoded.bin',
  outputMimeType: 'application/octet-stream',
};

export const BASE64_LIMITS = {
  MAX_TEXT_BYTES: LIMITS.MAX_TEXT_BYTES,
  MAX_FILE_BYTES: LIMITS.MAX_FILE_BYTES,
  /** Maximum raw Base64 text length accepted for a 25 MiB binary file including line breaks */
  MAX_BINARY_BASE64_CHARS: Math.ceil(LIMITS.MAX_FILE_BYTES / 3) * 4 + 1024 * 1024,
} as const;

export type Base64InputPayload =
  | {
      kind: 'text';
      text: string;
    }
  | {
      kind: 'bytes';
      bytes: Uint8Array;
      fileName?: string;
      mimeType?: string;
    };

export interface Base64CodecOutput {
  direction: Base64Direction;
  variant: Base64Variant;
  /** Text representation: Base64 string when encoding; decoded UTF-8 string (or null if non-UTF8 binary) when decoding. */
  textOutput: string | null;
  /** The decoded content is offered as a file instead of as text */
  isFile: boolean;
  /** Raw decoded or source bytes. */
  bytes: Uint8Array;
  isUtf8Valid: boolean;
  hexPreview: string;
  inputByteLength: number;
  outputByteLength: number;
  suggestedFileName: string;
  suggestedMimeType: string;
}

export interface Base64ErrorDetails {
  offset?: number;
  character?: string;
  hintVariant?: Base64Variant;
  bytes?: Uint8Array;
  byteLength?: number;
  maxBytes?: number;
  hexPreview?: string;
}
