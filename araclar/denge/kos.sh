#!/bin/bash
# bash araclar/denge/kos.sh <etiket> <tohum> "<tarzlar>" "<ülkeler>" : 10 paralel iş, 20 sezon yaklaşık 75 saniye
cd "$(dirname "$0")"; mkdir -p sonuc; rm -f sonuc/$1_*
for t in $3; do for u in $4; do echo "$u $t"; done; done | xargs -P 10 -L 1 bash -c 'node bot.mjs ./motor/motor.mjs $0 '"$2"' $1 > sonuc/'"$1"'_$0_$1.txt 2> sonuc/'"$1"'_$0_$1.hata'
cat sonuc/$1_*.hata | head -5; node bot_ozet.mjs sonuc/$1_*.txt
