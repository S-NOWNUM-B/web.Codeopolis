import { Input } from "@/components/base/input/input";

export function CityPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-6">
      <section className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-6">
        <h1 className="text-display-xs">Города пока нет</h1>
        <p className="text-muted">Вставьте ссылку на публичный репозиторий GitHub.</p>
        <Input
          label="Ссылка на репозиторий"
          type="url"
          name="repositoryUrl"
          placeholder="https://github.com/owner/repository"
        />
      </section>
    </main>
  );
}
