// дальше этого нажатие считается поворотом, а не выбором дома
const slack = 5;

// сообщает место на холсте, где нужна подсказка, или null, где её быть не должно
export function watchPointer(
  canvas: HTMLElement,
  point: (at: { x: number; y: number } | null) => void,
): () => void {
  let pressed = { x: 0, y: 0 };
  let dragged = false;
  const show = ({ offsetX, offsetY }: MouseEvent) => point({ x: offsetX, y: offsetY });

  const down = ({ clientX, clientY, isPrimary }: PointerEvent) => {
    if (!isPrimary) return;
    pressed = { x: clientX, y: clientY };
    dragged = false;
  };
  const move = (event: PointerEvent) => {
    if (!event.buttons) {
      show(event);
      return;
    }
    // во время перетаскивания подсказка только мешает
    point(null);
    if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > slack) dragged = true;
  };
  const leave = () => point(null);
  // после поворота отпускание не должно открывать подсказку
  const click = (event: MouseEvent) => {
    if (!dragged) show(event);
  };

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("click", click);
  return () => {
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerleave", leave);
    canvas.removeEventListener("click", click);
  };
}
