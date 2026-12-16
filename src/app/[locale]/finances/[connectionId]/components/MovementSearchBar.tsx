"use client";

import { ChevronDown, Search, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

import type { MovementSearch } from "@/lib/services/finances/search";
import { amountRange, parseAmountInput } from "@/lib/services/finances/search";

import { formatAmountRange } from "../../format";
import styles from "./MovementSearchBar.module.css";

const QUICK_RANGES = [
  { min: "", max: "20" },
  { min: "20", max: "50" },
  { min: "50", max: "100" },
  { min: "100", max: "500" },
  { min: "500", max: "" },
] as const;

interface MovementSearchBarProps {
  search: MovementSearch;
  onChange: (search: MovementSearch) => void;
  /** The bank's only currency; null when its accounts use several. */
  currency: string | null;
  defaultPanelOpen?: boolean;
}

function toUnits(cents: bigint | null): number | null {
  return cents === null ? null : Number(cents) / 100;
}

export function MovementSearchBar({
  search,
  onChange,
  currency,
  defaultPanelOpen = false,
}: MovementSearchBarProps) {
  const t = useTranslations("Finances.detail.search");
  const locale = useLocale();
  const id = useId();
  const textRef = useRef<HTMLInputElement>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(defaultPanelOpen);

  function rangeLabel(range: Pick<MovementSearch, "min" | "max">) {
    const { min, max } = amountRange({ text: "", ...range });
    const formatted = formatAmountRange(
      toUnits(min),
      toUnits(max),
      currency,
      locale
    );
    if (!formatted) return null;
    if (formatted.kind === "between") return formatted.label;
    return t(formatted.kind === "from" ? "rangeFrom" : "rangeTo", {
      amount: formatted.label,
    });
  }

  const activeRange = rangeLabel(search);
  const symbol = currency
    ? (new Intl.NumberFormat(locale, { style: "currency", currency })
        .formatToParts(0)
        .find((part) => part.type === "currency")?.value ?? currency)
    : null;
  const amountFields = [
    { key: "min", label: t("from"), placeholder: "0" },
    { key: "max", label: t("to"), placeholder: t("noLimit") },
  ] as const;
  const hasInvalidAmount = amountFields.some(
    ({ key }) => parseAmountInput(search[key]).kind === "invalid"
  );

  return (
    <div role="search" className={styles.bar}>
      <div className={styles.main}>
        <Search size={20} aria-hidden="true" className={styles.searchIcon} />
        <input
          ref={textRef}
          type="text"
          aria-label={t("label")}
          placeholder={t("placeholder")}
          autoComplete="off"
          value={search.text}
          onChange={(event) =>
            onChange({ ...search, text: event.target.value })
          }
          className={styles.text}
        />
        {search.text && (
          <button
            type="button"
            aria-label={t("clearText")}
            className={styles.clearText}
            onClick={() => {
              onChange({ ...search, text: "" });
              textRef.current?.focus();
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          aria-expanded={isPanelOpen}
          aria-controls={`${id}-panel`}
          className={`${styles.amountToggle} ${activeRange ? styles.amountToggleActive : ""}`}
          onClick={() => setIsPanelOpen(!isPanelOpen)}
        >
          {activeRange ?? t("amount")}
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={isPanelOpen ? styles.chevronOpen : styles.chevron}
          />
        </button>
      </div>

      <div id={`${id}-panel`} className={styles.panel} hidden={!isPanelOpen}>
        <div className={styles.amounts}>
          {amountFields.map(({ key, label, placeholder }) => {
            const isInvalid = parseAmountInput(search[key]).kind === "invalid";
            return (
              <label key={key} className={styles.amountField}>
                {label}
                <span className={styles.amountBox}>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={placeholder}
                    value={search[key]}
                    onChange={(event) =>
                      onChange({ ...search, [key]: event.target.value })
                    }
                    aria-invalid={isInvalid || undefined}
                    aria-describedby={isInvalid ? `${id}-error` : undefined}
                    className={styles.amountInput}
                  />
                  {symbol && <span aria-hidden="true">{symbol}</span>}
                </span>
              </label>
            );
          })}
        </div>
        <div className={styles.quickRanges}>
          {QUICK_RANGES.map((range) => {
            const isActive =
              search.min.trim() === range.min &&
              search.max.trim() === range.max;
            return (
              <button
                key={`${range.min}-${range.max}`}
                type="button"
                aria-pressed={isActive}
                className={styles.quickRange}
                onClick={() =>
                  onChange({
                    ...search,
                    ...(isActive ? { min: "", max: "" } : range),
                  })
                }
              >
                {rangeLabel(range)}
              </button>
            );
          })}
        </div>
        {hasInvalidAmount && (
          <p id={`${id}-error`} className={styles.error}>
            {t("invalidAmount")}
          </p>
        )}
      </div>
    </div>
  );
}
