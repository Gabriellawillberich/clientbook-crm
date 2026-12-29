"""Local screenshot recognition. Image bytes travel over stdin, never a path or shell."""
import base64
import binascii
import json
import math
import subprocess
import sys
from threading import BoundedSemaphore

MAX_BYTES = 8 * 1024 * 1024
MAX_REQUEST = 4 * ((MAX_BYTES + 2) // 3) + 1024
_SLOT = BoundedSemaphore(1)

# JavaScript for Automation bridges the system Vision API without requiring
# Xcode or a Python extension. Only this fixed program is executable.
_VISION = r"""
ObjC.import('Foundation')
ObjC.import('ImageIO')
ObjC.import('Vision')
function run() {
    const data = $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile
    const source = $.CGImageSourceCreateWithData(data, null)
    const props = ObjC.deepUnwrap(ObjC.castRefToObject($.CGImageSourceCopyPropertiesAtIndex(source, 0, null)))
    if (!props || !props.PixelWidth || !props.PixelHeight) throw Error('invalid image')
    if (props.PixelWidth * props.PixelHeight > 20000000) return 'large'
    const request = $.VNRecognizeTextRequest.alloc.init
    request.recognitionLanguages = $(['zh-Hans', 'en-US'])
    request.usesLanguageCorrection = false
    const handler = $.VNImageRequestHandler.alloc.initWithDataOrientationOptions(
        data, props.Orientation || 1, $({}))
    if (!handler.performRequestsError($([request]), Ref())) throw Error('recognition failed')
    return JSON.stringify(ObjC.unwrap(request.results).map(function (observation) {
        const box = observation.boundingBox
        return [ObjC.unwrap(observation.topCandidates(1).firstObject.string),
                box.origin.x, 1 - box.origin.y - box.size.height / 2, box.size.height]
    }))
}
"""


def reading_order(boxes):
    """Vision may emit a table column by column. Match baselines before sorting by x."""
    lines = []
    for text, x, y, height in sorted(boxes, key=lambda box: box[2]):
        if not text.strip() or not all(map(math.isfinite, (x, y, height))):
            continue
        if not lines or abs(y - lines[-1][0]) > .55 * min(height, lines[-1][1]):
            lines.append((y, height, []))
        lines[-1][2].append((x, text.strip()))
    return '\n'.join('\t'.join(t for _, t in sorted(row)) for _, _, row in lines)


def recognize(payload):
    encoded = payload.get('image') if isinstance(payload, dict) else None
    if not isinstance(encoded, str) or len(encoded) > MAX_REQUEST - 1024:
        raise ValueError('请选择 8 MB 内的 PNG 或 JPEG 截图')
    try:
        data = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        raise ValueError('无法读取截图，请重新粘贴') from None
    if len(data) > MAX_BYTES or not data.startswith((b'\x89PNG\r\n\x1a\n', b'\xff\xd8\xff')):
        raise ValueError('请选择 8 MB 内的 PNG 或 JPEG 截图')
    if sys.platform != 'darwin':
        raise ValueError('图片识别需要 macOS。也可以复制文字粘贴到识别框。')
    if not _SLOT.acquire(blocking=False):
        raise ValueError('本机正在识别另一张截图，请稍后重试')
    try:
        result = subprocess.run(['/usr/bin/osascript', '-l', 'JavaScript', '-e', _VISION],
                                input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                timeout=45, check=True)
        if result.stdout.strip() == b'large':
            raise ValueError('图片超过 2000 万像素，请裁剪到所需区域')
        boxes = json.loads(result.stdout or b'[]')
        text = reading_order(boxes)
        if not text:
            raise ValueError('没有识别到文字，请裁剪清晰截图或直接粘贴文字')
        return {'text': text}
    except (OSError, subprocess.SubprocessError, json.JSONDecodeError):
        raise ValueError('本机图片识别失败，请换一张清晰截图或直接粘贴文字') from None
    finally:
        _SLOT.release()
