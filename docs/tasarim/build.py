L=open('../../web/app.html',encoding='utf8').read().split('\n')
s=open('ui-v2.src.html',encoding='utf8').read()
s=s.replace('<!--SPRITE-->','\n'.join(L[21:81]))
open('ui-v2.html','w',encoding='utf8').write(s)
