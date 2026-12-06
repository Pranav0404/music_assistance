const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");

const statusText = document.getElementById("status");
const messageText = document.getElementById("message");
const levelBar = document.getElementById("levelBar");
const levelValue = document.getElementById("levelValue");

const noteDisplay = document.getElementById("noteDisplay");
const frequencyDisplay = document.getElementById("frequencyDisplay");
const centsDisplay = document.getElementById("centsDisplay");
const confidenceDisplay = document.getElementById("confidenceDisplay");
const noteHistoryElement = document.getElementById("noteHistory");
const historyCountElement = document.getElementById("historyCount");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");

let noteHistory = [];
let currentNote = null;
let lastNoteDetectedAt = 0;

const MAX_HISTORY = 30;
const NOTE_RELEASE_MS = 250;

let audioContext = null;
let analyser = null;
let microphone = null;
let mediaStream = null;
let animationId = null;
let lastAnalysisTime = 0;

function addNoteToHistory(note, frequency) {
  const entry = {
    note: note,
    frequency: frequency,
    time: new Date().toLocaleTimeString(),
  };

  noteHistory.push(entry);

  // Keep only the most recent 30 notes
  if (noteHistory.length > MAX_HISTORY) {
    noteHistory.shift();
  }

  renderNoteHistory();
}

function renderNoteHistory() {
  noteHistoryElement.innerHTML = "";

  historyCountElement.textContent = `Notes detected: ${noteHistory.length}`;

  if (noteHistory.length === 0) {
    noteHistoryElement.innerHTML = "<li>No notes detected yet</li>";

    return;
  }

  // Display newest note first
  const reversedHistory = [...noteHistory].reverse();

  reversedHistory.forEach((entry) => {
    const listItem = document.createElement("li");

    listItem.textContent = `${entry.note} — ${entry.frequency.toFixed(2)} Hz — ${entry.time}`;

    noteHistoryElement.appendChild(listItem);
  });
}

function clearNoteHistory() {
  noteHistory = [];
  currentNote = null;
  lastNoteDetectedAt = 0;

  renderNoteHistory();
}

async function startMicrophone() {
  try {
    console.clear();

    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    audioContext = new AudioContext();
    await audioContext.resume();

    analyser = audioContext.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0;

    microphone = audioContext.createMediaStreamSource(mediaStream);
    microphone.connect(analyser);

    const buffer = new Float32Array(analyser.fftSize);

    statusText.textContent = "Microphone active";
    messageText.textContent = "Play one guitar string at a time.";

    startBtn.disabled = true;
    stopBtn.disabled = false;

    function monitorAudio(timestamp) {
      analyser.getFloatTimeDomainData(buffer);

      // Calculate input level
      let sum = 0;

      for (let i = 0; i < buffer.length; i++) {
        sum += buffer[i] * buffer[i];
      }

      const rms = Math.sqrt(sum / buffer.length);

      const db = rms > 0 ? 20 * Math.log10(rms) : -Infinity;

      const percentage = Math.min(rms * 1000, 100);

      levelBar.style.width = percentage + "%";
      levelValue.textContent = `${percentage.toFixed(2)}% | ${db.toFixed(1)} dBFS`;

      // Analyse pitch approximately every 80 milliseconds
      if (timestamp - lastAnalysisTime >= 80) {
        lastAnalysisTime = timestamp;

        const pitchResult = detectPitch(buffer, audioContext.sampleRate);

        if (pitchResult) {
          const note = frequencyToNote(pitchResult.frequency);

          // Update the last time a valid note was detected
          lastNoteDetectedAt = timestamp;

          // Add a note only when the detected note changes
          if (note.name !== currentNote) {
            currentNote = note.name;

            addNoteToHistory(note.name, pitchResult.frequency);
          }

          noteDisplay.textContent = note.name;

          frequencyDisplay.textContent = pitchResult.frequency.toFixed(2);

          centsDisplay.textContent = `${note.cents >= 0 ? "+" : ""}${note.cents.toFixed(1)} cents`;

          confidenceDisplay.textContent = `${(pitchResult.confidence * 100).toFixed(1)}%`;

          messageText.textContent = "Note detected";
        } else {
          // Don't immediately reset the note.
          // Wait briefly for the string to stop ringing.

          if (timestamp - lastNoteDetectedAt > NOTE_RELEASE_MS) {
            currentNote = null;

            noteDisplay.textContent = "--";
            frequencyDisplay.textContent = "--";
            centsDisplay.textContent = "--";
            confidenceDisplay.textContent = "--";

            messageText.textContent = "Listening for a clear guitar note...";
          }
        }
      }

      animationId = requestAnimationFrame(monitorAudio);
    }

    monitorAudio(performance.now());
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

  noteDisplay.textContent = "--";
  frequencyDisplay.textContent = "--";
  centsDisplay.textContent = "--";
  confidenceDisplay.textContent = "--";

  statusText.textContent = "Microphone stopped";
  messageText.textContent = "Press Start Microphone to begin.";

  startBtn.disabled = false;
  stopBtn.disabled = true;
}

startBtn.addEventListener("click", startMicrophone);
stopBtn.addEventListener("click", stopMicrophone);
clearHistoryBtn.addEventListener("click", clearNoteHistory);
