"use client";

import clsx from "clsx";
import { useTranslations } from "next-intl";
import type { KeyboardEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";

import { saveHubLayoutAction } from "@/app/actions/hub";
import type { HubCardId } from "@/lib/hub/cards";
import type { HubLayout } from "@/lib/hub/layout";
import {
  completeLayout,
  hideCard,
  moveCard,
  showCard,
} from "@/lib/hub/layout";
import { createLayoutSaver } from "@/lib/hub/layout-saver";

import { HubCard } from "./HubCard";
import styles from "./HubCards.module.css";
import { useCardDrag } from "./use-card-drag";

/** How many places each arrow key moves a card. */
const ARROW_STEPS: Record<string, number | undefined> = {
  ArrowLeft: -1,
  ArrowUp: -1,
  ArrowRight: 1,
  ArrowDown: 1,
};

interface HubCardsProps {
  /** Null if the user's layout could not be read. */
  initialLayout: HubLayout | null;
  /** The cards of the apps the user can open. */
  available: HubCardId[];
}

/** The apps of the home page, which the user can reorder and hide. */
export function HubCards({ initialLayout, available }: HubCardsProps) {
  const t = useTranslations("HomePage");
  const launcherT = useTranslations("Launcher");
  const hintId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  /** What to focus once a card has moved, since moving it drops the focus. */
  const focusNext = useRef<string | null>(null);

  const [knownLayout, setKnownLayout] = useState(initialLayout);
  const [isEditing, setIsEditing] = useState(false);
  const [hasSaveError, setHasSaveError] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [saver] = useState(() =>
    createLayoutSaver({
      saved: initialLayout,
      save: saveHubLayoutAction,
      onFailure: (lastSaved) => {
        setKnownLayout(lastSaved);
        setHasSaveError(true);
      },
      onRefresh: setKnownLayout,
    })
  );

  // Without the user's layout, the cards open but cannot be edited: saving a
  // change to the default order would replace the user's own.
  const canEdit = knownLayout !== null;
  const layout = knownLayout ?? completeLayout(null, available);
  const visible = layout.visible.filter((id) => available.includes(id));
  const hidden = layout.hidden.filter((id) => available.includes(id));

  // The browser can open its old copy of the page and get the new one after.
  useEffect(() => {
    if (initialLayout) saver.refresh(initialLayout);
  }, [initialLayout, saver]);

  useEffect(() => {
    if (!focusNext.current) return;
    const element = sectionRef.current?.querySelector<HTMLElement>(
      focusNext.current
    );
    focusNext.current = null;
    element?.focus({ preventScroll: true });
    // Only for the keyboard: after a tap, the page would jump to the card.
    if (element?.matches(":focus-visible")) {
      element.scrollIntoView({ block: "nearest" });
    }
  }, [knownLayout]);

  const change = (next: HubLayout) => {
    if (next === layout) return;
    setKnownLayout(next);
    setHasSaveError(false);
    saver.requestSave(next);
  };

  const toggle = (id: HubCardId, isHidden: boolean) => {
    focusNext.current = `[data-card="${id}"] button`;
    change(isHidden ? showCard(layout, id) : hideCard(layout, id));
  };

  const { drag, listRef, onPointerDown, isPressed } = useCardDrag({
    layout: knownLayout,
    isEditing,
    onHold: () => setIsEditing(true),
    onDrop: (id, target) => change(moveCard(layout, id, target)),
  });

  const handleCardKeyDown = (id: HubCardId, event: KeyboardEvent) => {
    const step = ARROW_STEPS[event.key];
    if (!isEditing || !step) return;
    event.preventDefault();

    const position = visible.indexOf(id) + step;
    const target = visible[position];
    if (!target) return;
    focusNext.current = `[data-card="${id}"] a`;
    change(moveCard(layout, id, target));
    setAnnouncement(
      t("moved", {
        app: launcherT(`${id}.title`),
        position: position + 1,
        total: visible.length,
      })
    );
  };

  return (
    <section
      ref={sectionRef}
      onKeyDown={(event) => {
        // During a drag, Escape only cancels the drag.
        if (event.key === "Escape" && !isPressed()) setIsEditing(false);
      }}
    >
      <div className={styles.header}>
        <h2 className={styles.heading}>{t("apps")}</h2>
        {canEdit && (
          <button
            type="button"
            className={clsx(styles.editButton, isEditing && styles.doneButton)}
            onClick={() => setIsEditing(!isEditing)}
          >
            {t(isEditing ? "done" : "edit")}
          </button>
        )}
      </div>

      {!canEdit && <p className={styles.notice}>{t("loadError")}</p>}

      {hasSaveError && (
        <p role="alert" className={styles.error}>
          {t("saveError")}
        </p>
      )}
      <p id={hintId} className={styles.visuallyHidden}>
        {isEditing && t("moveHint")}
      </p>
      <p aria-live="polite" className={styles.visuallyHidden}>
        {announcement}
      </p>

      {visible.length === 0 && !isEditing && (
        <p className={styles.empty}>{t("allHidden")}</p>
      )}
      <ul ref={listRef} className={styles.grid}>
        {visible.map((id, index) => (
          <HubCard
            key={id}
            id={id}
            isEditing={isEditing}
            isHidden={false}
            onToggle={() => toggle(id, false)}
            onKeyDown={(event) => handleCardKeyDown(id, event)}
            onPointerDown={
              canEdit ? (event) => onPointerDown(id, event) : undefined
            }
            onContextMenu={(event) => {
              // Holding a card must not open the link's menu. Right click
              // still works outside the edit mode.
              if (isEditing || isPressed()) event.preventDefault();
            }}
            offset={drag?.offsets[index]}
            isHeld={drag?.id === id}
            hintId={hintId}
          />
        ))}
      </ul>

      {isEditing && hidden.length > 0 && (
        <>
          <h3 className={styles.hiddenHeading}>{t("hidden")}</h3>
          <ul className={styles.grid}>
            {hidden.map((id) => (
              <HubCard
                key={id}
                id={id}
                isEditing
                isHidden
                onToggle={() => toggle(id, true)}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
