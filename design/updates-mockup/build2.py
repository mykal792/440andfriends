import json,base64,re,os
t=open('upd/template2.html').read()
av={}
for k in [k for k in ['anthony','coyne','gangus','garrett','graham','greg','hayden','scarpitti','schilling','scotty','cam','chipper'] if os.path.exists(f'/home/user/440andfriends/src/data/live/avatars/{k}.svg')]:
    s=open(f'/home/user/440andfriends/src/data/live/avatars/{k}.svg').read()
    s=re.sub(r'<\?xml[^>]*\?>','',s)
    for i in sorted(set(re.findall(r'\sid="([^"]+)"',s)),key=len,reverse=True):
        e=re.escape(i); s=re.sub(r'(\sid=")%s(")'%e,r'\g<1>%s-%s\2'%(k,i),s); s=re.sub(r'(url\(#)%s(\))'%e,r'\g<1>%s-%s\2'%(k,i),s); s=re.sub(r'(href="#)%s(")'%e,r'\g<1>%s-%s\2'%(k,i),s)
    av[k]=s
pills=''.join(f'<a href="#updates"{" class=\"cur\"" if n=="Updates" else ""}>{n}</a>' for n in ['Profiles','Standings','Bonus','Updates','Champions','The Draft','Records','Squid Game'])
t=t.replace('__PILLS__',pills).replace('__AVATARS__',json.dumps(av)).replace('__LOGO__',json.dumps(open('/home/user/440andfriends/src/components/logo.svg').read())).replace('__MBTN__',json.dumps(open('/home/user/440andfriends/src/components/menu-button.svg').read())).replace('__UPDICON__',json.dumps(open('/home/user/440andfriends/src/components/icons/updates.svg').read()))
t=t.replace('__ROTUNDO__',open('rotundo-best.b64').read().strip()).replace('__MADEFOR__',base64.b64encode(open('/home/user/440andfriends/public/fonts/madefor.woff','rb').read()).decode()).replace('__W10__',base64.b64encode(open('upd/week10.jpg','rb').read()).decode())
_sj=json.load(open('/home/user/440andfriends/src/data/live/season.json'));_lj=json.load(open('/home/user/440andfriends/src/data/live/bank-ledger.json'))
_bank={k:[{'week':x.get('week',12),'type':x.get('kind',x['type']),'label':x['label'],'short':{'high':'HS','category':'CAT','dk':'DK','squid':'SQ'}.get(x.get('kind',x['type']),x.get('short','')),'amount':x['amount']} for x in v] for k,v in _sj['bonuses'].items()}
import re as _re
_pg=_re.findall(r"slug: '([^']+)',\s*name: '([^']+)',\s*icon: '([^']+)'", open('/home/user/440andfriends/src/data/pages.js').read())
_tiles=''.join(f'<a class="mtile" href="#" data-page="{sl}" data-name="{nm}"><span class="mbox">{open(f"/home/user/440andfriends/src/components/icons/{ic}.svg").read()}</span><span class="ml">{nm}</span></a>' for sl,nm,ic in _pg)
t=t.replace('__MENUTILES__',_tiles)
t=t.replace('__BANK__',json.dumps(_bank))
t=t.replace('__LAROB__',base64.b64encode(open('fonts/laro-bold.woff','rb').read()).decode()).replace('__LAROM__',base64.b64encode(open('fonts/laro-med.woff','rb').read()).decode()).replace('__MADEFORV__',base64.b64encode(open('fonts/madefor-var.woff','rb').read()).decode())
open('upd/updates-mockup.html','w',encoding='utf-8').write(t); print(len(t)//1024,'KB')
