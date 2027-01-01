import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { useNoPageZoom } from "./page-zoom";

const cancelled = (event: Event) => {
  window.dispatchEvent(event);
  return event.defaultPrevented;
};
const pinch = () => new WheelEvent("wheel", { ctrlKey: true, cancelable: true });
// так о щипке сообщает Safari
const gesture = () => new Event("gesturestart", { cancelable: true });

describe("щипок по странице", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("не увеличивает страницу, пока город открыт", () => {
    const { unmount } = renderHook(useNoPageZoom);
    expect([cancelled(pinch()), cancelled(gesture())]).toEqual([true, true]);

    unmount();
    expect([cancelled(pinch()), cancelled(gesture())]).toEqual([false, false]);
  });

  it("уменьшает уже увеличенную страницу", () => {
    vi.stubGlobal("visualViewport", { scale: 2 });
    renderHook(useNoPageZoom);

    expect([cancelled(pinch()), cancelled(gesture())]).toEqual([false, false]);
  });
});
