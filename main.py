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
DEFAULT_INPUT = "Микрофон по умолчанию"
DEFAULT_OUTPUT = "Выход по умолчанию"
CONFIG_FILE = "config.json"


def app_dir():
    here = os.path.dirname(os.path.abspath(__file__))
    return getattr(sys, "_MEIPASS", here)


def find_model_dir():
    base = app_dir()
    candidates = [os.path.join(base, "model"), os.path.join(os.path.dirname(base), "model")]
    try:
        for name in sorted(os.listdir(os.path.dirname(base))):
            if name.startswith("vosk-model") and os.path.isdir(os.path.join(os.path.dirname(base), name)):
                candidates.append(os.path.join(os.path.dirname(base), name))
    except OSError:
        pass
    for path in candidates:
        if os.path.isdir(path) and os.path.isfile(os.path.join(path, "conf", "model.conf")):
            return path
    return None


def list_input_devices():
    devices = [(DEFAULT_INPUT, None)]
    try:
        for device in sd.query_devices():
            if device["max_input_channels"] > 0:
                devices.append((device["name"], device["index"]))
    except Exception:
        pass
    return devices


def create_sapi_voice():
    try:
        import comtypes.client
        return comtypes.client.CreateObject("SAPI.SpVoice")
    except Exception:
        pass
    try:
        import win32com.client
        return win32com.client.Dispatch("SAPI.SpVoice")
    except Exception:
        return None


def list_output_devices():
    devices = []
    voice = create_sapi_voice()
    if voice is None:
        return devices
    try:
        outputs = voice.GetAudioOutputs()
        for i in range(outputs.Count):
            devices.append(outputs.Item(i).GetDescription())
    except Exception:
        pass
    return devices


def load_config():
    try:
        with open(CONFIG_FILE, "r", encoding="utf-8") as fh:
            return json.load(fh)
    except Exception:
        return {}


def save_config(data):
    try:
        with open(CONFIG_FILE, "w", encoding="utf-8") as fh:
            json.dump(data, fh, ensure_ascii=False)
    except Exception:
        pass


class TtsWorker(threading.Thread):
    def __init__(self, text_queue, on_state):
        super().__init__(daemon=True)
        self.text_queue = text_queue
        self.on_state = on_state
        self.speaking = threading.Event()
        self.stop_event = threading.Event()
        self.sapi_voice = None

    def run(self):
        self.init_com()
        while not self.stop_event.is_set():
            try:
                item = self.text_queue.get(timeout=0.2)
            except queue.Empty:
                continue
            if item is None:
                break
            text, output_name = item
            self.speaking.set()
            self.on_state(True)
            if not self.speak_sapi(text, output_name):
                self.speak_pyttsx3(text, output_name)
            time.sleep(SPEAK_TAIL)
            self.speaking.clear()
            self.on_state(False)
        self.release_com()

    @staticmethod
    def init_com():
        for module_name, func_name in (("pythoncom", "CoInitialize"), ("comtypes", "CoInitialize")):
            try:
                module = __import__(module_name)
                getattr(module, func_name)()
            except Exception:
                pass

    @staticmethod
    def release_com():
        for module_name in ("pythoncom", "comtypes"):
            try:
                module = sys.modules.get(module_name)
                if module is not None:
                    module.CoUninitialize()
            except Exception:
                pass

    def speak_sapi(self, text, output_name):
        voice = self.sapi_voice
        if voice is None:
            voice = create_sapi_voice()
            self.sapi_voice = voice
        if voice is None:
            return False
        try:
            self.apply_output(voice, output_name)
            voice.Speak(text)
            return True
        except Exception:
            self.sapi_voice = None
            try:
                voice = create_sapi_voice()
                self.sapi_voice = voice
                voice.Speak(text)
                return True
            except Exception:
                return False

    @staticmethod
    def speak_pyttsx3(text, output_name):
        try:
            engine = pyttsx3.init()
            driver_voice = getattr(getattr(engine, "_driver", None), "_tts", None)
            if driver_voice is None:
                driver_voice = getattr(getattr(engine, "_driver", None), "_proxy", None)
            if driver_voice is not None and output_name and output_name != DEFAULT_OUTPUT:
                try:
                    outputs = driver_voice.GetAudioOutputs()
                    for i in range(outputs.Count):
                        token = outputs.Item(i)
                        if token.GetDescription() == output_name:
                            driver_voice.AudioOutput = token
                            break
                except Exception:
                    pass
            engine.say(text)
            engine.runAndWait()
            engine.stop()
        except Exception:
            pass

    def apply_output(self, voice, output_name):
        if not output_name or output_name == DEFAULT_OUTPUT:
            return
        try:
            outputs = voice.GetAudioOutputs()
            for i in range(outputs.Count):
                token = outputs.Item(i)
                if token.GetDescription() == output_name:
                    voice.AudioOutput = token
                    break
        except Exception:
            pass

    def stop(self):
        self.stop_event.set()
        self.text_queue.put(None)


class App:
    def __init__(self, root):
        self.root = root
        root.title("Robot Voice")
        root.geometry("560x480")
        root.minsize(460, 380)

        self.config = load_config()
        self.model_dir = find_model_dir()
        self.model = None
        self.recognizer = None
        self.audio_queue = queue.Queue()
        self.tts_queue = queue.Queue()
        self.ui_queue = queue.Queue()
        self.stream = None
        self.recognizing = False
        self.tts = None

        self.input_devices = list_input_devices()
        self.output_devices = list_output_devices()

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
        self.toggle_button.pack(fill=tk.X, ipady=18, padx=20, pady=(16, 8))

        settings = ttk.LabelFrame(root, text=" Настройки ", padding=(10, 4, 10, 8))
        settings.pack(fill=tk.X, padx=20)

        ttk.Label(settings, text="Микрофон (вход):").grid(row=0, column=0, sticky=tk.W)
        self.input_box = ttk.Combobox(settings, state="readonly", width=44)
        self.input_box.grid(row=1, column=0, sticky=tk.EW, pady=(2, 6))
        self.input_box["values"] = [name for name, _ in self.input_devices]
        self.select_value(self.input_box, [name for name, _ in self.input_devices],
                          self.config.get("microphone"), DEFAULT_INPUT)

        ttk.Label(settings, text="Выход звука:").grid(row=2, column=0, sticky=tk.W)
        self.output_box = ttk.Combobox(settings, state="readonly", width=44)
        self.output_box.grid(row=3, column=0, sticky=tk.EW, pady=(2, 2))
        output_values = [DEFAULT_OUTPUT] + self.output_devices
        self.output_box["values"] = output_values
        self.select_value(self.output_box, output_values,
                          self.config.get("output"), DEFAULT_OUTPUT)
        if len(output_values) == 1:
            self.output_box.config(state=tk.DISABLED)

        settings.columnconfigure(0, weight=1)
        self.input_box.bind("<<ComboboxSelected>>", self.save_settings)
        self.output_box.bind("<<ComboboxSelected>>", self.save_settings)

        self.status_label = tk.Label(root, text=self.initial_status(), font=("Segoe UI", 11), fg="#555")
        self.status_label.pack(pady=(10, 4))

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
        self.log.pack(fill=tk.BOTH, expand=True, padx=20, pady=(8, 20))

        if self.model_dir is None:
            messagebox.showwarning(
                "Модель не найдена",
                "Не найдена модель распознавания речи.\n\n"
                "Если вы используете RobotVoice.exe, скачайте его заново —\n"
                "модель уже встроена. Для запуска через Python выполните download_model.bat.",
            )

        root.after(100, self.poll_ui)
        root.protocol("WM_DELETE_WINDOW", self.on_close)

    def initial_status(self):
        if self.model_dir is None:
            return "Модель не найдена — скачайте новый RobotVoice.exe"
        return "Нажмите СТАРТ и говорите"

    def set_status(self, text):
        self.status_label.config(text=text)

    @staticmethod
    def select_value(combobox, values, preferred, fallback):
        if preferred in values:
            combobox.set(preferred)
        elif fallback in values:
            combobox.set(fallback)
        elif values:
            combobox.current(0)

    def save_settings(self, _event=None):
        save_config({"microphone": self.input_box.get(), "output": self.output_box.get()})

    def selected_input_index(self):
        name = self.input_box.get()
        for device_name, index in self.input_devices:
            if device_name == name:
                return index
        return None

    def toggle(self):
        if self.recognizing:
            self.stop()
        else:
            self.start()

    def start(self):
        if self.model_dir is None:
            messagebox.showwarning("Модель не найдена", "Скачайте новый RobotVoice.exe и попробуйте снова.")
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
                device=self.selected_input_index(),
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

    def set_running(self, running):
        state = tk.NORMAL if len(self.output_box["values"]) > 1 else tk.DISABLED
        self.output_box.config(state=state)
        self.input_box.config(state=tk.DISABLED if running else "readonly")
        if running:
            self.toggle_button.config(text="■  СТОП", bg="#b3402e", activebackground="#8f3225")
        else:
            self.toggle_button.config(text="▶  СТАРТ", bg="#2d8a3e", activebackground="#256f33")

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
        self.tts_queue.put((text, self.output_box.get()))
        self.ui_queue.put(("log", text))

    def on_tts_state(self, speaking):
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
        self.save_settings()
        self.stop()
        self.root.after(200, self.root.destroy)


def main():
    root = tk.Tk()
    App(root)
    root.mainloop()


if __name__ == "__main__":
    main()
