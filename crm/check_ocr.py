"""Exercise the loopback handler without an active service or customer files."""
from base64 import b64encode
from io import BytesIO
import json
import subprocess
from types import SimpleNamespace
from unittest.mock import patch
import ocr
from server import Handler


def request(payload, length=None, token='1'):
    body = json.dumps(payload).encode()
    h = object.__new__(Handler)
    headers = ('POST /api/ocr HTTP/1.0\r\nHost: 127.0.0.1:31415\r\n'
               f'X-GA: {token}\r\nContent-Length: {length or len(body)}\r\n\r\n')
    h.rfile = BytesIO(headers.encode()+body)
    h.wfile = BytesIO()
    h.server = SimpleNamespace(server_port=31415, store=None, feed=None)
    h.client_address = ('127.0.0.1', 0)
    h.handle()
    head, body = h.wfile.getvalue().split(b'\r\n\r\n')
    assert b'Cache-Control: no-store' in head
    return int(head.split()[1]), json.loads(body)


image = b'\x89PNG\r\n\x1a\n' + b'sample'
data = {'image': b64encode(image).decode()}
with patch.object(ocr.sys, 'platform', 'darwin'), patch.object(ocr.subprocess, 'run') as run:
    for bad in [{}, None, {'image': '?'}, {'image': 'YWJj'}]:
        assert request(bad)[0] == 400
    assert request(data, length=ocr.MAX_REQUEST + 1)[0] == 400
    assert request(data, token='')[0] == 403
    run.assert_not_called()
    boxes = [['甲', .1, .2, .05], ['乙', .1, .3, .05],
             ['首行', .45, .193, .05], ['次行', .4, .306, .05]]
    run.return_value.stdout = json.dumps(boxes).encode()
    assert request(data) == (200, {'text': '甲\t首行\n乙\t次行'})
    assert run.call_args.kwargs['input'] == image
    assert data['image'] not in str(run.call_args.args)
    for result in [b'large', b'[]', b'broken']:
        run.return_value.stdout = result
        assert request(data)[0] == 400
    run.side_effect = subprocess.TimeoutExpired('vision', 45)
    assert request(data)[0] == 400
    assert ocr._SLOT.acquire(False)
    try:
        assert request(data)[0] == 400
    finally:
        ocr._SLOT.release()
with patch.object(ocr.sys, 'platform', 'linux'):
    assert request(data)[0] == 400
print('PASS 本机截图路由、无缓存、行序还原、格式与大小限制、空图、超时和并发保护')
