#!/bin/bash
# bash araclar/denge/mantik_hepsi.sh <tohum> <adım>: 40 ülke, 8 paralel iş (PAR=2 ile azaltılır); tamamlanmayan süreç temiz sayılmaz
cd "$(dirname "$0")"; export PYTHONIOENCODING=utf-8; UL=$(node -e "import('./motor/motor.mjs').then(M=>console.log(Object.keys(M.PROFILLER).join(' ')))"); mkdir -p sonuc/mantik; rm -f sonuc/mantik/*.txt
for u in $UL; do echo $u; done | xargs -P ${PAR:-8} -I{} bash -c 'node mantik.mjs ./motor/motor.mjs {} '"${1:-1}"' '"${2:-1440}"' > sonuc/mantik/{}.txt 2>&1'
python mantik_ozet.py 'sonuc/mantik/*.txt' $(echo $UL | wc -w)
