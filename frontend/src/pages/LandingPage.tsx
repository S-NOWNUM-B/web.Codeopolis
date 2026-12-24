import { Button } from "@/components/base/buttons/button";

export function LandingPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col items-start justify-center gap-6 px-6">
      <h1 className="text-display-md md:text-display-lg">Codeopolis</h1>
      <p className="text-lg text-muted">
        Git-репозиторий как 3D-город, который растёт вместе с историей коммитов.
      </p>
      <Button size="lg" href="/app">
        Построить город
      </Button>
    </main>
  );
}
