import { findCodes, type Pixels } from './find';

self.onmessage = (e: MessageEvent<{ picture: Pixels; parts: boolean }>) => {
  self.postMessage(findCodes(e.data.picture, e.data.parts));
};
