// ==========================================
// DOM ELEMENTS
// ==========================================

// Microphone controls
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");

const statusText = document.getElementById("status");
const messageText = document.getElementById("message");
const levelBar = document.getElementById("levelBar");
const levelValue = document.getElementById("levelValue");

// Pitch display
const noteDisplay = document.getElementById("noteDisplay");
const frequencyDisplay = document.getElementById("frequencyDisplay");
const centsDisplay = document.getElementById("centsDisplay");
const confidenceDisplay = document.getElementById("confidenceDisplay");

// Note history
const noteHistoryElement = document.getElementById("noteHistory");
const historyCountElement = document.getElementById("historyCount");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");

// Audio upload controls
const audioFileInput = document.getElementById("audioFile");
const uploadBtn = document.getElementById("uploadBtn");
const selectedFileText = document.getElementById("selectedFile");
const uploadStatus = document.getElementById("uploadStatus");
const uploadProgress = document.getElementById("uploadProgress");
const uploadResult = document.getElementById("uploadResult");

const originalFilename = document.getElementById("originalFilename");
const storedFilename = document.getElementById("storedFilename");
const fileSizeDisplay = document.getElementById("fileSize");
const fileFormatDisplay = document.getElementById("fileFormat");

// ==========================================
// GLOBAL VARIABLES
// ==========================================

// Note history
let noteHistory = [];
let currentNote = null;
let lastNoteDetectedAt = 0;

const MAX_HISTORY = 30;
const NOTE_RELEASE_MS = 250;

// Microphone audio processing
let audioContext = null;
let analyser = null;
let microphone = null;
let mediaStream = null;
let animationId = null;
let lastAnalysisTime = 0;

// Backend configuration
const BACKEND_URL = "http://localhost:8001";
const MAX_FILE_SIZE = 50 * 1024 * 1024;

// ==========================================
// AUDIO FILE UPLOAD
// ==========================================

// Display the selected filename
audioFileInput.addEventListener("change", () => {
  const file = audioFileInput.files[0];

  uploadResult.classList.add("hidden");
  uploadProgress.style.width = "0%";

  if (!file) {
    selectedFileText.textContent = "No file selected";
    uploadStatus.textContent = "Select an audio file to begin.";
    return;
  }

  selectedFileText.textContent = `Selected: ${file.name}`;
  uploadStatus.textContent = "Ready to upload.";
});

// Upload the selected audio file
async function uploadAudio() {
  const file = audioFileInput.files[0];

  if (!file) {
    uploadStatus.textContent = "Please select an audio file first.";
    return;
  }

  // Validate file extension
  const extension = file.name.split(".").pop().toLowerCase();

  if (!["mp3", "wav"].includes(extension)) {
    uploadStatus.textContent = "Only MP3 and WAV files are supported.";
    return;
  }

  // Validate file size
  if (file.size > MAX_FILE_SIZE) {
    uploadStatus.textContent = "File exceeds the 50 MB limit.";
    return;
  }

  const formData = new FormData();

  // The field name must match the FastAPI parameter: file
  formData.append("file", file);

  uploadBtn.disabled = true;
  uploadStatus.textContent = "Uploading audio...";
  uploadProgress.style.width = "0%";
  uploadResult.classList.add("hidden");

  try {
    const response = await fetch(`${BACKEND_URL}/upload-audio`, {
      method: "POST",
      body: formData,
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.detail || "Audio upload failed.");
    }

    // Display successful upload information
    uploadStatus.textContent = result.message;

    originalFilename.textContent = result.original_filename;
    storedFilename.textContent = result.stored_filename;
    fileSizeDisplay.textContent = `${(result.file_size_bytes / 1024).toFixed(2)} KB`;
    fileFormatDisplay.textContent = result.format;

    uploadProgress.style.width = "100%";
    uploadResult.classList.remove("hidden");

    console.log("Upload response:", result);
  } catch (error) {
    console.error("Upload error:", error);

    uploadStatus.textContent = `Upload failed: ${error.message}`;
    uploadProgress.style.width = "0%";
  } finally {
    uploadBtn.disabled = false;
  }
}

uploadBtn.addEventListener("click", uploadAudio);

// ==========================================
// NOTE HISTORY
// ==========================================

function addNoteToHistory(note, frequency) {
  const entry = {
    note: note,
    frequency: frequency,
    time: new Date().toLocaleTimeString(),
  };

  noteHistory.push(entry);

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

// ==========================================
// MICROPHONE INPUT
// ==========================================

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

      // Analyse pitch every 80 milliseconds
      if (timestamp - lastAnalysisTime >= 80) {
        lastAnalysisTime = timestamp;

        const pitchResult = detectPitch(buffer, audioContext.sampleRate);

        if (pitchResult) {
          const note = frequencyToNote(pitchResult.frequency);

          lastNoteDetectedAt = timestamp;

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

// ==========================================
// STOP MICROPHONE
// ==========================================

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

// ==========================================
// EVENT LISTENERS
// ==========================================

startBtn.addEventListener("click", startMicrophone);
stopBtn.addEventListener("click", stopMicrophone);
clearHistoryBtn.addEventListener("click", clearNoteHistory);
