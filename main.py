import json
import math
import os
import queue
import struct
import sys
import threading
import time
import tkinter as tk
from array import array
from tkinter import messagebox, ttk

import pyttsx3
import sounddevice as sd
from vosk import KaldiRecognizer, Model

SAMPLE_RATE = 16000
BLOCK_SIZE = 4000
SPEAK_TAIL = 0.5
DEFAULT_INPUT = "Микрофон по умолчанию"
DEFAULT_OUTPUT = "Выход по умолчанию"
DEFAULT_VOICE = "Голос по умолчанию"
CONFIG_FILE = "config.json"
SVSF_IS_XML = 8

THEMES = {
    "Неон": {
        "bg": "#0d0d1f", "fg": "#e8f6ff", "accent": "#00f0ff",
        "log_bg": "#131332", "log_fg": "#9dffe0", "status": "#8fd8ff",
        "btn": "#00f0ff", "btn_text": "#04121f", "btn_active": "#00c4d6",
    },
    "Фиолетовый неон": {
        "bg": "#160b26", "fg": "#f3e8ff", "accent": "#d24bff",
        "log_bg": "#211238", "log_fg": "#f0c8ff", "status": "#dda6ff",
        "btn": "#d24bff", "btn_text": "#1c0526", "btn_active": "#a832cc",
    },
    "Зелёный неон": {
        "bg": "#0a1a12", "fg": "#e8fff0", "accent": "#39ff88",
        "log_bg": "#0f2a1c", "log_fg": "#a8ffc8", "status": "#8fe8b8",
        "btn": "#39ff88", "btn_text": "#03140b", "btn_active": "#2bd06c",
    },
    "Тёмная": {
        "bg": "#2b2b2b", "fg": "#f0f0f0", "accent": "#8ab4f8",
        "log_bg": "#383838", "log_fg": "#e0e0e0", "status": "#b8b8b8",
        "btn": "#4a7dbd", "btn_text": "#ffffff", "btn_active": "#3a629a",
    },
    "Светлая": {
        "bg": "#f2f2f2", "fg": "#222222", "accent": "#2d8a3e",
        "log_bg": "#ffffff", "log_fg": "#111111", "status": "#555555",
        "btn": "#2d8a3e", "btn_text": "#ffffff", "btn_active": "#256f33",
    },
}


def app_dir():
    here = os.path.dirname(os.path.abspath(__file__))
    return getattr(sys, "_MEIPASS", here)


def find_model_dir():
    base = app_dir()
    candidates = [os.path.join(base, "model"), os.path.join(os.path.dirname(base), "model")]
    try:
        parent = os.path.dirname(base)
        for name in sorted(os.listdir(parent)):
            if name.startswith("vosk-model") and os.path.isdir(os.path.join(parent, name)):
                candidates.append(os.path.join(parent, name))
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


def list_tone_outputs():
    devices = [(DEFAULT_OUTPUT, None)]
    try:
        for device in sd.query_devices():
            if device["max_output_channels"] > 0:
                devices.append((device["name"], device["index"]))
    except Exception:
        pass
    return devices


def list_tts_voices():
    voices = []
    voice = create_sapi_voice()
    if voice is None:
        return voices
    try:
        collection = voice.GetVoices()
        for i in range(collection.Count):
            voices.append(collection.Item(i).GetDescription())
    except Exception:
        pass
    return voices


TONE_MIN_HZ = 300
TONE_MAX_HZ = 22000

LIVE_EFFECTS = ("Без эффекта", "Робот", "Выше", "Ниже", "Эхо")


def slider_to_hz(position):
    t = max(0.0, min(1.0, float(position) / 1000.0))
    return int(round(TONE_MIN_HZ * (TONE_MAX_HZ / TONE_MIN_HZ) ** t))


def hz_to_slider(hz):
    hz = max(TONE_MIN_HZ, min(TONE_MAX_HZ, int(hz)))
    t = math.log(hz / TONE_MIN_HZ) / math.log(TONE_MAX_HZ / TONE_MIN_HZ)
    return int(round(t * 1000))


def load_config():
    try:
        with open(CONFIG_FILE, "r", encoding="utf-8") as fh:
            return json.load(fh)
    except Exception:
        return {}


def save_config_file(data):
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
            text, output_name, ultra, voice_name, volume, rate = item
            self.speaking.set()
            self.on_state(True)
            if not self.speak_sapi(text, output_name, ultra, voice_name, volume, rate):
                self.speak_pyttsx3(text, output_name, voice_name, volume, rate)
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

    @staticmethod
    def wrap_ultra(text):
        safe = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        return '<rate speed="5"><pitch middle="8">' + safe + "</pitch></rate>"

    def speak_sapi(self, text, output_name, ultra, voice_name, volume, rate):
        voice = self.sapi_voice
        if voice is None:
            voice = create_sapi_voice()
            self.sapi_voice = voice
        if voice is None:
            return False
        if ultra:
            text = self.wrap_ultra(text)
        try:
            self.apply_output(voice, output_name)
            self.apply_voice(voice, voice_name, volume, rate)
            voice.Speak(text, SVSF_IS_XML)
            return True
        except Exception:
            self.sapi_voice = None
            try:
                voice = create_sapi_voice()
                self.sapi_voice = voice
                voice.Speak(text, SVSF_IS_XML)
                return True
            except Exception:
                return False

    @staticmethod
    def apply_voice(voice, voice_name, volume, rate):
        try:
            if volume is not None:
                voice.Volume = max(0, min(100, int(volume)))
        except Exception:
            pass
        try:
            if rate:
                voice.Rate = max(-10, min(10, int(rate)))
        except Exception:
            pass
        if not voice_name or voice_name == DEFAULT_VOICE:
            return
        try:
            collection = voice.GetVoices()
            for i in range(collection.Count):
                candidate = collection.Item(i)
                if candidate.GetDescription() == voice_name:
                    voice.Voice = candidate
                    break
        except Exception:
            pass

    @staticmethod
    def speak_pyttsx3(text, output_name, voice_name, volume, rate):
        try:
            engine = pyttsx3.init()
            driver_voice = getattr(getattr(engine, "_driver", None), "_tts", None)
            if driver_voice is None:
                driver_voice = getattr(getattr(engine, "_driver", None), "_proxy", None)
            try:
                if volume is not None:
                    engine.setProperty("volume", max(0.0, min(1.0, int(volume) / 100.0)))
                if rate:
                    engine.setProperty("rate", 170 + int(rate) * 20)
                if voice_name and voice_name != DEFAULT_VOICE and driver_voice is not None:
                    collection = driver_voice.GetVoices()
                    for i in range(collection.Count):
                        candidate = collection.Item(i)
                        if candidate.GetDescription() == voice_name:
                            driver_voice.Voice = candidate
                            break
            except Exception:
                pass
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


class TonePlayer(threading.Thread):
    SAMPLE_RATE = 48000

    def __init__(self, freq_getter, device_index, on_error):
        super().__init__(daemon=True)
        self.freq_getter = freq_getter
        self.device_index = device_index
        self.on_error = on_error
        self.stop_event = threading.Event()
        self.phase = 0.0

    def run(self):
        try:
            stream = sd.RawOutputStream(
                samplerate=self.SAMPLE_RATE,
                blocksize=0,
                dtype="int16",
                channels=1,
                device=self.device_index,
                callback=self.callback,
            )
            stream.start()
        except Exception as exc:
            self.on_error(str(exc))
            return
        while not self.stop_event.is_set():
            time.sleep(0.1)
        try:
            stream.stop()
            stream.close()
        except Exception:
            pass

    def callback(self, outdata, frames, time_info, status):
        frequency = self.freq_getter()
        step = 2.0 * math.pi * frequency / self.SAMPLE_RATE
        buf = bytearray()
        for i in range(frames):
            value = int(9500 * math.sin(self.phase + step * i))
            buf += struct.pack("<h", value)
        self.phase = (self.phase + step * frames) % (2.0 * math.pi)
        outdata[:] = bytes(buf)

    def stop(self):
        self.stop_event.set()


class LiveChanger(threading.Thread):
    SAMPLE_RATE = 48000
    GRAIN = 1024
    ECHO_LEN = 12000
    RING_HZ = 50.0

    def __init__(self, effect_getter, input_index_getter, output_index_getter, on_error):
        super().__init__(daemon=True)
        self.effect_getter = effect_getter
        self.input_index_getter = input_index_getter
        self.output_index_getter = output_index_getter
        self.on_error = on_error
        self.stop_event = threading.Event()
        self.blocks = queue.Queue()
        self.out_buf = bytearray()
        self.ring_phase = 0.0
        self.echo_pos = 0
        self.echo_buf = array("h", bytes(2 * self.ECHO_LEN))
        self.pitch_buf = array("h")
        self.read_pos = 0.0

    def run(self):
        try:
            in_stream = sd.RawInputStream(
                samplerate=self.SAMPLE_RATE, blocksize=480, dtype="int16",
                channels=1, device=self.input_index_getter(),
                callback=self.input_callback,
            )
            out_stream = sd.RawOutputStream(
                samplerate=self.SAMPLE_RATE, blocksize=480, dtype="int16",
                channels=1, device=self.output_index_getter(),
                callback=self.output_callback,
            )
            in_stream.start()
            out_stream.start()
        except Exception as exc:
            self.on_error(str(exc))
            return
        while not self.stop_event.is_set():
            try:
                data = self.blocks.get(timeout=0.2)
            except queue.Empty:
                continue
            if data is None:
                break
            try:
                self.out_buf.extend(self.process(data))
            except Exception:
                pass
        for stream in (in_stream, out_stream):
            try:
                stream.stop()
                stream.close()
            except Exception:
                pass

    def input_callback(self, indata, frames, time_info, status):
        self.blocks.put(bytes(indata))

    def output_callback(self, outdata, frames, time_info, status):
        need = frames * 2
        buf = self.out_buf
        if len(buf) >= need:
            outdata[:] = bytes(buf[:need])
            del buf[:need]
        else:
            chunk = bytes(buf)
            del buf[:]
            chunk += b"\x00" * (need - len(chunk))
            outdata[:] = chunk

    def process(self, data):
        effect = self.effect_getter()
        if effect == "Робот":
            return self.ring_mod(data)
        if effect == "Выше":
            return self.pitch_shift(data, 1.5)
        if effect == "Ниже":
            return self.pitch_shift(data, 0.65)
        if effect == "Эхо":
            return self.echo_effect(data)
        return data

    @staticmethod
    def clip(value):
        return max(-32768, min(32767, int(value)))

    def ring_mod(self, data):
        samples = array("h", data)
        step = 2.0 * math.pi * self.RING_HZ / self.SAMPLE_RATE
        out = array("h", bytes(len(samples) * 2))
        for i, sample in enumerate(samples):
            out[i] = self.clip(sample * 1.6 * math.sin(self.ring_phase + step * i))
        self.ring_phase = (self.ring_phase + step * len(samples)) % (2.0 * math.pi)
        return out.tobytes()

    def pitch_shift(self, data, factor):
        samples = array("h", data)
        self.pitch_buf.extend(samples)
        if len(self.pitch_buf) - self.read_pos > 4 * self.GRAIN:
            self.read_pos += self.GRAIN
        out = array("h", bytes(len(samples) * 2))
        for i in range(len(samples)):
            index = int(self.read_pos)
            if index + 1 >= len(self.pitch_buf):
                out[i] = self.pitch_buf[-1] if len(self.pitch_buf) else 0
                continue
            frac = self.read_pos - index
            value = self.pitch_buf[index] + (self.pitch_buf[index + 1] - self.pitch_buf[index]) * frac
            out[i] = self.clip(value)
            self.read_pos += factor
            if self.read_pos >= len(self.pitch_buf) - 2:
                self.read_pos -= self.GRAIN
                if self.read_pos < 0:
                    self.read_pos = 0.0
        keep_from = int(self.read_pos) - 1
        if keep_from > 0:
            del self.pitch_buf[:keep_from]
            self.read_pos -= keep_from
        return out.tobytes()

    def echo_effect(self, data):
        samples = array("h", data)
        out = array("h", bytes(len(samples) * 2))
        for i, sample in enumerate(samples):
            d = (self.echo_pos + i) % self.ECHO_LEN
            value = self.clip(sample + 0.45 * self.echo_buf[d])
            out[i] = value
            self.echo_buf[d] = value
        self.echo_pos = (self.echo_pos + len(samples)) % self.ECHO_LEN
        return out.tobytes()

    def stop(self):
        self.stop_event.set()
        self.blocks.put(None)


class App:
    def __init__(self, root):
        self.root = root
        root.title("Robot Voice")
        root.geometry("560x640")
        root.minsize(460, 560)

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
        self.tone_devices = list_tone_outputs()
        self.tts_voices = list_tts_voices()
        self.theme_names = list(THEMES.keys())
        self.tone = None
        self.tone_hz = int(self.config.get("tone_hz", 1000))

        self.toggle_button = tk.Button(
            root,
            text="▶  СТАРТ",
            font=("Segoe UI", 18, "bold"),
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
        self.output_box.grid(row=3, column=0, sticky=tk.EW, pady=(2, 6))
        output_values = [DEFAULT_OUTPUT] + self.output_devices
        self.output_box["values"] = output_values
        self.select_value(self.output_box, output_values,
                          self.config.get("output"), DEFAULT_OUTPUT)
        if len(output_values) == 1:
            self.output_box.config(state=tk.DISABLED)

        ttk.Label(settings, text="Тема оформления:").grid(row=4, column=0, sticky=tk.W)
        self.theme_box = ttk.Combobox(settings, state="readonly", width=44)
        self.theme_box.grid(row=5, column=0, sticky=tk.EW, pady=(2, 6))
        self.theme_box["values"] = self.theme_names
        self.select_value(self.theme_box, self.theme_names, self.config.get("theme"), "Неон")

        voice_values = [DEFAULT_VOICE] + self.tts_voices
        ttk.Label(settings, text="Голос (качество):").grid(row=6, column=0, sticky=tk.W)
        self.voice_box = ttk.Combobox(settings, state="readonly", width=44)
        self.voice_box.grid(row=7, column=0, sticky=tk.EW, pady=(2, 6))
        self.voice_box["values"] = voice_values
        self.select_value(self.voice_box, voice_values,
                          self.config.get("voice_name"), DEFAULT_VOICE)
        if len(voice_values) == 1:
            self.voice_box.config(state=tk.DISABLED)

        quality = tk.Frame(settings)
        quality.grid(row=8, column=0, sticky=tk.EW, pady=(2, 6))
        ttk.Label(quality, text="Громкость:").pack(side=tk.LEFT)
        self.volume_scale = tk.Scale(
            quality, from_=50, to=100, orient=tk.HORIZONTAL, showvalue=False,
            resolution=5, length=130, command=self.on_quality_change,
        )
        self.volume_scale.set(int(self.config.get("voice_volume", 100)))
        self.volume_scale.pack(side=tk.LEFT, padx=(6, 0))
        self.volume_value = tk.Label(quality, text=f"{self.volume_scale.get()}%", width=5)
        self.volume_value.pack(side=tk.LEFT)
        ttk.Label(quality, text="Скорость:").pack(side=tk.LEFT, padx=(16, 0))
        self.rate_scale = tk.Scale(
            quality, from_=-5, to=5, orient=tk.HORIZONTAL, showvalue=False,
            resolution=1, length=110, command=self.on_quality_change,
        )
        self.rate_scale.set(int(self.config.get("voice_rate", 0)))
        self.rate_scale.pack(side=tk.LEFT, padx=(6, 0))
        self.rate_value = tk.Label(quality, text=self.format_rate(), width=5)
        self.rate_value.pack(side=tk.LEFT)

        checks = tk.Frame(settings)
        checks.grid(row=6, column=0, sticky=tk.EW, pady=(2, 2))
        self.ultra_var = tk.BooleanVar(value=bool(self.config.get("ultra", False)))
        self.voice_var = tk.BooleanVar(value=bool(self.config.get("voice_on", True)))
        self.ultra_check = tk.Checkbutton(
            checks, text="Ультра-звук", variable=self.ultra_var,
            command=self.save_settings, font=("Segoe UI", 10),
        )
        self.ultra_check.pack(side=tk.LEFT)
        self.voice_check = tk.Checkbutton(
            checks, text="Без озвучки (не слышать себя)", variable=self.voice_var,
            command=self.save_settings, font=("Segoe UI", 10),
        )
        self.voice_check.pack(side=tk.LEFT, padx=(16, 0))

        checks.columnconfigure(0, weight=1)

        settings.columnconfigure(0, weight=1)
        self.input_box.bind("<<ComboboxSelected>>", self.save_settings)
        self.output_box.bind("<<ComboboxSelected>>", self.save_settings)
        self.theme_box.bind("<<ComboboxSelected>>", self.on_theme_change)
        self.voice_box.bind("<<ComboboxSelected>>", self.save_settings)

        ultra = ttk.LabelFrame(root, text=" Ультра-звук ", padding=(10, 4, 10, 8))
        ultra.pack(fill=tk.X, padx=20, pady=(8, 0))

        ultra_row = tk.Frame(ultra)
        ultra_row.grid(row=0, column=0, sticky=tk.EW)
        self.tone_var = tk.BooleanVar(value=False)
        self.tone_check = tk.Checkbutton(
            ultra_row, text="Пищать", variable=self.tone_var,
            command=self.toggle_tone, font=("Segoe UI", 10),
        )
        self.tone_check.pack(side=tk.LEFT)
        ttk.Label(ultra_row, text="Выход:").pack(side=tk.LEFT, padx=(16, 4))
        self.tone_box = ttk.Combobox(ultra_row, state="readonly", width=34)
        self.tone_box.pack(side=tk.LEFT)
        self.tone_box["values"] = [name for name, _ in self.tone_devices]
        self.select_value(self.tone_box, [name for name, _ in self.tone_devices],
                          self.config.get("tone_output"), DEFAULT_OUTPUT)

        slider_row = tk.Frame(ultra)
        slider_row.grid(row=1, column=0, sticky=tk.EW, pady=(4, 0))
        self.tone_slider = tk.Scale(
            slider_row, from_=0, to=1000, showvalue=False, orient=tk.HORIZONTAL,
            resolution=1, command=self.on_tone_slide, length=360,
        )
        self.tone_slider.set(hz_to_slider(self.tone_hz))
        self.tone_slider.pack(side=tk.LEFT, fill=tk.X, expand=True)
        self.hz_label = tk.Label(slider_row, text=self.format_hz(), font=("Segoe UI", 10, "bold"), width=9)
        self.hz_label.pack(side=tk.LEFT, padx=(10, 0))

        ultra.columnconfigure(0, weight=1)
        self.tone_box.bind("<<ComboboxSelected>>", self.on_tone_device_change)

        live = ttk.LabelFrame(root, text=" Живой режим (эффекты как в VoiceMod) ", padding=(10, 4, 10, 8))
        live.pack(fill=tk.X, padx=20, pady=(8, 0))
        live_row = tk.Frame(live)
        live_row.grid(row=0, column=0, sticky=tk.EW)
        self.live_var = tk.BooleanVar(value=False)
        self.live_check = tk.Checkbutton(
            live_row, text="Включить", variable=self.live_var,
            command=self.toggle_live, font=("Segoe UI", 10),
        )
        self.live_check.pack(side=tk.LEFT)
        ttk.Label(live_row, text="Эффект:").pack(side=tk.LEFT, padx=(16, 4))
        self.live_effect_box = ttk.Combobox(live_row, state="readonly", width=16)
        self.live_effect_box.pack(side=tk.LEFT)
        self.live_effect_box["values"] = list(LIVE_EFFECTS)
        self.select_value(self.live_effect_box, list(LIVE_EFFECTS),
                          self.config.get("live_effect"), "Робот")
        self.live_hint = tk.Label(
            live,
            text="Наденьте наушники — иначе микрофон услышит эффект из колонок",
            font=("Segoe UI", 9),
        )
        self.live_hint.grid(row=1, column=0, sticky=tk.W, pady=(4, 0))
        live.columnconfigure(0, weight=1)

        self.status_label = tk.Label(root, text=self.initial_status(), font=("Segoe UI", 11))
        self.status_label.pack(pady=(10, 4))

        self.log = tk.Text(
            root,
            wrap=tk.WORD,
            state=tk.DISABLED,
            font=("Segoe UI", 12),
            relief=tk.FLAT,
            padx=12,
            pady=8,
        )
        self.log.pack(fill=tk.BOTH, expand=True, padx=20, pady=(8, 20))

        self.apply_theme(self.theme_box.get())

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

    def apply_theme(self, name):
        theme = THEMES.get(name, THEMES["Неон"])
        self.root.config(bg=theme["bg"])
        self.toggle_button.config(
            bg=theme["btn"], fg=theme["btn_text"],
            activebackground=theme["btn_active"], activeforeground=theme["btn_text"],
        )
        if not self.recognizing:
            self.toggle_button.config(text="▶  СТАРТ")
        self.status_label.config(bg=theme["bg"], fg=theme["status"])
        self.log.config(bg=theme["log_bg"], fg=theme["log_fg"],
                        insertbackground=theme["fg"])
        for widget in (self.ultra_check, self.voice_check):
            widget.config(bg=theme["bg"], fg=theme["fg"],
                          activebackground=theme["bg"], selectcolor=theme["log_bg"],
                          highlightthickness=0)
        self.ultra_check.master.config(bg=theme["bg"])
        self.tone_check.config(bg=theme["bg"], fg=theme["fg"],
                               activebackground=theme["bg"], selectcolor=theme["log_bg"],
                               highlightthickness=0)
        self.tone_check.master.config(bg=theme["bg"])
        self.hz_label.config(bg=theme["bg"], fg=theme["accent"])
        self.tone_slider.config(bg=theme["bg"], fg=theme["fg"],
                                troughcolor=theme["log_bg"],
                                highlightbackground=theme["bg"],
                                activebackground=theme["accent"])
        self.tone_slider.master.config(bg=theme["bg"])
        self.volume_scale.config(bg=theme["bg"], fg=theme["fg"],
                                 troughcolor=theme["log_bg"],
                                 highlightbackground=theme["bg"],
                                 activebackground=theme["accent"])
        self.rate_scale.config(bg=theme["bg"], fg=theme["fg"],
                               troughcolor=theme["log_bg"],
                               highlightbackground=theme["bg"],
                               activebackground=theme["accent"])
        self.volume_scale.master.config(bg=theme["bg"])
        self.volume_value.config(bg=theme["bg"], fg=theme["fg"])
        self.rate_value.config(bg=theme["bg"], fg=theme["fg"])
        self.live_check.config(bg=theme["bg"], fg=theme["fg"],
                               activebackground=theme["bg"], selectcolor=theme["log_bg"],
                               highlightthickness=0)
        self.live_check.master.config(bg=theme["bg"])
        self.live_hint.config(bg=theme["bg"], fg=theme["status"])
        style = ttk.Style(self.root)
        style.configure("TLabelframe", background=theme["bg"], bordercolor=theme["accent"])
        style.configure("TLabelframe.Label", background=theme["bg"], foreground=theme["accent"])
        style.configure("TLabel", background=theme["bg"], foreground=theme["fg"])

    def on_theme_change(self, _event=None):
        self.apply_theme(self.theme_box.get())
        self.save_settings()

    @staticmethod
    def select_value(combobox, values, preferred, fallback):
        if preferred in values:
            combobox.set(preferred)
        elif fallback in values:
            combobox.set(fallback)
        elif values:
            combobox.current(0)

    def save_settings(self, _event=None):
        save_config_file({
            "microphone": self.input_box.get(),
            "output": self.output_box.get(),
            "theme": self.theme_box.get(),
            "ultra": bool(self.ultra_var.get()),
            "voice_on": bool(self.voice_var.get()),
            "tone_hz": self.tone_hz,
            "tone_output": self.tone_box.get(),
            "voice_name": self.voice_box.get(),
            "voice_volume": self.volume_scale.get(),
            "voice_rate": self.rate_scale.get(),
            "live_effect": self.live_effect_box.get(),
        })

    def selected_input_index(self):
        name = self.input_box.get()
        for device_name, index in self.input_devices:
            if device_name == name:
                return index
        return None

    def format_hz(self):
        return f"{self.tone_hz} Гц"

    def on_tone_slide(self, position):
        self.tone_hz = slider_to_hz(position)
        self.hz_label.config(text=self.format_hz())

    def selected_tone_index(self):
        name = self.tone_box.get()
        for device_name, index in self.tone_devices:
            if device_name == name:
                return index
        return None

    def toggle_tone(self):
        if self.tone is not None:
            self.stop_tone()
        else:
            self.start_tone()
        self.save_settings()

    def start_tone(self):
        try:
            self.tone = TonePlayer(lambda: self.tone_hz, self.selected_tone_index(),
                                   self.on_tone_error)
            self.tone.start()
            self.tone_check.config(text="Пищать (вкл)")
        except Exception:
            self.tone = None

    def stop_tone(self):
        if self.tone is not None:
            self.tone.stop()
            self.tone = None
        self.tone_var.set(False)
        self.tone_check.config(text="Пищать")

    def on_tone_error(self, message):
        self.ui_queue.put(("tone_error", message))

    def on_tone_device_change(self, _event=None):
        was_on = self.tone is not None
        if was_on:
            self.stop_tone()
            self.tone_var.set(True)
            self.start_tone()
        self.save_settings()

    def toggle_live(self):
        if self.live is not None:
            self.stop_live()
        else:
            self.start_live()
        self.save_settings()

    def start_live(self):
        self.live = LiveChanger(
            lambda: self.live_effect_box.get(),
            self.selected_input_index,
            self.selected_tone_index,
            self.on_live_error,
        )
        self.live.start()
        self.live_check.config(text="Включить (работает)")

    def stop_live(self):
        if self.live is not None:
            self.live.stop()
            self.live = None
        self.live_var.set(False)
        self.live_check.config(text="Включить")

    def on_live_error(self, message):
        self.ui_queue.put(("live_error", message))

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
            self.toggle_button.config(text="■  СТОП", bg="#b3402e",
                                      activebackground="#8f3225", fg="white",
                                      activeforeground="white")
        else:
            theme = THEMES.get(self.theme_box.get(), THEMES["Неон"])
            self.toggle_button.config(text="▶  СТАРТ", bg=theme["btn"],
                                      activebackground=theme["btn_active"],
                                      fg=theme["btn_text"], activeforeground=theme["btn_text"])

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

    def format_rate(self):
        rate = self.rate_scale.get()
        if rate == 0:
            return "норм"
        return ("+" if rate > 0 else "") + str(rate)

    def on_quality_change(self, _value=None):
        self.volume_value.config(text=f"{self.volume_scale.get()}%")
        self.rate_value.config(text=self.format_rate())

    def handle_final(self, text):
        if self.tts is not None and self.tts.speaking.is_set():
            return
        self.ui_queue.put(("log", text))
        if not self.voice_var.get():
            return
        self.tts_queue.put((
            text,
            self.output_box.get(),
            self.ultra_var.get(),
            self.voice_box.get(),
            self.volume_scale.get(),
            self.rate_scale.get(),
        ))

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
                elif kind == "tone_error":
                    self.stop_tone()
                    messagebox.showerror("Ошибка ультра-звука", payload[0])
                elif kind == "live_error":
                    self.stop_live()
                    messagebox.showerror("Ошибка живого режима", payload[0])
        except queue.Empty:
            pass
        self.root.after(100, self.poll_ui)

    def on_close(self):
        self.save_settings()
        self.stop_tone()
        self.stop_live()
        self.stop()
        self.root.after(200, self.root.destroy)


def main():
    root = tk.Tk()
    App(root)
    root.mainloop()


if __name__ == "__main__":
    main()
