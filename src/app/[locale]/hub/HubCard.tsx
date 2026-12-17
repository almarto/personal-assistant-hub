"use client";

import clsx from "clsx";
import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";

import { Link } from "@/i18n/routing";
import type { HubCardId } from "@/lib/hub/cards";
import type { Point } from "@/lib/hub/drag";

import { CARD_DETAILS } from "./card-details";
import styles from "./HubCards.module.css";

interface HubCardProps {
  id: HubCardId;
  isEditing: boolean;
  isHidden: boolean;
  /** Hides the card, or shows it if it is hidden. */
  onToggle: () => void;
  onKeyDown?: (event: KeyboardEvent) => void;
  onPointerDown?: (event: PointerEvent) => void;
  onContextMenu?: (event: MouseEvent) => void;
  /** How far the card is from its place while a card is being dragged. */
  offset?: Point;
  /** Whether this is the card being dragged. */
  isHeld?: boolean;
  /** The id of the text that explains how to move the card. */
  hintId?: string;
}

export function HubCard({
  id,
  isEditing,
  isHidden,
  onToggle,
  onKeyDown,
  onPointerDown,
  onContextMenu,
  offset,
  isHeld = false,
  hintId,
}: HubCardProps) {
  const t = useTranslations("HomePage");
  const launcherT = useTranslations("Launcher");
  const { href, Icon } = CARD_DETAILS[id];
  const app = launcherT(`${id}.title`);

  const content = (
    <>
      <span className={styles.icon} aria-hidden="true">
        <Icon />
      </span>
      <h3 className={styles.title}>{app}</h3>
      <p className={styles.description}>{launcherT(`${id}.description`)}</p>
    </>
  );

  return (
    <li
      className={clsx(
        styles.item,
        offset && (isHeld ? styles.held : styles.sliding)
      )}
      style={
        offset && { transform: `translate(${offset.x}px, ${offset.y}px)` }
      }
      data-card={id}
    >
      <div
        className={clsx(
          styles.card,
          isEditing && !isHidden && styles.movable,
          isEditing && !isHidden && !isHeld && styles.wiggling,
          isHidden && styles.hiddenCard
        )}
      >
        {isHidden ? (
          <div className={styles.surface}>{content}</div>
        ) : (
          // The same element in both modes: replacing it would end the touch
          // that starts the edit mode.
          <Link
            href={href}
            className={styles.surface}
            aria-describedby={isEditing ? hintId : undefined}
            onClick={(event) => {
              if (isEditing) event.preventDefault();
            }}
            onKeyDown={onKeyDown}
            onPointerDown={onPointerDown}
            onContextMenu={onContextMenu}
            draggable={false}
          >
            {content}
          </Link>
        )}
        {isEditing && (
          <button
            type="button"
            className={styles.toggle}
            aria-label={t(isHidden ? "showCard" : "hideCard", { app })}
            onClick={onToggle}
          >
            <span className={styles.badge}>
              {isHidden ? <Plus size={14} /> : <Minus size={14} />}
            </span>
          </button>
        )}
      </div>
    </li>
  );
}
