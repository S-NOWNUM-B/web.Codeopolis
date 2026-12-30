import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { analyzeRepository, type Progress } from "@/api/analyses";
import { LandingView } from "@/components/landing-view";

export function LandingPage() {
  const [link, setLink] = useState("");
  const [progress, setProgress] = useState<Progress>();
  const current = useRef<AbortController>(null);
  const analysis = useMutation({
    mutationFn: ({ url, signal }: { url: string; signal: AbortSignal }) =>
      analyzeRepository(url, setProgress, signal),
    // без сети запрос должен упасть сразу, а не ждать её в вечной загрузке
    networkMode: "always",
  });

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
    if (analysis.isPending) return;
    // о загрузке мутация сообщает не сразу: вторая отправка не должна осиротить поток первой
    current.current?.abort();
    current.current = new AbortController();
    setProgress(undefined);
    analysis.mutate({ url: link, signal: current.current.signal });
  }

  return (
    <LandingView
      link={link}
      onLinkChange={change}
      onSubmit={submit}
      isLoading={analysis.isPending}
      progress={progress}
      error={analysis.error?.message}
      result={
        analysis.data &&
        (analysis.data.stale
          ? "Город построен по сохранённой копии: GitHub не отвечает"
          : "Город построен")
      }
    />
  );
}
