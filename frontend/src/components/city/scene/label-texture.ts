import { CanvasTexture, LinearFilter, SRGBColorSpace } from "three";
import type { Tones } from "@/city/scene/paint";
import { fitText, plate } from "./label-fit";

const { height, font: textSize } = plate;
const margins = 48;

export const labelFont = `700 ${textSize}px 'Inter Variable', sans-serif`;

// табличка рисуется сразу в размер экрана: уменьшение видеокартой мылит буквы
// widest: наибольшая ширина в высотах таблички
export function labelTexture(name: string, pixels: number, tones: Tones, widest: number) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (context) context.font = labelFont;
  const measure = (text: string) => context?.measureText(text).width ?? 200;
  const text = fitText(name, widest * height - margins, measure);
  const width = Math.ceil(measure(text) + margins);
  const scale = pixels / height;
  canvas.width = Math.round(width * scale);
  canvas.height = pixels;
  // смена размера холста сбрасывает настройки, поэтому шрифт задаётся повторно
  if (context) {
    context.scale(scale, scale);
    context.fillStyle = tones.label;
    context.strokeStyle = tones.labelEdge;
    context.lineWidth = 4;
    context.beginPath();
    context.roundRect(2, 2, width - 4, height - 4, height / 2);
    context.fill();
    context.stroke();
    context.fillStyle = tones.labelText;
    context.font = labelFont;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, width / 2, height / 2 + 2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  return { texture, ratio: canvas.width / canvas.height };
}
