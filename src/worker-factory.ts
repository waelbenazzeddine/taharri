import CalculationWorker from "./calculation-worker?worker&inline";

export function createCalculationWorker(): Worker {
  return new CalculationWorker();
}
