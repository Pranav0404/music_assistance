
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf
import matplotlib.pyplot as plt


# Project directories
BASE_DIR = Path(__file__).parent
UPLOAD_DIR = BASE_DIR / "uploads"
PROCESSED_DIR = BASE_DIR / "processed"

TARGET_SAMPLE_RATE = 22050


def load_audio(file_path):
    """Load audio and extract its basic properties."""

    file_path = Path(file_path)

    if not file_path.exists():
        raise FileNotFoundError(f"Audio file not found: {file_path}")

    metadata = sf.info(str(file_path))

    audio, sample_rate = librosa.load(
        str(file_path),
        sr=None,
        mono=False
    )

    duration = librosa.get_duration(
        y=audio,
        sr=sample_rate
    )

    channels = 1 if audio.ndim == 1 else audio.shape[0]

    print("\n========== ORIGINAL AUDIO ==========")
    print(f"Filename:       {file_path.name}")
    print(f"Format:         {metadata.format}")
    print(f"Duration:       {duration:.2f} seconds")
    print(f"Sample Rate:    {sample_rate} Hz")
    print(f"Channels:       {channels}")
    print(f"Audio Shape:    {audio.shape}")
    print(f"Data Type:      {audio.dtype}")
    print("====================================\n")

    return {
        "audio": audio,
        "sample_rate": sample_rate,
        "duration": duration,
        "channels": channels,
        "metadata": metadata
    }


def preprocess_audio(file_path):
    """Convert audio to mono and resample it."""

    result = load_audio(file_path)

    audio = result["audio"]
    original_sample_rate = result["sample_rate"]

    # Convert stereo audio to mono
    if audio.ndim == 2:
        mono_audio = librosa.to_mono(audio)
    else:
        mono_audio = audio

    # Resample audio
    if original_sample_rate != TARGET_SAMPLE_RATE:
        processed_audio = librosa.resample(
            y=mono_audio,
            orig_sr=original_sample_rate,
            target_sr=TARGET_SAMPLE_RATE
        )
    else:
        processed_audio = mono_audio

    processed_audio = processed_audio.astype(np.float32)

    processed_duration = librosa.get_duration(
        y=processed_audio,
        sr=TARGET_SAMPLE_RATE
    )

    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    original_path = Path(file_path)
    output_path = PROCESSED_DIR / f"{original_path.stem}_processed.wav"

    sf.write(
        str(output_path),
        processed_audio,
        TARGET_SAMPLE_RATE,
        subtype="FLOAT"
    )

    print("\n========== PROCESSED AUDIO ==========")
    print(f"Output File:    {output_path.name}")
    print(f"Duration:       {processed_duration:.2f} seconds")
    print(f"Sample Rate:    {TARGET_SAMPLE_RATE} Hz")
    print("Channels:       1 (Mono)")
    print(f"Audio Shape:    {processed_audio.shape}")
    print(f"Data Type:      {processed_audio.dtype}")
    print("Amplitude:      Preserved")
    print("=====================================\n")

    return {
        "audio": processed_audio,
        "sample_rate": TARGET_SAMPLE_RATE,
        "duration": processed_duration,
        "output_path": output_path
    }


def visualize_waveform(audio, sample_rate, output_path):
    """Plot and save the audio waveform."""

    # Create time values for the horizontal axis
    time = np.arange(len(audio)) / sample_rate

    plt.figure(figsize=(14, 5))

    plt.plot(time, audio, linewidth=0.5)

    plt.title("Acoustic Guitar Recording - Waveform")
    plt.xlabel("Time (seconds)")
    plt.ylabel("Amplitude")

    plt.grid(True, alpha=0.3)
    plt.xlim(0, len(audio) / sample_rate)

    plt.tight_layout()

    # Save waveform image
    output_path.parent.mkdir(parents=True, exist_ok=True)
    plt.savefig(output_path, dpi=150)

    print(f"Waveform saved to: {output_path}")

    # Display waveform
    plt.show()

    plt.close()


if __name__ == "__main__":

    audio_files = [
        file for file in UPLOAD_DIR.iterdir()
        if file.is_file()
        and file.suffix.lower() in [".wav", ".mp3"]
    ]

    if not audio_files:
        print("No audio files found in the uploads folder.")

    else:
        latest_file = max(
            audio_files,
            key=lambda file: file.stat().st_mtime
        )

        print(f"Processing: {latest_file.name}")

        result = preprocess_audio(latest_file)

        # Generate waveform image
        waveform_path = (
            PROCESSED_DIR /
            f"{latest_file.stem}_waveform.png"
        )

        visualize_waveform(
            result["audio"],
            result["sample_rate"],
            waveform_path
        )
