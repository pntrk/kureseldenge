'use strict';
// Kayıtlı pencere konumunu bağlı ekranın çalışma alanına sığdırır: çıkarılan ekran, değişen
// çözünürlük veya ölçek pencereyi görünmez yapmasın; küçük ekranda en küçük boyut da küçülür.
const MINIMUM = Object.freeze({ width: 1280, height: 720 });

function fitBounds(saved, workArea, minimum = MINIMUM) {
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const minWidth = Math.min(minimum.width, workArea.width);
  const minHeight = Math.min(minimum.height, workArea.height);
  const width = clamp(saved.width, minWidth, workArea.width);
  const height = clamp(saved.height, minHeight, workArea.height);
  const hasPosition = Number.isFinite(saved.x) && Number.isFinite(saved.y);
  return {
    x: hasPosition ? clamp(saved.x, workArea.x, workArea.x + workArea.width - width) : undefined,
    y: hasPosition ? clamp(saved.y, workArea.y, workArea.y + workArea.height - height) : undefined,
    width,
    height,
    minWidth,
    minHeight,
  };
}

module.exports = { fitBounds, MINIMUM };
