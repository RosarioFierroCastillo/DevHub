import { strToU8, zipSync } from 'fflate';

const xml = (s: string) => strToU8(`<?xml version="1.0" encoding="UTF-8"?>${s}`);
const p = (s: string) => `<w:p><w:r><w:t xml:space="preserve">${s}</w:t></w:r></w:p>`;
/** Minimal Word file with fictional content */
export const sampleDocx = (paragraphs: string[], extra = ''): Uint8Array => zipSync({ 'word/document.xml': xml(`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.map(p).join('')}${extra}</w:body></w:document>`) });
