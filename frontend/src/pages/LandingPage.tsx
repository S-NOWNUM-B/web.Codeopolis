import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { checkRepository } from "@/api/repositories";
import { LandingView } from "@/components/landing-view";

export function LandingPage() {
  const [link, setLink] = useState("");
  const check = useMutation({
    mutationFn: checkRepository,
    // без сети запрос должен упасть сразу, а не ждать её в вечной загрузке
    networkMode: "always",
  });

  function change(next: string) {
    setLink(next);
    // ответ относится к прежней ссылке
    check.reset();
  }

  return (
    <LandingView
      link={link}
      onLinkChange={change}
      onSubmit={() => check.mutate(link)}
      isLoading={check.isPending}
      error={check.error?.message}
      result={
        check.data &&
        `Репозиторий принят: ветка ${check.data.branch}, коммитов ${check.data.commits}`
      }
    />
  );
}
