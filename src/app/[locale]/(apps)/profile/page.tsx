import { getTranslations } from "next-intl/server";

import { redirect } from "@/i18n/routing";
import { getUserAppRoles } from "@/lib/services/user-roles";
import { getSession } from "@/lib/session";
import { Role } from "@/lib/types/roles";
import { User } from "@/lib/types/user";

import styles from "./page.module.css";
import { PasskeysCard } from "./PasskeysCard";
import { ProfileClient } from "./ProfileClient";

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const session = await getSession();

  const { locale } = await params;

  if (!session) {
    return redirect({
      href: {
        pathname: "/auth/signin",
        query: {
          callbackUrl: "/profile",
        },
      },
      locale,
    });
  }

  const t = await getTranslations("Navigation");

  const user = {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    username: (session.user as User).username || "",
    role: session.user.role as Role,
    // The form saves them too, so without them an admin would lose theirs.
    appRoles: await getUserAppRoles(session.user.id),
  };

  return (
    <div>
      <div className={styles.header}>
        <h2 className={styles.title}>{t("profile")}</h2>
      </div>
      <ProfileClient user={user} />
      {/* An admin acting as this user must not add their own passkey. */}
      {!session.session.impersonatedBy && (
        <PasskeysCard username={user.username} />
      )}
    </div>
  );
}
