"""Native, always-on-top sales companion. All service connections are loopback-only."""
import os
import shutil
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

from PySide6.QtCore import QEasingCurve, QLockFile, QPoint, QPropertyAnimation, QSize, Qt, QTimer, QUrl
from PySide6.QtGui import QColor, QDesktopServices, QFont, QGuiApplication, QPainter, QLinearGradient, QPen, QRegion, QTransform
from PySide6.QtNetwork import QLocalServer, QLocalSocket
from PySide6.QtWidgets import (QApplication, QCheckBox, QGraphicsOpacityEffect, QHBoxLayout, QLabel, QLayout,
                               QPlainTextEdit, QPushButton, QMenu, QVBoxLayout, QWidget)

from island_chrome import VoiceMark, glyph, outline
from audio import Capture
from sync import Sync


def label(text="", style=""):
    widget = QLabel(text)
    widget.setTextFormat(Qt.TextFormat.PlainText)
    widget.setWordWrap(True)
    widget.setStyleSheet(style)
    return widget


def button(text, handler, tooltip=None):
    widget = QPushButton(text)
    widget.setCursor(Qt.CursorShape.PointingHandCursor)
    widget.clicked.connect(handler)
    if tooltip:
        widget.setToolTip(tooltip)
        widget.setAccessibleName(tooltip)
    return widget


class Island(QWidget):
    def __init__(self, origin, directory):
        super().__init__(None, Qt.WindowType.Window | Qt.WindowType.FramelessWindowHint | Qt.WindowType.WindowStaysOnTopHint)
        self.origin = origin
        self.sync = Sync(origin, directory)
        self.capture = Capture(origin, self.sync)
        self.sync.saved.connect(self.on_saved)
        self.sync.warning.connect(self.notice)
        self.capture.phase.connect(self.on_phase)
        self.capture.packet.connect(self.on_packet)
        self.setWindowTitle("Meet Bot · Sales companion")
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground)
        self.dock_offset = 0
        self.compact = True
        self.wide = False
        self.cue_id = self.action_id = self.project_id = self.meeting_id = None
        self.closing = False
        self.project = None
        self.project_timer = QTimer(self, interval=2500, singleShot=True)
        self.project_timer.timeout.connect(self.check_project)
        self.drag_start = None
        self.reviewing = False
        self.started_at = None
        self.setStyleSheet("""
          QWidget { color:#25252b; font:14px 'Inter','Noto Sans'; }
          QPushButton { background:transparent; color:#444650; border:1px solid transparent;
                        border-radius:13px; padding:4px 9px; }
          QPushButton:hover { background:rgba(80,82,98,18); }
          QPushButton:focus { border-color:#637ab7; }
          QPushButton:disabled { color:#83858c; }
          QPushButton#primary { background:#303039; color:white; font-weight:550; padding:5px 14px; }
          QPushButton#primary:hover { background:#464651; }
          QPushButton#proposal { background:rgba(105,98,150,18); color:#484459; padding:4px 12px; }
          QPushButton#stop {background:rgba(205,92,87,20);border-radius:13px;}
          QPlainTextEdit { color:#28282f; background:rgba(255,255,255,140); border:1px solid #c7c8cf;
                           border-radius:12px; padding:9px; selection-background-color:#c7d4fb; }
          QPlainTextEdit:focus {border-color:#8091ba;}
          QCheckBox {spacing:8px;}
          QMenu {background:#fbfbfc;color:#25252a;border:1px solid #c7c8ce;padding:4px;}
          QMenu::item {padding:6px 14px;}
          QMenu::item:selected {background:#e8e9f0;}
        """)
        self.stack = QVBoxLayout(self)
        self.stack.setSizeConstraint(QLayout.SizeConstraint.SetNoConstraint)
        self.stack.setContentsMargins(24, 5, 22, 7)
        self.stack.setSpacing(0)
        header = QHBoxLayout()
        header.setSpacing(6)
        self.mark = VoiceMark()
        self.brand = label("Meet Bot", "font-size:14px;font-weight:600;")
        self.brand.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents)
        self.brand.setWordWrap(False)
        self.clock = label("", "font:12px 'DejaVu Sans Mono';color:#676973")
        self.clock.setWordWrap(False)
        self.clock_timer = QTimer(self,interval=1000)
        self.clock_timer.timeout.connect(self.update_clock)
        self.stop_button = self.tool("stop", "Stop listening", self.listen_or_stop)
        self.stop_button.setObjectName("stop")
        self.more = self.tool("more", "More controls", self.show_menu)
        self.open_button = self.tool("expand", "Expand", self.toggle)
        for w in (self.mark,self.brand): header.addWidget(w)
        header.addStretch()
        for w in (self.clock,self.stop_button,self.more,self.open_button): header.addWidget(w)
        self.stack.addLayout(header)
        self.body = QWidget()
        self.fade = QGraphicsOpacityEffect(self.body)
        self.fade.setOpacity(1)
        self.body.setGraphicsEffect(self.fade)
        self.reveal_animation = QPropertyAnimation(self.fade, b"opacity", self)
        self.reveal_animation.setDuration(140)
        self.reveal_animation.setEasingCurve(QEasingCurve.Type.OutCubic)
        self.content = QVBoxLayout(self.body)
        self.content.setContentsMargins(4, 7, 4, 10)
        self.content.setSpacing(8)
        self.stack.addWidget(self.body)
        self.kicker = label("", "font-size:12px;font-weight:550;color:#63656e")
        self.cue = label("Call audio", "font-size:18px;font-weight:500;color:#222329")
        self.source = label("", "font-size:12px;color:#5a5e6a")
        self.turn_id = None
        self.turn = label("", "font-size:14px;color:#62646c")
        self.review = button("Review demo brief  ›", self.toggle_review)
        self.review.setObjectName("proposal")
        self.editor = QPlainTextEdit()
        self.editor.setAccessibleName("Exact brief to send to OpenAI")
        self.editor.setFixedHeight(80)
        self.hint = label("Only the text below will be sent to OpenAI.", "font-size:13px;color:#5e6068")
        self.approve = button("Send to OpenAI", self.approve_brief)
        self.approve.setObjectName("primary")
        self.back = button("Back to call",self.toggle_review)
        self.project_button = button("Open prototype", self.project_action)
        self.mic = QCheckBox("Include my microphone")
        self.disclosure = label("With everyone’s agreement, stream desktop audio to Deepgram. Your microphone, if included, stays active when muted in Meet.", "font-size:13px;color:#555861")
        self.status = label("", "font-size:13px;color:#784d2a")
        self.listen = button("Start listening", self.listen_or_stop)
        self.listen.setObjectName("primary")
        for w in (self.kicker,self.cue,self.source,self.turn,self.disclosure,self.mic,self.hint,self.editor,self.status):
            self.content.addWidget(w)
        actions = QHBoxLayout()
        actions.setContentsMargins(0, 0, 0, 0)
        for w in (self.review,self.project_button,self.listen,self.back): actions.addWidget(w)
        actions.addStretch()
        actions.addWidget(self.approve)
        self.content.addLayout(actions)
        self.body.hide()
        self.reflow()

    def tool(self, icon, name, handler):
        control = button("", handler, name)
        control.setIcon(glyph(icon))
        control.setIconSize(QSize(18,18))
        control.setFixedSize(27,27)
        control.setStyleSheet("padding:0;")
        return control

    def show_menu(self):
        menu = QMenu(self)
        if self.turn_id: menu.addAction("Review with AI…", self.open_coaching)
        menu.addAction("Open meeting" if self.meeting_id else "Open workspace", self.open_workspace)
        menu.addAction("Standard width" if self.wide else "Wider view", self.widen)
        menu.addSeparator()
        menu.addAction("Close companion", self.close)
        menu.exec(self.more.mapToGlobal(QPoint(0,self.more.height())))

    def update_clock(self):
        elapsed = int(time.monotonic()-self.started_at) if self.started_at else 0
        self.clock.setText(f"{elapsed//60}:{elapsed%60:02}")

    def docked(self):
        return self.y() <= self.screen().availableGeometry().top()+self.dock_offset+2

    def initial_position(self):
        screen = next((s for s in QGuiApplication.screens() if s.name().lower().startswith(("edp","lvds"))), QGuiApplication.primaryScreen()) or self.screen()
        rect = screen.availableGeometry()
        self.move(rect.center().x() - self.width() // 2, rect.top())
        self.show()
        # KWin reserves a panel on some outputs while Qt reports the full screen as usable.
        def measure_dock():
            self.dock_offset = max(0, min(48, self.y() - rect.top()))
            self.update()
            if hasattr(self, "blur_timer"): self.blur_timer.start()
        QTimer.singleShot(65, measure_dock)
        if QGuiApplication.platformName() == "xcb" and shutil.which("xprop"):
            # KWin supports the X11 blur-behind region property on this XWayland surface.
            self.blur_timer = QTimer(self, interval=80, singleShot=True)
            self.blur_timer.timeout.connect(self.request_blur)
            self.blur_timer.start()

    def request_blur(self):
        ratio = self.devicePixelRatioF()
        shape = QTransform().scale(ratio, ratio).map(outline(self.width(),self.height(),self.docked()))
        region = QRegion(shape.toFillPolygon().toPolygon())
        values = ",".join(str(v) for rect in region for v in (rect.x(),rect.y(),rect.width(),rect.height()))
        subprocess.run(["xprop","-id",hex(int(self.winId())),"-f","_KDE_NET_WM_BLUR_BEHIND_REGION","32c","-set","_KDE_NET_WM_BLUR_BEHIND_REGION",values],capture_output=True,timeout=1)

    def moveEvent(self,event):
        super().moveEvent(event)
        self.update()
        if hasattr(self,"blur_timer"): self.blur_timer.start()

    def resizeEvent(self, event):
        super().resizeEvent(event)
        if hasattr(self,"blur_timer"):
            self.blur_timer.start()

    def paintEvent(self, _):
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing)
        fill = QLinearGradient(0,0,0,self.height())
        fill.setColorAt(0,QColor(255,255,255,240))
        fill.setColorAt(1,QColor(246,246,250,217))
        painter.setBrush(fill)
        painter.setPen(QPen(QColor(110,113,128,62),1))
        painter.drawPath(outline(self.width(),self.height(),self.docked()))

    def mousePressEvent(self, event):
        if event.button() == Qt.MouseButton.LeftButton and event.position().y() < 44:
            if not self.windowHandle().startSystemMove():
                self.drag_start = event.globalPosition().toPoint() - self.pos()

    def mouseMoveEvent(self, event):
        if self.drag_start is not None:
            self.move(event.globalPosition().toPoint() - self.drag_start)

    def mouseReleaseEvent(self, _):
        self.drag_start = None

    def reflow(self):
        center, top = self.geometry().center().x(), self.y()
        area = self.screen().availableGeometry()
        live = self.capture.state == "live"
        idle = self.capture.state == "idle"
        editing = self.reviewing and bool(self.action_id)
        cue_view = not editing
        self.more.setVisible(not self.compact)
        self.clock.setVisible(live)
        self.stop_button.setVisible(live)
        self.mark.live = live
        self.mark.update()
        self.kicker.setText("Demo brief" if editing else "Case reference" if self.source.text() else "Try asking")
        self.kicker.setVisible(editing or bool(self.cue_id))
        self.cue.setVisible(cue_view)
        self.source.setVisible(cue_view and bool(self.source.text()))
        self.turn.setVisible(cue_view and live and not self.cue_id and bool(self.turn.text()))
        self.review.setVisible(cue_view and bool(self.action_id))
        self.editor.setVisible(editing)
        self.hint.setVisible(editing)
        self.back.setVisible(editing)
        self.approve.setVisible(editing)
        self.mic.setVisible(cue_view and idle)
        self.disclosure.setVisible(cue_view and idle)
        self.listen.setVisible(cue_view and self.capture.state in ("idle","connecting"))
        self.project_button.setVisible(cue_view and bool(self.project and self.project.get("status") in ("ready","failed")))
        width = min((258 if live else 186) if self.compact else 650 if self.wide else 458, area.width())
        self.setFixedWidth(width)
        self.stack.activate()
        height = 39 if self.compact else max(95, self.stack.totalHeightForWidth(width))
        self.setFixedHeight(min(height, area.height()))
        self.move(max(area.left(), min(center - width//2,area.right()-width+1)), max(area.top(), min(top, area.bottom()-self.height()+1)))

    def toggle(self):
        self.compact = not self.compact
        self.body.setVisible(not self.compact)
        state = "Expand" if self.compact else "Collapse"
        self.open_button.setIcon(glyph(state.lower()))
        self.open_button.setAccessibleName(state)
        self.open_button.setToolTip(state)
        self.reflow()
        if not self.compact: self.fade_in()

    def fade_in(self):
        self.reveal_animation.stop()
        self.reveal_animation.setStartValue(.65)
        self.reveal_animation.setEndValue(1.)
        self.reveal_animation.start()

    def keyPressEvent(self, event):
        if event.key() == Qt.Key.Key_Escape and not self.compact:
            if self.reviewing: self.toggle_review()
            else: self.toggle()
            event.accept()
            return
        super().keyPressEvent(event)

    def widen(self):
        self.reveal()
        self.wide = not self.wide
        self.reflow()

    def reveal(self):
        if self.compact:
            self.toggle()

    def notice(self, message):
        self.status.setText(message)
        self.status.setVisible(bool(message))
        if message:
            self.reveal()
        self.reflow()

    def listen_or_stop(self):
        if self.capture.state == "idle":
            self.capture.start("Sales call · " + datetime.now().strftime("%d %b, %H:%M"), self.mic.isChecked())
        else:
            self.capture.stop()

    def on_phase(self, state, message):
        self.listen.setEnabled(state != "finishing")
        self.listen.setText({"idle":"Start listening","connecting":"Cancel","live":"Stop listening","finishing":"Saving…"}[state])
        if state == "live":
            self.started_at = time.monotonic()
            self.update_clock()
            self.clock_timer.start()
        else:
            self.clock_timer.stop()
        self.mic.setVisible(state == "idle")
        self.disclosure.setVisible(state == "idle")
        self.brand.setText("Listening" if state == "live" else "Meet Bot")
        if state == "connecting":
            self.meeting_id = self.cue_id = self.action_id = self.project_id = None
            self.project = None
            self.project_timer.stop()
            self.turn_id = None
            self.reviewing = False
            self.source.clear()
            self.turn.clear()
            self.project_button.hide()
            self.cue.setText("Connecting to speech…")
            self.kicker.setText("SALES CALL")
            for w in (self.editor,self.approve,self.review,self.source,self.turn): w.hide()

        elif state == "live":
            self.meeting_id = self.capture.meeting

            self.cue.setText("Listening for the client’s question")
        elif state == "idle" and not self.cue_id:
            self.cue.setText("Ready to listen")
        self.notice(message)
        if self.closing and state == "idle":
            QTimer.singleShot(0,self.close)

    def on_packet(self, packet):
        if packet["type"] == "health":
            self.notice(packet.get("text",""))
        else:
            self.turn.setText(packet.get("text","")[:380])
            self.turn.show()
            self.reflow()

    def on_saved(self, meeting):
        if meeting.get("id") != self.meeting_id:
            return
        turns = meeting.get("turns",[])
        if turns:
            self.turn_id = turns[-1]["id"]

        cues = meeting.get("suggestions",[])
        if cues and cues[-1]["id"] != self.cue_id:
            cue = cues[-1]
            self.cue_id = cue["id"]
            self.kicker.setText("AGENCY KNOWLEDGE" if cue.get("source") else "SUGGESTED REPLY")
            self.cue.setText(cue["text"] if len(cue["text"]) <= 460 else cue["text"][:457].rstrip()+"…")
            self.source.setText((cue.get("source") or {}).get("title",""))
            self.source.setVisible(bool(self.source.text()))
            self.reveal()
        pending = [action for action in meeting.get("actions", []) if action["status"] == "proposed"]
        action = pending[-1] if pending else None
        if self.reviewing:
            action = next((a for a in pending if a["id"] == self.action_id), action)
        new_id = action and action["id"]
        if new_id != self.action_id:
            self.action_id = new_id
            self.reviewing = False
            self.review.setVisible(bool(action))
            self.editor.hide()
            self.approve.hide()
            if action:
                self.editor.setPlainText(action["brief"])
                self.review.setText("Review demo brief  ›")
                self.reveal()
        if self.status.text().endswith("queued on this device."):
            self.notice("")
        self.reflow()

    def toggle_review(self):
        self.reviewing = not self.reviewing
        self.reflow()
        if self.reviewing: self.editor.setFocus()
        self.fade_in()

    def approve_brief(self):
        brief = self.editor.toPlainText().strip()
        if not self.action_id or not brief:
            self.notice("Enter the exact brief to send.")
            return
        meeting, action = self.meeting_id,self.action_id
        self.approve.setEnabled(False)
        def complete(project,error):
            self.approve.setEnabled(True)
            if self.meeting_id != meeting or self.action_id != action:
                return
            if error:
                self.notice(error)
                return
            self.action_id = None
            self.reviewing = False
            self.editor.hide()
            self.approve.hide()
            self.review.hide()
            self.project = project
            self.project_id = project["id"]
            self.notice("Build queued. Listening can continue.")
            self.project_timer.start()
        self.sync.request(f"/api/sales/meetings/{meeting}/actions/{action}/approve",{"approved":True,"brief":brief},complete)

    def check_project(self):
        project_id = self.project_id
        if not project_id:
            return
        def complete(data,error):
            if self.project_id != project_id:
                return
            if error:
                self.notice(error)
                self.project_timer.start()
                return
            project = next((p for p in data.get("projects",[]) if p["id"] == project_id),None)
            if not project:
                self.notice("The project is unavailable. Open the meeting record.")
                return
            self.project = project
            if project["status"] == "ready":
                self.project_button.setText("Open prototype ↗")
                self.project_button.show()
                self.notice("Your prototype is ready.")
            elif project["status"] == "failed":
                self.project_button.setText("Review & retry build")
                self.project_button.show()
                self.notice(project.get("error","Build failed. Review the approved brief."))
            else:
                self.project_timer.start()
        self.sync.request("/api/sales",None,complete)

    def project_action(self):
        if not self.project:
            return
        if self.project["status"] == "ready":
            QDesktopServices.openUrl(QUrl(self.origin + "/#demo/" + self.project_id))
        else:
            # Retrying is a new outbound call. The rep sees and confirms the exact approved payload.
            from PySide6.QtWidgets import QMessageBox
            dialog = QMessageBox(self)
            dialog.setWindowTitle("Retry prototype")
            dialog.setTextFormat(Qt.TextFormat.PlainText)
            dialog.setText("Resend this brief to OpenAI?")
            dialog.setInformativeText(self.project["brief"])
            dialog.setStandardButtons(QMessageBox.StandardButton.Cancel | QMessageBox.StandardButton.Yes)
            dialog.setDefaultButton(QMessageBox.StandardButton.Cancel)
            if dialog.exec() != QMessageBox.StandardButton.Yes:
                return
            project = self.project
            def complete(data,error):
                if project["id"] != self.project_id:
                    return
                if error:
                    self.notice(error)
                else:
                    self.project = data
                    self.project_button.hide()
                    self.notice("Build queued for retry.")
                    self.project_timer.start()
            self.sync.request(f"/api/sales/meetings/{project['meetingId']}/actions/{project['actionId']}/approve",
                              {"approved":True,"retry":True,"brief":project["brief"]}, complete)

    def open_coaching(self):
        if self.meeting_id and self.turn_id:
            QDesktopServices.openUrl(QUrl(self.origin + "/#record/" + self.meeting_id + "/" + self.turn_id))

    def open_workspace(self):
        suffix = "#record/" + self.meeting_id if self.meeting_id else "#projects"
        QDesktopServices.openUrl(QUrl(self.origin + "/" + suffix))

    def closeEvent(self, event):
        if self.capture.state != "idle":
            event.ignore()
            self.closing = True
            if self.capture.state != "finishing":
                self.capture.stop()
        else:
            event.accept()


def main():
    app = QApplication(sys.argv)
    app.setApplicationName("Meet Bot")
    app.setDesktopFileName("alphacode-meet-bot")
    app.setFont(QFont("IBM Plex Sans",10))
    directory = Path(os.environ.get("XDG_DATA_HOME", Path.home()/".local/share")) / "meet-bot"
    directory.mkdir(mode=0o700,parents=True,exist_ok=True)
    lock = QLockFile(str(directory/"desktop.lock"))
    name = "alphacode-meet-bot-" + str(os.getuid())
    if not lock.tryLock(0):
        peer = QLocalSocket()
        peer.connectToServer(name)
        if peer.waitForConnected(1000):
            peer.write(b"show"); peer.flush(); peer.waitForBytesWritten(300)
        return
    island = Island("http://127.0.0.1:4173",directory)
    island.initial_position()
    server = QLocalServer()
    server.setSocketOptions(QLocalServer.SocketOption.UserAccessOption)
    QLocalServer.removeServer(name)
    if server.listen(name):
        def focus():
            peer = server.nextPendingConnection()
            peer.close()
            peer.deleteLater()
            island.show()
            island.raise_()
            island.reveal()
        server.newConnection.connect(focus)
    app.exec()


if __name__ == "__main__":
    main()
