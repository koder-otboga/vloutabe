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
    here = os.path.dirname(os.path.abspath(__file__))
    candidates = [os.path.join(getattr(sys, "_MEIPASS", here), "model"),
                  os.path.join(here, "model")]
    for name in sorted(os.listdir(here)):
        if name.startswith("vosk-model") and os.path.isdir(os.path.join(here, name)):
            candidates.append(os.path.join(here, name))
    for path in candidates:
        if os.path.isdir(path) and os.path.isfile(os.path.join(path, "conf", "model.conf")):
            return path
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
            self.speaking.set()
            self.on_state(True, item)
            try:
                engine.say(item)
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
        root.geometry("520x420")
        root.minsize(420, 320)

        self.model_dir = find_model_dir()
        self.model = None
        self.recognizer = None
        self.audio_queue = queue.Queue()
        self.tts_queue = queue.Queue()
        self.ui_queue = queue.Queue()
        self.stream = None
        self.recognizing = False
        self.tts = None

        self.toggle_button = tk.Button(
            root,
            text="▶  СТАРТ",
            font=("Segoe UI", 18, "bold"),
            bg="#2d8a3e",
            fg="white",
            activebackground="#256f33",
            activeforeground="white",
            relief=tk.FLAT,
            cursor="hand2",
            command=self.toggle,
        )
        self.toggle_button.pack(fill=tk.X, ipady=18, padx=20, pady=(20, 8))

        self.status_label = tk.Label(
            root,
            text=self.initial_status(),
            font=("Segoe UI", 11),
            fg="#555",
        )
        self.status_label.pack()

        self.log = tk.Text(
            root,
            wrap=tk.WORD,
            state=tk.DISABLED,
            font=("Segoe UI", 12),
            relief=tk.FLAT,
            bg="#f5f5f5",
            padx=12,
            pady=8,
        )
        self.log.pack(fill=tk.BOTH, expand=True, padx=20, pady=(12, 20))

        if self.model_dir is None:
            messagebox.showwarning(
                "Модель не найдена",
                "Не найдена модель распознавания речи.\n\n"
                "Запустите download_model.bat один раз — он скачает её автоматически\n"
                "(или скачайте вручную, см. README.md).",
            )

        root.after(100, self.poll_ui)
        root.protocol("WM_DELETE_WINDOW", self.on_close)

    def initial_status(self):
        if self.model_dir is None:
            return "Модель не найдена — запустите download_model.bat"
        return "Нажмите СТАРТ и говорите"

    def set_status(self, text):
        self.status_label.config(text=text)

    def set_running(self, running):
        if running:
            self.toggle_button.config(text="■  СТОП", bg="#b3402e", activebackground="#8f3225")
        else:
            self.toggle_button.config(text="▶  СТАРТ", bg="#2d8a3e", activebackground="#256f33")

    def toggle(self):
        if self.recognizing:
            self.stop()
        else:
            self.start()

    def start(self):
        if self.model_dir is None:
            messagebox.showwarning("Модель не найдена", "Запустите download_model.bat и попробуйте снова.")
            return
        try:
            if self.model is None:
                self.set_status("Загружаю модель…")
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
            self.set_status("Ошибка микрофона")
            return
        self.tts = TtsWorker(self.tts_queue, self.on_tts_state)
        self.tts.start()
        self.recognizing = True
        threading.Thread(target=self.recognition_loop, daemon=True).start()
        self.set_running(True)
        self.set_status("Слушаю…")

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
        self.set_running(False)
        self.set_status("Остановлено")

    def audio_callback(self, indata, frames, time_info, status):
        self.audio_queue.put(bytes(indata))

    def recognition_loop(self):
        while self.recognizing:
            try:
                data = self.audio_queue.get(timeout=0.2)
            except queue.Empty:
                continue
            if self.recognizer.AcceptWaveform(data):
                text = json.loads(self.recognizer.Result()).get("text", "").strip()
                if text:
                    self.handle_final(text)
            else:
                partial = json.loads(self.recognizer.PartialResult()).get("partial", "")
                if partial:
                    self.ui_queue.put(("partial", partial))

    def handle_final(self, text):
        if self.tts is not None and self.tts.speaking.is_set():
            return
        self.tts_queue.put(text)
        self.ui_queue.put(("log", text))

    def on_tts_state(self, speaking, text):
        self.ui_queue.put(("tts", speaking))

    def poll_ui(self):
        try:
            while True:
                kind, *payload = self.ui_queue.get_nowait()
                if kind == "partial":
                    if self.recognizing and not (self.tts and self.tts.speaking.is_set()):
                        self.set_status("Слушаю: " + payload[0])
                elif kind == "log":
                    self.log.config(state=tk.NORMAL)
                    self.log.insert(tk.END, payload[0] + "\n")
                    self.log.see(tk.END)
                    self.log.config(state=tk.DISABLED)
                elif kind == "status":
                    self.set_status(payload[0])
                elif kind == "tts":
                    if payload[0]:
                        self.set_status("Говорю…")
                    elif self.recognizing:
                        self.set_status("Слушаю…")
        except queue.Empty:
            pass
        self.root.after(100, self.poll_ui)

    def on_close(self):
        self.stop()
        self.root.after(200, self.root.destroy)


def main():
    root = tk.Tk()
    App(root)
    root.mainloop()


if __name__ == "__main__":
    main()
