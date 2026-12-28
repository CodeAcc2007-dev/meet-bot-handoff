"""Local JSON API and an ordered, retryable transcript outbox. Audio never enters SQLite."""
import json
import os
import sqlite3
from pathlib import Path

from PySide6.QtCore import QObject, QTimer, QUrl, Signal
from PySide6.QtNetwork import QNetworkAccessManager, QNetworkReply, QNetworkRequest


class Sync(QObject):
    saved = Signal(dict)
    warning = Signal(str)

    def __init__(self, origin, directory):
        super().__init__()
        self.origin = origin
        self.http = QNetworkAccessManager(self)
        self.http.setTransferTimeout(8000)
        Path(directory).mkdir(parents=True, exist_ok=True, mode=0o700)
        path = Path(directory) / "desktop-outbox.sqlite"
        self.db = sqlite3.connect(path)
        os.chmod(path, 0o600)
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS pending(seq INTEGER PRIMARY KEY, path TEXT, payload TEXT);
            CREATE TABLE IF NOT EXISTS live(id TEXT PRIMARY KEY);
        """)
        for (meeting,) in self.db.execute("SELECT id FROM live").fetchall():
            self.end(meeting, schedule=False)
        self.busy = False
        self.retry = QTimer(self, interval=3500, singleShot=True)
        self.retry.timeout.connect(self.drain)
        QTimer.singleShot(0, self.drain)

    def request(self, path, payload, done):
        request = QNetworkRequest(QUrl(self.origin + path))
        if payload is None:
            reply = self.http.get(request)
        else:
            request.setHeader(QNetworkRequest.KnownHeaders.ContentTypeHeader, "application/json")
            reply = self.http.post(request, json.dumps(payload).encode())

        def finished():
            try:
                data = json.loads(bytes(reply.readAll()))
            except (ValueError, UnicodeError):
                data = {}
            error = None
            if reply.error() != QNetworkReply.NetworkError.NoError:
                error = data.get("error") or "Cannot reach the local sales workspace."
            reply.deleteLater()
            done(data, error)
        reply.finished.connect(finished)

    def add(self, path, data):
        self.db.execute("INSERT INTO pending(path,payload) VALUES(?,?)", (path, json.dumps(data)))

    def start(self, meeting, title):
        with self.db:
            self.db.execute("INSERT INTO live VALUES(?)", (meeting,))
            self.add("/api/sales/meetings", {"id": meeting, "title": title})
        self.drain()

    def turn(self, meeting, data):
        with self.db:
            self.add(f"/api/sales/meetings/{meeting}/turns", data)
        self.drain()

    def end(self, meeting, schedule=True):
        with self.db:
            self.add(f"/api/sales/meetings/{meeting}/end", {})
            self.db.execute("DELETE FROM live WHERE id=?", (meeting,))
        if schedule:
            self.drain()

    def drain(self):
        if self.busy:
            return
        row = self.db.execute("SELECT seq,path,payload FROM pending ORDER BY seq LIMIT 1").fetchone()
        if not row:
            return
        seq, path, payload = row
        self.busy = True

        def complete(data, error):
            self.busy = False
            if error:
                self.warning.emit(f"{error} Final turns are queued on this device.")
                self.retry.start()
                return
            with self.db:
                self.db.execute("DELETE FROM pending WHERE seq=?", (seq,))
            self.saved.emit(data)
            self.drain()
        self.request(path, json.loads(payload), complete)
