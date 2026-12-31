// Turns microphone sound into 16-bit samples, a twentieth of a second at a time.
class Pcm extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = Math.round(sampleRate / 20);
    this.block = new Int16Array(this.size);
    this.at = 0;
  }
  process([[channel]]) {
    if (!channel) return true;
    let loud = 0;
    for (const sample of channel) {
      loud = Math.max(loud, Math.abs(sample));
      this.block[this.at++] = Math.max(-1, Math.min(1, sample)) * 32767;
      if (this.at === this.size) {
        this.port.postMessage({ block: this.block.buffer, loud }, [this.block.buffer]);
        this.block = new Int16Array(this.size);
        this.at = 0;
      }
    }
    return true;
  }
}
registerProcessor("pcm", Pcm);
