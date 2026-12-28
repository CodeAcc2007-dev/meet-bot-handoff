"""Drawing and controls for the frameless Meet Bot window."""
from PySide6.QtCore import QPointF, QRectF, Qt
from PySide6.QtGui import QColor, QIcon, QPainter, QPainterPath, QPen, QPixmap, QLinearGradient
from PySide6.QtWidgets import QWidget


def glyph(name):
    pix = QPixmap(40, 40)
    pix.fill(Qt.GlobalColor.transparent)
    p = QPainter(pix)
    p.setRenderHint(QPainter.RenderHint.Antialiasing)
    p.scale(2, 2)
    pen = QPen(QColor("#51535b"), 1.7, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap, Qt.PenJoinStyle.RoundJoin)
    p.setPen(pen)
    if name == "more":
        p.setBrush(pen.color())
        p.setPen(Qt.PenStyle.NoPen)
        for x in [4.5, 10, 15.5]:
            p.drawEllipse(QPointF(x, 10), 1.35, 1.35)
    elif name == "stop":
        p.setPen(Qt.PenStyle.NoPen)
        p.setBrush(QColor("#b44240"))
        p.drawRoundedRect(QRectF(5.5, 5.5, 9, 9), 2.5, 2.5)
    else:
        offset = 1 if name == "expand" else -1
        path = QPainterPath(QPointF(5, 10-2*offset))
        path.lineTo(10, 10+2.3*offset)
        path.lineTo(15, 10-2*offset)
        p.drawPath(path)
    p.end()
    pix.setDevicePixelRatio(2)
    return QIcon(pix)


class VoiceMark(QWidget):
    """A status mark; its color indicates capture, not microphone amplitude."""
    def __init__(self):
        super().__init__()
        self.live = False
        self.setFixedSize(24, 22)
        self.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents)

    def paintEvent(self, _):
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        grad = QLinearGradient(2, 0, 22, 0)
        grad.setColorAt(0, QColor("#8867e1" if self.live else "#535561"))
        grad.setColorAt(1, QColor("#5166cc" if self.live else "#747684"))
        p.setBrush(grad)
        p.setPen(Qt.PenStyle.NoPen)
        for i, h in enumerate((6, 13, 20, 11, 6)):
            p.drawRoundedRect(QRectF(1+i*4.5, 11-h/2, 2.8, h), 1.4, 1.4)


def outline(width, height, docked):
    rect = QRectF(.6, .6, width-1.2, height-1.2)
    path = QPainterPath()
    if not docked:
        path.addRoundedRect(rect.adjusted(4, 0, -4, 0), 22, 22)
        return path
    w, h = rect.right(), rect.bottom()
    flare, side, radius = 10, 10.5, min(25, h*.48)
    path.moveTo(.6, .6)
    path.lineTo(w, .6)
    path.cubicTo(w-flare*.7, 1, w-side, 4, w-side, 12)
    path.lineTo(w-side, h-radius)
    path.quadTo(w-side, h, w-side-radius, h)
    path.lineTo(side+radius, h)
    path.quadTo(side, h, side, h-radius)
    path.lineTo(side, 12)
    path.cubicTo(side, 4, flare*.7, 1, .6, .6)
    path.closeSubpath()
    return path
