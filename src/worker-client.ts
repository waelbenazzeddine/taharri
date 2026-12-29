import CalculationWorker from "./calculation-worker?worker&inline";
import type { WorkerReply, WorkerRequest } from "./calculation-worker";
import type { FxDataset, MetalDataset } from "./market";
import type { Save } from "./schema";
import type { Language } from "./i18n";

export class WorkerClient {
  private instance: Worker | undefined;
  private busy = false;
  private nextId = 0;
  private activeId = 0;
  private sentDatasetVersion: string | undefined;
  private sentMetalsVersion: string | null | undefined;
  private sentExchangeVersion: string | null | undefined;

  isBusy() {
    return this.busy;
  }

  cancel() {
    this.activeId = ++this.nextId;
    if (this.busy && this.instance) {
      this.reset();
    }
  }

  reset() {
    this.instance?.terminate();
    this.instance = undefined;
    this.busy = false;
    this.sentDatasetVersion = undefined;
    this.sentMetalsVersion = undefined;
    this.sentExchangeVersion = undefined;
  }

  run(
    params: {
      model: Save;
      dataset: FxDataset;
      metals?: MetalDataset;
      exchange?: FxDataset;
      mode: "advanced" | "assisted";
      language: Language;
    },
    onReply: (reply: WorkerReply) => void,
    workerErrorText: string,
  ) {
    if (this.busy) this.reset();
    const id = ++this.nextId;
    this.activeId = id;
    if (!this.instance) this.instance = new CalculationWorker();
    const worker = this.instance;
    this.busy = true;

    const finish = (reply: WorkerReply) => {
      if (reply.id !== this.activeId) return;
      this.busy = false;
      onReply(reply);
    };
    worker.onmessage = (event: MessageEvent<WorkerReply>) => finish(event.data);
    worker.onerror = () => {
      this.reset();
      finish({ id, error: workerErrorText });
    };

    const payload: WorkerRequest = {
      id,
      model: params.model,
      mode: params.mode,
      language: params.language,
    };
    if (this.sentDatasetVersion !== params.dataset.metadata.version) {
      payload.dataset = params.dataset;
      this.sentDatasetVersion = params.dataset.metadata.version;
    }
    const metalsVersion = params.metals?.version ?? null;
    if (this.sentMetalsVersion !== metalsVersion) {
      payload.metals = params.metals ?? null;
      this.sentMetalsVersion = metalsVersion;
    }
    const exchangeVersion = params.exchange?.metadata.version ?? null;
    if (this.sentExchangeVersion !== exchangeVersion) {
      payload.exchange = params.exchange ?? null;
      this.sentExchangeVersion = exchangeVersion;
    }
    worker.postMessage(payload);
  }
}
