"""Locked preview section: everything in preview/v/ is encrypted, and only the access code opens it.
The code is never stored in this repository. This tool holds no secrets.

  VAULT_CODE="..." python3 _vault/vault.py list
  VAULT_CODE="..." python3 _vault/vault.py add item.json      item.json as below; adds it, or replaces the item with the same id
  VAULT_CODE="..." python3 _vault/vault.py remove <id>
  VAULT_CODE="..." python3 _vault/vault.py page page.json     heading, intro, lists and notes around the items
  VAULT_CODE="old" NEW_CODE="new" python3 _vault/vault.py rotate     new code, new keys, every file encrypted again

item.json: {"id":"road","title":"...","text":"...","points":["..."],"kind":"video"|"image","file":"reel.mp4","poster":"poster.jpg","alt":"...","script":"..."}
Put your watermark on a file before you add it. Needs: pip install cryptography.
Cipher: AES-256-GCM. A random master key encrypts the files; PBKDF2-SHA256 of the code (600,000 rounds) wraps the master key."""
import sys,os,json,secrets,base64,re,struct
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','preview','v'); ITER=600000
b64=lambda b:base64.b64encode(b).decode(); un=base64.b64decode
norm=lambda c:'-'.join(re.findall('[a-z0-9]+',c.lower()))
def derive(code,salt,n): return PBKDF2HMAC(hashes.SHA256(),32,salt,n).derive(norm(code).encode())
def seal(key,data): iv=secrets.token_bytes(12); return iv+AESGCM(key).encrypt(iv,data,None)
def unseal(key,blob): return AESGCM(key).decrypt(blob[:12],blob[12:],None)
def path(n): return os.path.join(D,n)
def new(code):
    os.makedirs(D,exist_ok=True); master=AESGCM.generate_key(256); salt=secrets.token_bytes(16)
    json.dump({'salt':b64(salt),'iter':ITER,'key':b64(seal(derive(code,salt,ITER),master))},open(path('lock.json'),'w')); return master
def unlock(code):
    if not os.path.exists(path('lock.json')): return new(code)
    L=json.load(open(path('lock.json')))
    try: return unseal(derive(code,un(L['salt']),L['iter']),un(L['key']))
    except Exception: sys.exit('That code does not open this section.')
def load(k): return json.loads(unseal(k,open(path('index.bin'),'rb').read())) if os.path.exists(path('index.bin')) else {'page':{},'items':[]}
def save(k,M):
    raw=json.dumps(M,ensure_ascii=False).encode(); raw+=b' '*(-len(raw)%4096); open(path('index.bin'),'wb').write(seal(k,raw))
    keep={'lock.json','index.bin'}|{i[f]['file'] for i in M['items'] for f in('media','poster') if i.get(f)}
    for f in os.listdir(D):
        if f not in keep: os.remove(path(f))
def put(k,f):
    t={'mp4':'video/mp4','jpg':'image/jpeg','jpeg':'image/jpeg','png':'image/png','webp':'image/webp'}[f.rsplit('.',1)[1].lower()]
    n=secrets.token_hex(8)+'.bin'; b=open(f,'rb').read(); open(path(n),'wb').write(seal(k,b)); return {'file':n,'type':t,'size':len(b)+28}
if __name__=='__main__':
    code=os.environ.get('VAULT_CODE') or sys.exit('Set VAULT_CODE first.'); c=sys.argv[1]; k=unlock(code); M=load(k)
    if c=='list': print(json.dumps(M,ensure_ascii=False,indent=1))
    elif c=='add':
        I=json.load(open(sys.argv[2])); b=os.path.dirname(os.path.abspath(sys.argv[2])); f,p=I.pop('file'),I.pop('poster',None); I['media']=put(k,os.path.join(b,f))
        if p: I['poster']=put(k,os.path.join(b,p))
        n=[i['id'] for i in M['items']]
        if I['id'] in n: M['items'][n.index(I['id'])]=I
        else: M['items'].append(I)
        save(k,M); print('added',I['id'])
    elif c=='remove': M['items']=[i for i in M['items'] if i['id']!=sys.argv[2]]; save(k,M)
    elif c=='page': M['page']=json.load(open(sys.argv[2])); save(k,M)
    elif c=='rotate':
        nc=os.environ['NEW_CODE']; old=[(i,f,unseal(k,open(path(i[f]['file']),'rb').read())) for i in M['items'] for f in('media','poster') if i.get(f)]; k=new(nc)
        for i,f,b in old: n=secrets.token_hex(8)+'.bin'; open(path(n),'wb').write(seal(k,b)); i[f]['file']=n
        save(k,M); print('new code set')
