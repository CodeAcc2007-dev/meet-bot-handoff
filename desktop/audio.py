"""Capture the selected desktop output and optional mic. Stream signed 16-bit mono PCM."""
import json
import os
import shutil
import sqlite3
import subprocess
from uuid import uuid4

from PySide6.QtCore import QObject, QProcess, QTimer, QUrl, Signal
from PySide6.QtWebSockets import QWebSocket


def audio_inputs(include_mic):
    if not shutil.which("pactl") or not shutil.which("ffmpeg"):
        raise RuntimeError("Install FFmpeg with PulseAudio support and the pactl utility.")
    def device(flag):
        return subprocess.check_output(["pactl", flag], text=True, timeout=2).strip()
    monitor = (os.environ.get("PULSE_SINK") or device("get-default-sink")) + ".monitor"
    args = ["-nostdin", "-hide_banner", "-loglevel", "error"]
    def source(name):
        return ["-thread_queue_size", "64", "-f", "pulse", "-name", "Meet Bot", "-fragment_size", "3840", "-i", name]
    args += source(monitor)
    if include_mic:
        args += source(os.environ.get("PULSE_SOURCE") or device("get-default-source"))
        args += ["-filter_complex", "amix=inputs=2:duration=shortest"]
    return args + ["-ac", "1", "-ar", "16000", "-f", "s16le", "pipe:1"]


class Capture(QObject):
    phase = Signal(str, str)
    packet = Signal(dict)
    def __init__(self, origin, sync):
        super().__init__()
        self.origin = origin
        self.sync = sync
        self.socket = None
        self.process = None
        self.meeting = None
        self.state = "idle"
        self.buffer = bytearray()
        self.timer = QTimer(self, interval=10000, singleShot=True)
        self.timer.timeout.connect(lambda: self.end("The speech connection timed out. Start again."))

    def change(self, state, message=""):
        self.state = state
        self.phase.emit(state, message)

    def start(self, title, include_mic, input_args=None):
        if self.socket:
            return
        self.title = title
        self.include_mic = include_mic
        try:
            self.args = input_args if input_args is not None else audio_inputs(include_mic)
        except (RuntimeError, OSError, subprocess.SubprocessError) as err:
            self.change("idle", str(err))
            return
        self.buffer.clear()
        self.meeting = None
        socket = QWebSocket(self.origin, parent=self)
        self.socket = socket
        socket.textMessageReceived.connect(lambda text: self.receive(text) if self.socket is socket else None)
        socket.disconnected.connect(lambda: self.end("Speech disconnected. Saved turns are in Meetings.") if self.socket is socket else None)
        socket.errorOccurred.connect(lambda *_: self.end("Cannot reach transcription. Check the local workspace.") if self.socket is socket else None)
        self.change("connecting")
        self.timer.start(10000)
        socket.open(QUrl(self.origin.replace("http:", "ws:") + "/api/transcription"))

    def receive(self, text):
        packet = json.loads(text)
        kind = packet.get("type")
        if kind == "ready" and self.state == "connecting":
            self.timer.stop()
            self.meeting = str(uuid4())
            try:
                self.sync.start(self.meeting, self.title)
            except sqlite3.Error:
                self.end("Could not save this call locally. Check disk space and start again.")
                return
            process = QProcess(self)
            self.process = process
            process.readyReadStandardOutput.connect(self.audio_ready)
            process.finished.connect(lambda *_: self.input_ended(process))
            process.errorOccurred.connect(lambda *_: self.input_ended(process))
            self.change("live")
            process.start("ffmpeg", self.args)
        elif kind == "turn" and self.meeting:
            try:
                self.sync.turn(self.meeting, {"id": str(uuid4()), "start": packet.get("start", 0),
                               "text": packet["text"], "speaker": "Call audio" if self.include_mic else "Desktop audio"})
            except sqlite3.Error:
                self.end("Could not save the last turn locally. Recording stopped. Check disk space.")
                return
            self.packet.emit(packet)
        elif kind in ("interim", "health"):
            self.packet.emit(packet)
        elif kind == "finished":
            self.end()
        elif kind == "error":
            self.end(packet.get("text", "Speech unavailable."))

    def input_ended(self, process):
        if self.process is process:
            self.end("Audio input stopped. Check your output and microphone settings.")

    def audio_ready(self):
        if not self.process or self.state != "live":
            return
        self.buffer.extend(bytes(self.process.readAllStandardOutput()))
        if self.socket.bytesToWrite() + len(self.buffer) > 96000:
            self.end("Audio delivery fell behind. Start again to reconnect.")
            return
        while len(self.buffer) >= 3200:
            self.socket.sendBinaryMessage(bytes(self.buffer[:3200]))
            del self.buffer[:3200]

    def release_input(self):
        process, self.process = self.process, None
        if process:
            process.kill()
            process.waitForFinished(1000)
            process.deleteLater()

    def stop(self):
        if self.state != "live":
            self.end()
            return
        self.audio_ready()
        if not self.socket:
            return
        self.release_input()
        if self.buffer:
            self.socket.sendBinaryMessage(bytes(self.buffer[:len(self.buffer)//2*2]))
        self.change("finishing")
        self.socket.sendTextMessage('{"type":"finish"}')
        self.timer.start(4500)

    def end(self, message=""):
        self.timer.stop()
        self.release_input()
        socket, self.socket = self.socket, None
        if socket:
            socket.close()
            socket.deleteLater()
        if self.meeting and self.state in ("live", "finishing"):
            try:
                self.sync.end(self.meeting)
            except sqlite3.Error:
                message = "Could not save the final meeting state. Check local disk space."
        self.change("idle", message)
