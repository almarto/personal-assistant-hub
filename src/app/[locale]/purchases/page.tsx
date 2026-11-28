import { getTranslations } from "next-intl/server";

export default async function PurchasesPage() {
  const t = await getTranslations("Purchases");

  return (
    <main>
      <h1>{t("title")}</h1>
      <p>{t("placeholder")}</p>
    </main>
  );
}
