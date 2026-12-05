const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");

const statusText = document.getElementById("status");
const messageText = document.getElementById("message");
const levelBar = document.getElementById("levelBar");
const levelValue = document.getElementById("levelValue");

let audioContext = null;
let analyser = null;
let microphone = null;
let mediaStream = null;
let animationId = null;

async function startMicrophone() {
  try {
    console.clear();
    console.log("Requesting microphone access...");

    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    console.log("Microphone access granted.");
    console.log("Audio tracks:", mediaStream.getAudioTracks());

    audioContext = new AudioContext();

    // Explicitly resume the audio context
    await audioContext.resume();

    console.log("Audio context state:", audioContext.state);
    console.log("Sample rate:", audioContext.sampleRate);

    analyser = audioContext.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0;

    microphone = audioContext.createMediaStreamSource(mediaStream);

    // Connect the microphone to the analyser
    microphone.connect(analyser);

    const buffer = new Float32Array(analyser.fftSize);

    statusText.textContent = "Microphone active";
    messageText.textContent = "Play your guitar or speak near the microphone.";

    startBtn.disabled = true;
    stopBtn.disabled = false;

    function monitorAudio() {
      analyser.getFloatTimeDomainData(buffer);

      let sum = 0;
      let peak = 0;

      for (let i = 0; i < buffer.length; i++) {
        const sample = buffer[i];

        sum += sample * sample;

        peak = Math.max(peak, Math.abs(sample));
      }

      const rms = Math.sqrt(sum / buffer.length);

      // Convert RMS to decibels
      const db = rms > 0 ? 20 * Math.log10(rms) : -Infinity;

      // Display an easier-to-read relative meter
      const percentage = Math.min(Math.max(rms * 1000, 0), 100);

      levelBar.style.width = percentage + "%";
      levelValue.textContent = `${percentage.toFixed(2)}% | ${db.toFixed(1)} dB`;

      // Diagnostic output
      console.log(
        "RMS:",
        rms.toFixed(5),
        "Peak:",
        peak.toFixed(5),
        "dB:",
        db.toFixed(2),
      );

      animationId = requestAnimationFrame(monitorAudio);
    }

    monitorAudio();
  } catch (error) {
    console.error("Microphone error:", error);

    statusText.textContent = "Microphone error";
    messageText.textContent = error.name + ": " + error.message;
  }
}

async function stopMicrophone() {
  if (animationId !== null) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }

  if (mediaStream) {
    mediaStream.getTracks().forEach((track) => track.stop());
    mediaStream = null;
  }

  if (microphone) {
    microphone.disconnect();
    microphone = null;
  }

  if (audioContext) {
    await audioContext.close();
    audioContext = null;
  }

  analyser = null;

  levelBar.style.width = "0%";
  levelValue.textContent = "0%";

  statusText.textContent = "Microphone stopped";
  messageText.textContent = "Press Start Microphone to begin.";

  startBtn.disabled = false;
  stopBtn.disabled = true;
}

startBtn.addEventListener("click", startMicrophone);
stopBtn.addEventListener("click", stopMicrophone);
