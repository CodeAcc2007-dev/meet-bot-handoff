class PcmEncoder extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.channels = options?.processorOptions?.channels === 2 ? 2 : 1;
    this.buffer = new DataView(new ArrayBuffer(3200 * this.channels));
    this.offset = 0;
    this.port.onmessage = ({data}) => {
      if (data !== "flush" || this.done) return;
      this.done = true;
      if (this.offset) {
        const tail = this.buffer.buffer.slice(0,this.offset);
        this.port.postMessage(tail,[tail]);
        this.offset = 0;
      }
      this.port.postMessage("flushed");
    };
  }

  process(inputs) {
    if (this.done) return false;
    // Each input is downmixed independently by Web Audio. Interleave frames
    // even when one source is silent so both clocks advance together.
    const frames = inputs[0]?.[0]?.length || inputs[1]?.[0]?.length || 0;
    for (let i = 0; i < frames; i++) {
      for (let channel = 0; channel < this.channels; channel++) {
        const value = Math.max(-1, Math.min(1, inputs[channel]?.[0]?.[i] ?? 0));
        this.buffer.setInt16(this.offset, value < 0 ? value * 32768 : value * 32767, true);
        this.offset += 2;
      }
      if (this.offset === this.buffer.byteLength) {
        const packet = this.buffer.buffer;
        this.port.postMessage(packet, [packet]);
        this.buffer = new DataView(new ArrayBuffer(3200 * this.channels));
        this.offset = 0;
      }
    }
    return true;
  }
}

registerProcessor("meet-bot-pcm", PcmEncoder);
