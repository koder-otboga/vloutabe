import json
import os
import queue
import sys
import threading
import time
import tkinter as tk
from tkinter import messagebox, ttk

import pyttsx3
import sounddevice as sd
from vosk import KaldiRecognizer, Model

SAMPLE_RATE = 16000
BLOCK_SIZE = 4000
SPEAK_TAIL = 0.5


def find_model_dir():
    if os.path.isdir("model"):
        return "model"
    for name in sorted(os.listdir(".")):
        if name.startswith("vosk-model") and os.path.isdir(name):
            return name
    return None


class TtsWorker(threading.Thread):
    def __init__(self, text_queue, on_state):
        super().__init__(daemon=True)
        self.text_queue = text_queue
        self.on_state = on_state
        self.speaking = threading.Event()
        self.stop_event = threading.Event()

    def run(self):
        engine = pyttsx3.init()
        while not self.stop_event.is_set():
            try:
                item = self.text_queue.get(timeout=0.2)
            except queue.Empty:
                continue
            if item is None:
                break
            text, voice_id, rate = item
            self.speaking.set()
            self.on_state(True, text)
            try:
                if voice_id:
                    engine.setProperty("voice", voice_id)
                engine.setProperty("rate", rate)
                engine.say(text)
                engine.runAndWait()
            except Exception:
                pass
            time.sleep(SPEAK_TAIL)
            self.speaking.clear()
            self.on_state(False, "")
        engine.stop()

    def stop(self):
        self.stop_event.set()
        self.text_queue.put(None)


class App:
    def __init__(self, root):
        self.root = root
        root.title("Robot Voice")
        root.geometry("640x480")

        self.model_dir = find_model_dir()
        self.model = None
        self.recognizer = None
        self.audio_queue = queue.Queue()
        self.tts_queue = queue.Queue()
        self.ui_queue = queue.Queue()
        self.stream = None
        self.recognizing = False
        self.tts = None
        self.voices = {}

        top = ttk.Frame(root, padding=8)
        top.pack(fill=tk.X)

        self.start_button = ttk.Button(top, text="Старт", command=self.start)
        self.start_button.pack(side=tk.LEFT)

        self.stop_button = ttk.Button(top, text="Стоп", command=self.stop, state=tk.DISABLED)
        self.stop_button.pack(side=tk.LEFT, padx=6)

        self.status_label = ttk.Label(top, text=self.status_text())
        self.status_label.pack(side=tk.LEFT, padx=12)

        settings = ttk.Frame(root, padding=(8, 0))
        settings.pack(fill=tk.X)

        ttk.Label(settings, text="Голос:").pack(side=tk.LEFT)
        self.voice_box = ttk.Combobox(settings, state="readonly", width=42)
        self.voice_box.pack(side=tk.LEFT, padx=6)
        self.load_voices()

        ttk.Label(settings, text="Скорость:").pack(side=tk.LEFT, padx=(12, 0))
        self.rate_scale = ttk.Scale(settings, from_=80, to=260, value=170, length=140)
        self.rate_scale.pack(side=tk.LEFT, padx=6)

        self.partial_label = ttk.Label(root, text="", padding=(10, 8), foreground="#555", wraplength=600)
        self.partial_label.pack(fill=tk.X)

        ttk.Label(root, text="Распознано:", padding=(10, 4)).pack(anchor=tk.W)
        self.log = tk.Text(root, wrap=tk.WORD, state=tk.DISABLED, font=("Segoe UI", 11))
        self.log.pack(fill=tk.BOTH, expand=True, padx=10, pady=(0, 10))

        if self.model_dir is None:
            messagebox.showwarning(
                "Модель не найдена",
                "Скачайте модель Vosk и распакуйте её в папку 'model' рядом с программой.\n"
                "Подробности в README.md.",
            )

        root.after(100, self.poll_ui)
        root.protocol("WM_DELETE_WINDOW", self.on_close)

    def status_text(self):
        if self.model_dir is None:
            return "Модель не найдена"
        return f"Модель: {self.model_dir}"

    def load_voices(self):
        try:
            engine = pyttsx3.init()
            for voice in engine.getProperty("voices"):
                label = voice.name
                self.voices[label] = voice.id
            engine.stop()
        except Exception:
            pass
        self.voice_box["values"] = list(self.voices.keys())
        if self.voices:
            self.voice_box.current(0)

    def current_rate(self):
        return int(self.rate_scale.get())

    def on_tts_state(self, speaking, text):
        self.ui_queue.put(("tts", speaking, text))

    def start(self):
        if self.recognizing:
            return
        if self.model_dir is None:
            messagebox.showwarning("Модель не найдена", "Сначала скачайте модель Vosk (см. README.md).")
            return
        try:
            if self.model is None:
                self.model = Model(self.model_dir)
            self.recognizer = KaldiRecognizer(self.model, SAMPLE_RATE)
            self.stream = sd.RawInputStream(
                samplerate=SAMPLE_RATE,
                blocksize=BLOCK_SIZE,
                dtype="int16",
                channels=1,
                callback=self.audio_callback,
            )
            self.stream.start()
        except Exception as exc:
            messagebox.showerror("Ошибка микрофона", str(exc))
            return
        self.tts = TtsWorker(self.tts_queue, self.on_tts_state)
        self.tts.start()
        self.recognizing = True
        self.recognition_thread = threading.Thread(target=self.recognition_loop, daemon=True)
        self.recognition_thread.start()
        self.start_button.config(state=tk.DISABLED)
        self.stop_button.config(state=tk.NORMAL)
        self.ui_queue.put(("status", "Слушаю…"))

    def stop(self):
        self.recognizing = False
        if self.stream is not None:
            try:
                self.stream.stop()
                self.stream.close()
            except Exception:
                pass
            self.stream = None
        if self.tts is not None:
            self.tts.stop()
            self.tts = None
        self.start_button.config(state=tk.NORMAL)
        self.stop_button.config(state=tk.DISABLED)
        self.ui_queue.put(("status", "Остановлено"))
        self.ui_queue.put(("partial", ""))

    def audio_callback(self, indata, frames, time_info, status):
        self.audio_queue.put(bytes(indata))

    def recognition_loop(self):
        while self.recognizing:
            try:
                data = self.audio_queue.get(timeout=0.2)
            except queue.Empty:
                continue
            if self.recognizer.AcceptWaveform(data):
                result = json.loads(self.recognizer.Result())
                text = result.get("text", "").strip()
                if text:
                    self.handle_final(text)
                self.ui_queue.put(("partial", ""))
            else:
                partial = json.loads(self.recognizer.PartialResult()).get("partial", "")
                self.ui_queue.put(("partial", partial))

    def handle_final(self, text):
        if self.tts is not None and self.tts.speaking.is_set():
            return
        voice_id = self.voices.get(self.voice_box.get())
        self.tts_queue.put((text, voice_id, self.current_rate()))
        self.ui_queue.put(("log", text))

    def poll_ui(self):
        try:
            while True:
                kind, *payload = self.ui_queue.get_nowait()
                if kind == "partial":
                    self.partial_label.config(text=payload[0])
                elif kind == "log":
                    self.log.config(state=tk.NORMAL)
                    self.log.insert(tk.END, payload[0] + "\n")
                    self.log.see(tk.END)
                    self.log.config(state=tk.DISABLED)
                elif kind == "status":
                    self.status_label.config(text=payload[0])
                elif kind == "tts":
                    if payload[0]:
                        self.status_label.config(text="Говорю…")
                    elif self.recognizing:
                        self.status_label.config(text="Слушаю…")
        except queue.Empty:
            pass
        self.root.after(100, self.poll_ui)

    def on_close(self):
        self.stop()
        self.root.after(200, self.root.destroy)


def main():
    root = tk.Tk()
    try:
        ttk.Style().theme_use("vista")
    except Exception:
        pass
    App(root)
    root.mainloop()


if __name__ == "__main__":
    main()
