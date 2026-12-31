import sys, os, io; sys.path.insert(0, 'simge'); from ciz import *
R=f'{KOK}/app/src/main/res'; o=yap(); z=zemin(); z.alpha_composite(o)
os.makedirs(f'{R}/drawable-xxxhdpi',exist_ok=True)
o.resize((432,432),Image.LANCZOS).save(f'{R}/drawable-xxxhdpi/ic_launcher_on.webp',quality=92,method=6)
for ad,b in dict(mdpi=48,hdpi=72,xhdpi=96,xxhdpi=144,xxxhdpi=192).items():
    kirp(z,b,.2).save(f'{R}/mipmap-{ad}/ic_launcher.png',optimize=True); kirp(z,b,.5).save(f'{R}/mipmap-{ad}/ic_launcher_round.png',optimize=True)
q=o.crop(o.getbbox()); m=max(q.size); k=Image.new('RGBA',(m,m)); k.paste(q,((m-q.width)//2,(m-q.height)//2)); k.resize((264,264),Image.LANCZOS).save(f'{KOK}/public/simge.webp',quality=88,method=6)
kirp(z,96,.22).save(f'{KOK}/public/favicon.png',optimize=True)
os.makedirs(f'{KOK}/docs/magaza',exist_ok=True); kirp(z,512,0).convert('RGB').save(f'{KOK}/docs/magaza/simge_512.png',optimize=True)
def w(p,t): io.open(f'{R}/{p}','w',encoding='utf-8',newline='\n').write(t)
w('drawable/ic_launcher_background.xml','''<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient android:type="radial" android:centerX="0.5" android:centerY="0.4" android:gradientRadius="62%p" android:startColor="#1E627A" android:endColor="#051824" />
</shape>
''')
w('drawable/ic_launcher_foreground.xml','''<?xml version="1.0" encoding="utf-8"?>
<bitmap xmlns:android="http://schemas.android.com/apk/res/android" android:src="@drawable/ic_launcher_on" android:gravity="fill" />
''')
# Android 13 tek renkli simge: aynı biçim, 108 birimlik alanda
w('drawable/ic_launcher_tek.xml','''<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <path android:strokeColor="#FFFFFFFF" android:strokeWidth="2.6" android:pathData="M54,26a21,21 0 1,0 0.01,0zM54,26a9.5,21 0 1,0 0.01,0zM34.5,39.5h39M34.5,54.5h39" />
    <path android:fillColor="#FFFFFFFF" android:pathData="M27.5,69h53a1.7,1.7 0 0,1 0,3.4h-53a1.7,1.7 0 0,1 0,-3.4zM29,60h5.4a1.4,1.4 0 0,1 1.4,1.4v6.2h-8.2v-6.2a1.4,1.4 0 0,1 1.4,-1.4zM73.6,60h5.4a1.4,1.4 0 0,1 1.4,1.4v6.2h-8.2v-6.2a1.4,1.4 0 0,1 1.4,-1.4zM54,72.4l10,11.6h1.4v2.6h-22.8v-2.6h1.4z" />
</vector>
''')
for a in ('ic_launcher','ic_launcher_round'): w(f'mipmap-anydpi-v26/{a}.xml','''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_tek" />
</adaptive-icon>
''')
