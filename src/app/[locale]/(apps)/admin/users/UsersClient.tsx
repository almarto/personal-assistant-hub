"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";
import { User } from "@/lib/types/user";
import { Button } from "@/systemUI/components/Button/Button";
import { useDangerConfirm } from "@/systemUI/components/DangerConfirm/DangerConfirmProvider";

import styles from "./page.module.css";
import { UserCard } from "./UserCard";
import { UserForm } from "./UserForm";

interface UsersClientProps {
  initialUsers: User[];
}

export default function UsersClient({ initialUsers }: UsersClientProps) {
  const t = useTranslations("Admin");
  const confirmDanger = useDangerConfirm();
  const router = useRouter();
  const [isCreating, setIsCreating] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  const users = initialUsers;

  const handleEditClick = (user: User) => {
    setEditingUser(user);
    setIsCreating(true);
  };

  const handleCancel = () => {
    setIsCreating(false);
    setEditingUser(null);
  };

  const handleSuccess = () => {
    handleCancel();
    router.refresh();
  };

  const handleDeleteUser = async (userId: string) => {
    if (!(await confirmDanger({ title: t("confirmDelete") }))) return;
    try {
      await authClient.admin.removeUser({
        userId,
      });
      router.refresh();
    } catch (error) {
      console.error("Failed to delete user", error);
    }
  };

  return (
    <div>
      <div className={styles.header}>
        <h2 className={styles.title}>{t("users")}</h2>
        <Button
          size="sm"
          onClick={() => {
            setEditingUser(null);
            setIsCreating(true);
          }}
          leftIcon={<Plus size={16} />}
        >
          {t("createUser")}
        </Button>
      </div>

      {isCreating && (
        <UserForm
          key={editingUser?.id || "create"}
          editingUser={editingUser}
          onCancel={handleCancel}
          onSuccess={handleSuccess}
        />
      )}

      <div className={styles.userGrid}>
        {users.map((user) => (
          <UserCard
            key={user.id}
            user={user}
            handleEditClick={handleEditClick}
            handleDeleteUser={handleDeleteUser}
          />
        ))}
      </div>
    </div>
  );
}
