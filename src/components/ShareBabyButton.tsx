"use client";

import clsx from "clsx";
import { Share2, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect,useState } from "react";

import {
  getPotentialShareUsersAction,
  getSharesAction,
  shareBabyAction,
  unshareBabyAction,
} from "@/app/actions/baby";
import { BabyShare } from "@/lib/services/babies";
import { Button } from "@/systemUI/components/Button/Button";
import { useDangerConfirm } from "@/systemUI/components/DangerConfirm/DangerConfirmProvider";

import styles from "./ShareBabyButton.module.css";

interface ShareBabyButtonProps {
  babyId: string;
  babyName: string;
}

interface PotentialUser {
  id: string;
  name: string;
  email: string;
}

export default function ShareBabyButton({
  babyId,
  babyName,
}: ShareBabyButtonProps) {
  const t = useTranslations("ShareBaby");
  const confirmDanger = useDangerConfirm();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [role, setRole] = useState<"parent" | "caregiver">("caregiver");
  const [shares, setShares] = useState<BabyShare[]>([]);
  const [potentialUsers, setPotentialUsers] = useState<PotentialUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadData = async () => {
    try {
      const [sharesResult, usersResult] = await Promise.all([
        getSharesAction(babyId),
        getPotentialShareUsersAction(babyId),
      ]);
      setShares(sharesResult);
      setPotentialUsers(usersResult);
    } catch (loadError) {
      console.error("Could not load who has access to the baby", loadError);
      setError(t("errorGeneric"));
    }
  };

  useEffect(() => {
    if (isOpen) {
      // Fetches when it runs; nothing is set until the data arrives.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) return;

    setLoading(true);
    setError("");

    const res = await shareBabyAction(babyId, selectedUserId, role);
    if (res.success) {
      setSelectedUserId("");
      loadData();
    } else {
      setError(res.error || t("errorGeneric"));
    }
    setLoading(false);
  };

  const handleUnshare = async (userId: string) => {
    if (
      !(await confirmDanger({
        title: t("confirmRemove"),
        confirmLabel: t("remove"),
      }))
    )
      return;
    setError("");
    const res = await unshareBabyAction(babyId, userId);
    if (!res.success) {
      setError(res.error || t("errorGeneric"));
      return;
    }
    loadData();
  };

  const openModal = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsOpen(true);
  };

  const closeModal = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setIsOpen(false);
    setError("");
    setSelectedUserId("");
  };

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={openModal}
        className={styles.shareButton}
        leftIcon={<Share2 size={16} />}
      >
        {t("button")}
      </Button>

      {isOpen && (
        <div
          className={styles.overlay}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            closeModal();
          }}
        >
          <div
            className={styles.modal}
            onClick={(e) => {
              e.stopPropagation();
            }}
          >
            <div className={styles.header}>
              <h3>{t("title", { name: babyName })}</h3>
              <button className={styles.closeBtn} onClick={closeModal}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleShare} className={styles.form}>
              <div className={styles.inputGroup}>
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  required
                  className={clsx(styles.select, styles.userSelect)}
                >
                  <option value="">{t("selectUser")}</option>
                  {potentialUsers.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name} ({user.email})
                    </option>
                  ))}
                </select>
                <select
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value as "parent" | "caregiver")
                  }
                  className={clsx(styles.select, styles.roleSelect)}
                >
                  <option value="parent">{t("roleParent")}</option>
                  <option value="caregiver">{t("roleCaregiver")}</option>
                </select>
                <Button
                  type="submit"
                  isLoading={loading}
                  size="sm"
                  disabled={!selectedUserId}
                  className={styles.addButton}
                >
                  {t("add")}
                </Button>
              </div>
              {error && <p className={styles.error}>{error}</p>}
            </form>

            <div className={styles.list}>
              <h4>{t("currentAccess")}</h4>
              {shares.length === 0 ? (
                <p className={styles.empty}>{t("noAccess")}</p>
              ) : (
                <ul>
                  {shares.map((share) => (
                    <li key={share.user_id} className={styles.item}>
                      <div className={styles.userInfo}>
                        <span className={styles.userName}>
                          {share.user_name || share.user_email}
                        </span>
                        <span className={styles.userRole}>
                          {share.role === "parent"
                            ? t("roleParent")
                            : t("roleCaregiver")}
                        </span>
                      </div>
                      <button
                        onClick={() => handleUnshare(share.user_id)}
                        className={styles.removeBtn}
                      >
                        <Trash2 size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
