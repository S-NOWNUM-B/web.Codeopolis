import type { ReactNode } from "react";
import { EmptyState } from "@/components/application/empty-state/empty-state";

interface Props {
  art: ReactNode;
  title: string;
  text: string;
  // кнопки действий
  children: ReactNode;
}

// экран вместо содержимого: что случилось и что можно сделать
export function StatusScreen({ art, title, text, children }: Props) {
  return (
    <main className="grid min-h-dvh content-center px-6 py-8">
      <EmptyState size="lg">
        <EmptyState.Header>{art}</EmptyState.Header>
        <EmptyState.Content>
          <EmptyState.Title>{title}</EmptyState.Title>
          <EmptyState.Description>{text}</EmptyState.Description>
        </EmptyState.Content>
        <EmptyState.Footer>{children}</EmptyState.Footer>
      </EmptyState>
    </main>
  );
}
