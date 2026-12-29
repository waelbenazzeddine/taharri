import CalculationWorker from "./calculation-worker?worker";

export function createCalculationWorker(): Worker {
  return new CalculationWorker();
}
