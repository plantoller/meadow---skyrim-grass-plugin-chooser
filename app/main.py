import sys
sys.dont_write_bytecode=True
from atlas import Atlas
from locate import detect
import os,webbrowser,secrets,traceback,threading,urllib.parse
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from library import *
home=Path(__file__).resolve().parent
token='/'+secrets.token_hex(18)+'/'
lock=threading.RLock()

progress={}
def report(step,done,total,detail):
    global progress
    progress=dict(step=step,done=done,total=total,detail=detail)
db=None
visited=threading.Event()
def dispatch(a,x):
    global db
    if a in ('settings','detect'):
        return detect(home,{})
    if a=='atlas':
        if db.atlas is None:db.atlas=Atlas(db,report)
        report(2,0,0,'Matching landscape textures to worldspaces')
        return db.atlas.catalog(x['id'])
    if a=='placement':
        from landscape_plot import payload
        return payload(db.atlas,x['world'],x['indices'],x['plan'])
    if a=='plot':
        from landscape_plot import plot
        return plot(db.atlas,x['world'],x['x'],x['y'],x['width'])
    if a=='terrain':return db.atlas.terrain(x['world'])
    if a=='overview':
        report(4,0,0,'Preparing terrain textures')
        return db.atlas.surface.tile(x['world'],x['id'])
    if a=='detail':return db.atlas.surface.detail(x['world'],x['indices'])
    if a=='layers':return db.atlas.surface.detail(x['world'],x['indices'],True)
    if a=='material':return db.atlas.surface.material(x['id'],x['size'],x.get('crop'))
    if a=='scan':
        Library.loose.cache_clear();Library.thumbnail.cache_clear()
        db=Library(x)

        return dict(list=db.info,all=db.names,warnings=db.warn)
    if a=='select':return db.select(x['sources'],x['extra'])
    if a=='versions':
        result=[]
        for k,r in db.gr.items():
            if r.id!=x['form']:continue
            try:result.append(dict(id=k,paths=list(db.view(k,False)['tex'])))
            except Exception as e:result.append(dict(id=k,paths=[str(e)]))
        return result
    if a=='model':
        k=x['id']
        if x.get('live'):return db.preview(db.winners[db.gr[k].id],True)
        return db.preview(k)
    if a=='browse':
        raw=x.get('path','').strip().strip('"')
        if not raw:
            drives=[str(d) for d in os.listdrives()] if os.name=='nt' else ['/']
            return dict(path='',parent='',folders=drives)
        folder=Path(raw)
        check(folder.is_absolute() and (os.name!='nt' or len(folder.drive)==2),'Choose a local drive or enter an absolute folder path.')
        check('..' not in folder.parts,'Use an absolute folder path.')
        for d in [folder,*folder.parents]:
            check(not d.is_symlink() and not getattr(d,'is_junction',lambda:False)(),'Use a folder without links or junctions.')
        entries=[]
        with os.scandir(folder) as items:
            for item in items:
                try:
                    if item.is_dir(follow_symlinks=False) and not getattr(item,'is_junction',lambda:False)():entries.append(item.name)
                except OSError:continue
        return dict(path=str(folder),parent=str(folder.parent) if folder.parent!=folder else '',folders=sorted(entries,key=str.casefold))
    if a=='export':return db.export(x['plan'],x['out'],x['filename'])
    if a=='exit':threading.Thread(target=server.shutdown).start();return {}
    raise ValueError(a)
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def send(self,b,kind,status=200,src=''):
        self.send_response(status);self.send_header('Content-Type',kind);self.send_header('Content-Length',str(len(b)))
        self.send_header('Cache-Control','no-store');self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Frame-Options','DENY');self.send_header('X-Source',urllib.parse.quote(src))
        self.end_headers();self.wfile.write(b)
    def handle_api(self):
        if self.headers.get('Host')!=host or not self.path.startswith(token):return self.send_error(403)
        a,_,q=self.path[len(token):].partition('?')
        try:
            if self.command=='GET':
                if a=='atlas-progress':return self.send(json.dumps(progress).encode(),'application/json')
                if not a:visited.set()
                if a in ('','view.js','three.min.js','terrain.js','studio.js','field.js','vanilla.js','studio.css'):return self.send((home/(a or 'index.html')).read_bytes(),('text/css' if a.endswith('.css') else 'text/javascript' if a else 'text/html')+'; charset=utf-8')
                if a in ('thumb','img'):
                    with lock:
                        k=urllib.parse.unquote(q)
                        b,src=db.thumbnail(k) if a=='thumb' else db.image(k,True)
                    return self.send(b,'image/png',src=src)
                return self.send_error(404)
            if self.headers.get('Origin')!='http://'+host:return self.send_error(403)
            x=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            if a=='browse':y=dispatch(a,x)
            else:
                with lock:y=dispatch(a,x)
            self.send(json.dumps(y,allow_nan=False).encode(),'application/json')
        except ConnectionError as e:
            print('Local connection interrupted',a,repr(e),flush=True)
            try:self.send(('Local connection interrupted '+str(e)).encode(),'text/plain;charset=utf-8',503)
            except OSError:pass
        except Exception as e:
            if a!='thumb':traceback.print_exc()
            self.send(str(e).encode(),'text/plain;charset=utf-8',400)
    do_GET=do_POST=handle_api
if __name__=='__main__':
    ThreadingHTTPServer.request_queue_size=128
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler);host='127.0.0.1:'+str(server.server_port)
    url='http://'+host+token
    print('Meadow | Grass Plugin Chooser   '+url,flush=True)
    print('If no window opens, paste the address above into your browser or press Enter.',flush=True)
    def launch():
        try:
            if os.name=='nt':os.startfile(url)
            else:webbrowser.open(url)
        except Exception as e:print(e,flush=True)
    def fallback():
        if visited.wait(4):return
        import subprocess
        try:subprocess.Popen(['explorer.exe',url])
        except OSError as e:print(e,flush=True)
    def again():
        while True:
            try:input()
            except (EOFError,OSError):return
            launch()
    if os.name=='nt':
        threading.Thread(target=again,daemon=True).start()
        threading.Thread(target=fallback,daemon=True).start()
    threading.Thread(target=launch,daemon=True).start()
    server.serve_forever()
