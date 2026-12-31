# hamle_olc.mjs içindeki oyuncu tarzlarını modül olarak ayırır (elle kopya tutulmasın)
L=$(grep -n '^const BOY' hamle_olc.mjs | cut -d: -f1)
mkdir -p sonuc; { echo "const M = await import(process.env.MOTOR ?? './motor/motor.mjs');"; sed -n "3,$((L-1))p" hamle_olc.mjs; echo 'export { M, TARZ, HAMLE, ortak, isYap, hafif, emirSec, baris, uret, arastir, cevre, anlasYap };'; } > sonuc/tarz.mjs
sed -i "s#'./motor/motor.mjs'#'../motor/motor.mjs'#" sonuc/tarz.mjs
