import { useEffect } from "react";

// щипок над кнопками увеличивает всю страницу, а вернуться нечем: над городом прокрутку
// и щипок забирает камера. Уже увеличенную страницу щипок по-прежнему может уменьшить
export function useNoPageZoom() {
  useEffect(() => {
    const cancel = (event: Event) => {
      if ((window.visualViewport?.scale ?? 1) <= 1) event.preventDefault();
    };
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey) cancel(event);
    };
    window.addEventListener("wheel", wheel, { passive: false });
    // Safari сообщает о щипке своими событиями, а не колесом
    window.addEventListener("gesturestart", cancel);
    return () => {
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("gesturestart", cancel);
    };
  }, []);
}
