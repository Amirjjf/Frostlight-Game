const FFT_SIZE = 2048;
const db = (value: number) => 20 * Math.log10(Math.max(value, 1e-12));

function fft(real: Float64Array, imaginary: Float64Array) {
  const size = real.length;
  for (let i = 1, reversed = 0; i < size; i++) {
    let bit = size >> 1;
    while (reversed & bit) {
      reversed ^= bit;
      bit >>= 1;
    }
    reversed ^= bit;
    if (i < reversed) {
      const sample = real[i];
      real[i] = real[reversed];
      real[reversed] = sample;
    }
  }
  for (let block = 2; block <= size; block *= 2) {
    const half = block / 2;
    for (let i = 0; i < half; i++) {
      const angle = -2 * Math.PI * i / block;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (let left = i; left < size; left += block) {
        const right = left + half;
        const re = cos * real[right] - sin * imaginary[right];
        const im = cos * imaginary[right] + sin * real[right];
        real[right] = real[left] - re;
        imaginary[right] = imaginary[left] - im;
        real[left] += re;
        imaginary[left] += im;
      }
    }
  }
}

function spectrum(channels: Float32Array[], rate: number) {
  const real = new Float64Array(FFT_SIZE);
  const imaginary = new Float64Array(FFT_SIZE);
  const hann = Float64Array.from(real, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (FFT_SIZE - 1)));
  let energy = 0;
  let high = 0;
  let weightedHz = 0;
  for (let at = 0; at < channels[0].length; at += FFT_SIZE / 2) {
    imaginary.fill(0);
    for (let i = 0; i < FFT_SIZE; i++) {
      real[i] = ((channels[0][at + i] ?? 0) + (channels[1][at + i] ?? 0)) * hann[i] * 0.5;
    }
    fft(real, imaginary);
    for (let i = 1; i < FFT_SIZE / 2; i++) {
      const power = real[i] ** 2 + imaginary[i] ** 2;
      const hz = rate * i / FFT_SIZE;
      energy += power;
      if (hz >= 4000) high += power;
      weightedHz += power * hz;
    }
  }
  return { centroidHz: weightedHz / energy, above4kPercent: 100 * high / energy };
}

export function measure(buffer: AudioBuffer) {
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const edgeLength = Math.floor(buffer.sampleRate * 0.005);
  const rmsLength = Math.floor(buffer.sampleRate * 0.08);
  let peak = 0;
  let edge = 0;
  let edgeJump = 0;
  let dc = 0;
  let loudest = 0;
  for (const data of channels) {
    let sum = 0;
    let rolling = 0;
    for (let i = 0; i < data.length; i++) {
      const sample = data[i];
      peak = Math.max(peak, Math.abs(sample));
      sum += sample;
      rolling += sample * sample;
      if (i >= rmsLength) rolling -= data[i - rmsLength] ** 2;
      loudest = Math.max(loudest, rolling);
      if (i < edgeLength || i >= data.length - edgeLength) {
        edge = Math.max(edge, Math.abs(sample));
        edgeJump = Math.max(edgeJump, Math.abs(sample - (data[i - 1] ?? 0)));
      }
    }
    edgeJump = Math.max(edgeJump, Math.abs(data[data.length - 1]));
    dc = Math.max(dc, Math.abs(sum / data.length));
  }
  return {
    peakDbfs: db(peak), activeRmsDbfs: db(Math.sqrt(loudest / rmsLength)), dc,
    edgeDbfs: db(edge), edgeJumpDbfs: db(edgeJump),
    ...spectrum(channels, buffer.sampleRate),
  };
}

export function wav(buffer: AudioBuffer): string {
  const sampleBytes = buffer.length * 4;
  const bytes = new Uint8Array(44 + sampleBytes);
  const header = new DataView(bytes.buffer);
  const name = (at: number, tag: string) => {
    for (let i = 0; i < tag.length; i++) bytes[at + i] = tag.charCodeAt(i);
  };
  name(0, 'RIFF');
  header.setUint32(4, 36 + sampleBytes, true);
  name(8, 'WAVEfmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 2, true);
  header.setUint32(24, buffer.sampleRate, true);
  header.setUint32(28, buffer.sampleRate * 4, true);
  header.setUint16(32, 4, true);
  header.setUint16(34, 16, true);
  name(36, 'data');
  header.setUint32(40, sampleBytes, true);
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
  for (let i = 0; i < buffer.length; i++) {
    for (let channel = 0; channel < channels.length; channel++) {
      const value = Math.min(1, Math.max(-1, channels[channel][i]));
      header.setInt16(44 + i * 4 + channel * 2, Math.round(value * 32767), true);
    }
  }
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 16384) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
  }
  return btoa(binary);
}
