import { evaluateRegexSync, type RegexTesterInput } from './engine';

self.onmessage = (event: MessageEvent<RegexTesterInput>) => {
  const result = evaluateRegexSync(event.data);
  self.postMessage(result);
};
