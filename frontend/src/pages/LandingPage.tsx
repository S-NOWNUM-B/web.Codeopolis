import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { analyzeRepository, type Built, type Progress } from "@/api/analyses";
import { LandingView } from "@/components/landing-view";

// адрес может прислать кто угодно: в поле попадает только пара owner/name
const linkOf = (repo: string | null) =>
  repo && /^[\w.-]+\/[\w.-]+$/.test(repo) ? `https://github.com/${repo}` : "";

export function LandingPage() {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const [link, setLink] = useState(() => linkOf(search.get("repo")));
  const [progress, setProgress] = useState<Progress>();
  const current = useRef<AbortController>(null);
  const analysis = useMutation({
    mutationFn: ({ url, signal }: { url: string; signal: AbortSignal }) =>
      analyzeRepository(url, setProgress, signal),
    // без сети запрос должен упасть сразу, а не ждать её в вечной загрузке
    networkMode: "always",
  });

  // после итога ещё качается страница города
  const busy = analysis.isPending || analysis.isSuccess;

  // уход со страницы закрывает поток
  useEffect(() => () => current.current?.abort(), []);

  function change(next: string) {
    setLink(next);
    // ход и ответ относятся к прежней ссылке
    current.current?.abort();
    setProgress(undefined);
    analysis.reset();
  }

  function submit() {
    if (busy) return;
    // о загрузке мутация сообщает не сразу: вторая отправка не должна осиротить поток первой
    current.current?.abort();
    current.current = new AbortController();
    setProgress(undefined);
    analysis.mutate(
      { url: link, signal: current.current.signal },
      {
        // после смены ссылки и ухода со страницы этот вызов не придёт
        onSuccess: ({ owner, name, stale, analyzedAt }) =>
          void navigate(`/app/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`, {
            state: { stale, analyzedAt } satisfies Built,
          }),
      },
    );
  }

  return (
    <LandingView
      link={link}
      onLinkChange={change}
      onSubmit={submit}
      isLoading={busy}
      progress={progress}
      error={analysis.error?.message}
    />
  );
}
