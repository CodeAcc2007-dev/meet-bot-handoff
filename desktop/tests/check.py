"""Qt, real virtual PulseAudio devices, real local relay, fixture speech and generation providers."""
import json
import os
import subprocess
import sys
import tempfile
import time
import uuid
from contextlib import ExitStack
from pathlib import Path
from urllib.request import urlopen

from PySide6.QtCore import QTimer
from PySide6.QtWidgets import QApplication, QMessageBox

root = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/"desktop"))
from island import Island

app = QApplication([])

def wait(predicate, timeout=10):
    end = time.monotonic()+timeout
    while not predicate():
        app.processEvents()
        if time.monotonic()>end: raise AssertionError("Timed out waiting for desktop state")
        time.sleep(.015)
    app.processEvents()

def fixture_sink(stack):
    name = "meetbot_test_" + uuid.uuid4().hex[:10]
    module = subprocess.check_output(["pactl","load-module","module-null-sink","sink_name="+name],text=True).strip()
    stack.callback(subprocess.run,["pactl","unload-module",module],check=True)
    return name

with ExitStack() as stack:
    directory = stack.enter_context(tempfile.TemporaryDirectory())
    relay = subprocess.Popen(["node",str(root/"desktop/tests/relay.mjs")],stdout=subprocess.PIPE,text=True)
    stack.callback(lambda: (relay.terminate(),relay.wait(timeout=5)))
    port = int(relay.stdout.readline().strip())
    origin = "http://127.0.0.1:" + str(port)
    output = fixture_sink(stack)
    mic = fixture_sink(stack)
    os.environ.update(PULSE_SINK=output,PULSE_SOURCE=mic+".monitor")
    ui = Island(origin,directory)
    ui.initial_position()
    wait(ui.isVisible)
    compact = ui.size()
    assert ui.capture.state == "idle" and ui.capture.process is None
    artifacts = os.environ.get("MEET_BOT_DESKTOP_ARTIFACTS")
    def screenshot(name):
        if artifacts:
            Path(artifacts).mkdir(exist_ok=True,parents=True)
            wait(lambda: ui.reveal_animation.state() != ui.reveal_animation.State.Running)
            app.processEvents()
            ui.grab().save(str(Path(artifacts)/name))
    wait(lambda: ui.docked())
    assert ui.brand.width() >= ui.brand.sizeHint().width()
    screenshot("compact.png")
    ui.open_button.click()
    assert ui.width()>compact.width() and ui.height()>compact.height()
    def wider_menu():
        menu = app.activePopupWidget()
        next(a for a in menu.actions() if a.text() == "Wider view").trigger()
        menu.close()
    QTimer.singleShot(60, wider_menu)
    ui.more.click()
    assert ui.width()==650
    ui.widen()
    for include_mic, destination in [(False, output),(True,mic)]:
        ui.mic.setChecked(include_mic)
        ui.listen.click()
        wait(lambda:ui.capture.state == "live")
        wait(lambda: ui.capture.process.processId() > 0)
        ui.open_button.click()
        play = subprocess.Popen(["paplay","--device="+destination,str(root/"fixtures/mock-call.wav")])
        try:
            wait(lambda: bool(ui.action_id))
        finally:
            play.terminate()
            play.wait(timeout=3)
        assert not ui.compact and ui.cue_id
        data = json.load(urlopen(origin+"/api/sales"))
        meeting = next(m for m in data["meetings"] if m["id"]==ui.meeting_id)
        assert len(meeting["turns"])==2
        assert all(t["speaker"] == ("Call audio" if include_mic else "Desktop audio") for t in meeting["turns"])
        if not include_mic:
            assert data["projects"]==[]
            assert ui.stop_button.isVisible() and not ui.editor.isVisible()
            assert not ui.turn.isVisible()
            screenshot("reply.png")
            ui.review.click()
            assert not ui.cue.isVisible() and not ui.review.isVisible()
            assert ui.editor.isVisible() and ui.back.isVisible()
            ui.editor.setPlainText("Create a fictional applicant review page.")
            ui.on_saved({**meeting,"actions":[*meeting["actions"],{"id":"other","status":"proposed","brief":"Another idea"}]})
            assert ui.action_id != "other" and ui.editor.isVisible()
            assert ui.editor.toPlainText()=="Create a fictional applicant review page."
            ui.back.click()
            assert ui.cue.isVisible() and not ui.editor.isVisible()
            ui.review.click()
            screenshot("review.png")
            ui.approve.click()
            wait(lambda:ui.project_button.isVisible())
            assert ui.project["status"] == "failed"
            def accept():
                dialog=app.activeModalWidget()
                assert isinstance(dialog,QMessageBox) and "fictional applicant" in dialog.informativeText()
                dialog.button(QMessageBox.StandardButton.Yes).click()
            QTimer.singleShot(100,accept)
            ui.project_button.click()
            wait(lambda: ui.project and ui.project["status"]=="ready")
            assert ui.project["brief"]=="Create a fictional applicant review page."
        ui.stop_button.click()
        wait(lambda:ui.capture.state=="idle" and ui.sync.db.execute("SELECT COUNT(*) FROM pending").fetchone()[0]==0)
        record = json.load(urlopen(origin+"/api/sales/meetings/"+ui.meeting_id))
        assert record["endedAt"] and record["summary"]
    ui.close()
print("PASS native sizing, output monitor and optional mic through isolated virtual devices, automatic cues, save, reviewed approval, retry and shutdown.")
