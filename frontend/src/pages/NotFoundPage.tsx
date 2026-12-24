import { Button } from "@/components/base/buttons/button";

export function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-4 px-6">
      <h1 className="text-display-sm">Страница не найдена</h1>
      <Button color="secondary" href="/">
        На главную
      </Button>
    </main>
  );
}
