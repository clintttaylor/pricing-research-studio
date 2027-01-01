import { analyzeCalculatorText } from "./analyze";

export type CalculatorWorkerRequest = { text: string };
export type CalculatorWorkerResponse = ReturnType<typeof analyzeCalculatorText>;

self.onmessage = (event: MessageEvent<CalculatorWorkerRequest>) => {
  const result = analyzeCalculatorText(event.data.text);
  (self as unknown as Worker).postMessage(result);
};
