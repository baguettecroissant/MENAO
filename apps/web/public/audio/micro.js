// Son du micro, rendu par paquets de 40 ms environ à l'écoute en direct de l'assistante (F-495).
const SIZE = 2048;
class Micro extends AudioWorkletProcessor {
  constructor() {
    super();
    this.held = new Float32Array(SIZE);
    this.at = 0;
  }
  process([input]) {
    const samples = input[0];
    if (!samples) return true;
    for (let i = 0; i < samples.length; i++) {
      this.held[this.at++] = samples[i];
      if (this.at === SIZE) {
        this.port.postMessage(this.held.slice());
        this.at = 0;
      }
    }
    return true;
  }
}
registerProcessor("micro", Micro);
