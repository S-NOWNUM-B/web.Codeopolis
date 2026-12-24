import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { App } from "@/app/App";
import { routes } from "@/app/routes";

describe("мок экрана", () => {
  it("не перезагружает кадр при смене темы", async () => {
    const router = createMemoryRouter(routes, {
      initialEntries: ["/dev/mock/landing?theme=light"],
    });
    render(<App router={router} />);
    const frame = await screen.findByTitle("Мок главного экрана");
    const before = frame.getAttribute("src");

    fireEvent.click(screen.getByRole("link", { name: "Тёмная" }));
    await waitFor(() => expect(router.state.location.search).toContain("theme=dark"));

    expect(frame.getAttribute("src")).toBe(before);
  });
});
