function detectPitch(buffer, sampleRate) {
  const size = buffer.length;

  // Step 1: Check whether there is enough audio signal
  let sum = 0;

  for (let i = 0; i < size; i++) {
    sum += buffer[i] * buffer[i];
  }

  const rms = Math.sqrt(sum / size);

  if (rms < 0.003) {
    return null;
  }

  // Step 2: Define the guitar frequency range
  const minFrequency = 70;
  const maxFrequency = 1400;

  const minLag = Math.floor(sampleRate / maxFrequency);
  const maxLag = Math.min(
    Math.ceil(sampleRate / minFrequency),
    Math.floor(size / 2),
  );

  // Step 3: Calculate normalized autocorrelation
  const correlations = new Float32Array(maxLag + 1);

  for (let lag = minLag; lag <= maxLag; lag++) {
    let cross = 0;
    let energyA = 0;
    let energyB = 0;

    // Use every second sample to reduce computation
    for (let i = 0; i < size - lag; i += 2) {
      const a = buffer[i];
      const b = buffer[i + lag];

      cross += a * b;
      energyA += a * a;
      energyB += b * b;
    }

    const denominator = Math.sqrt(energyA * energyB);

    correlations[lag] = denominator > 0 ? cross / denominator : 0;
  }

  // Step 4: Find the lag with the strongest correlation
  let bestLag = -1;
  let bestCorrelation = -1;

  for (let lag = minLag; lag <= maxLag; lag++) {
    if (correlations[lag] > bestCorrelation) {
      bestCorrelation = correlations[lag];
      bestLag = lag;
    }
  }

  // Reject unreliable detections
  if (bestLag < 0 || bestCorrelation < 0.75) {
    return null;
  }

  // Step 5: Refine the lag using parabolic interpolation
  const left = correlations[bestLag - 1];
  const center = correlations[bestLag];
  const right = correlations[bestLag + 1];

  const denominator = left - 2 * center + right;

  let correction = 0;

  if (Math.abs(denominator) > 0.000001) {
    correction = (0.5 * (left - right)) / denominator;
  }

  const refinedLag = bestLag + correction;

  // Step 6: Convert period into frequency
  const frequency = sampleRate / refinedLag;

  return {
    frequency: frequency,
    confidence: bestCorrelation,
    rms: rms,
  };
}

// Convert frequency into a musical note
function frequencyToNote(frequency) {
  const noteNames = [
    "C",
    "C#",
    "D",
    "D#",
    "E",
    "F",
    "F#",
    "G",
    "G#",
    "A",
    "A#",
    "B",
  ];

  // A4 is the standard reference pitch at 440 Hz
  const midiNumber = Math.round(69 + 12 * Math.log2(frequency / 440));

  const noteIndex = ((midiNumber % 12) + 12) % 12;
  const octave = Math.floor(midiNumber / 12) - 1;

  const note = noteNames[noteIndex];

  // Calculate deviation from the nearest equal-tempered note
  const targetFrequency = 440 * Math.pow(2, (midiNumber - 69) / 12);

  const cents = 1200 * Math.log2(frequency / targetFrequency);

  return {
    name: note + octave,
    midi: midiNumber,
    targetFrequency: targetFrequency,
    cents: cents,
  };
}
