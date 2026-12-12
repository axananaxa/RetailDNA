import { Link } from "react-router-dom";
import { useT } from "@/i18n";
import { Card } from "@/components/ui/card";

export default function NotFoundPage() {
  const t = useT();
  return (
    <Card className="mx-auto mt-16 max-w-md p-8 text-center">
      <div className="text-[40px] font-semibold tabular-nums text-ink-faint">404</div>
      <h1 className="mt-1 text-[17px] font-semibold text-ink">{t("notFound.title")}</h1>
      <p className="mt-1 text-[13px] text-ink-muted">{t("notFound.text")}</p>
      <Link to="/" className="mt-4 inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white hover:bg-primary-strong">
        {t("notFound.home")}
      </Link>
    </Card>
  );
}
