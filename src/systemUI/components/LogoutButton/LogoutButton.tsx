"use client";

import { useTranslations } from "next-intl";

import { authClient } from "@/lib/auth-client";
import { logOut } from "@/lib/session-end";

import { Button } from "../Button/Button";

export default function LogoutButton() {
  const t = useTranslations("Auth");

  return (
    <Button
      onClick={() => logOut(() => authClient.signOut())}
      variant="outline"
      size="sm"
    >
      {t("logout")}
    </Button>
  );
}
