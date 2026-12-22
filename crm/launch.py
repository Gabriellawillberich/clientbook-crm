"""Double-click entry point. Reuse Chrome's normal Default profile."""
import sys,threading,time,os,subprocess,json
from pathlib import Path
from urllib.request import build_opener,ProxyHandler
import server
from feed import NoRedirect
url='http://127.0.0.1:17862/'
def ready():
 try:
  with build_opener(ProxyHandler({}),NoRedirect).open(url+'api/health',timeout=2) as r:
   info=json.loads(r.read(1024))
   return info.get('app')=='ClientBook' and info.get('ready') is True
 except Exception:return False
def show():
 print('本机看板  '+url,flush=True)
 chrome=Path('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
 profile=Path.home()/'Library/Application Support/Google/Chrome/Default'
 if chrome.is_file() and profile.is_dir():
  try:
   subprocess.Popen([str(chrome),'--profile-directory=Default',url],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True)
   return
  except OSError:pass
 print('请在Chrome 中打开上方地址。')
def wait_for_service():
 for _ in range(60):
  time.sleep(1)
  if ready():show();return
 print('看板未就绪，请检查上面的服务提示。')
if __name__=='__main__':
 os.environ.pop('GA_PORT',None)
 if '--check' in sys.argv:print('服务已启动' if ready() else '服务未运行')
 elif ready():show()
 else:
  threading.Thread(target=wait_for_service,daemon=True).start()
  server.main()

