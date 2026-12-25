import { AlertTriangle } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { IconTile } from "@/components/foundations/icon-tile";
import { StatusScreen } from "@/components/status-screen";

export function CrashPage() {
  return (
    <StatusScreen
      art={<IconTile icon={AlertTriangle} />}
      title="Что-то сломалось"
      text="Ошибка на нашей стороне. Перезагрузка обычно помогает"
    >
      <Button color="secondary" href="/">
        На главную
      </Button>
      <Button onPress={() => window.location.reload()}>Перезагрузить</Button>
    </StatusScreen>
  );
}
