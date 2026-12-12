import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { useT } from "@/i18n";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";

export default function NotFoundPage() {
  const t = useT();
  return (
    <Card className="mx-auto mt-16 max-w-md p-10 text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary-strong">
        <Compass className="h-6 w-6" aria-hidden />
      </div>
      <div className="text-[13px] font-semibold tabular-nums text-ink-muted">404</div>
      <h1 className="mt-1 text-[20px] font-semibold text-ink">{t("notFound.title")}</h1>
      <p className="mt-1.5 text-[14px] text-ink-muted">{t("notFound.text")}</p>
      <Link to="/" className={buttonClass("primary", "md", "mt-6")}>
        {t("notFound.home")}
      </Link>
    </Card>
  );
}
