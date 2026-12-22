"use client";

import { Search, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { AVATARS } from "@/lib/constants";

const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

export function AvatarPicker({ value, onChange }: { value: string; onChange: (value: (typeof AVATARS)[number]) => void }) {
  const t = useTranslations("Home");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchId = useId();
  const searchToggle = useRef<HTMLButtonElement>(null);
  const closeSearch = () => {
    setSearchOpen(false);
    setQuery("");
    searchToggle.current?.focus();
  };
  const filteredAvatars = AVATARS.filter(avatar => normalize(t(`avatarNames.${avatar}`)).includes(normalize(query)));

  return (
    <fieldset className="avatar-field">
      <legend>
        {t("chooseAvatar")}
        <button
          ref={searchToggle}
          type="button"
          className="avatar-search-toggle"
          aria-label={t("avatarSearch")}
          aria-expanded={searchOpen}
          aria-controls={searchOpen ? searchId : undefined}
          onClick={() => searchOpen ? closeSearch() : setSearchOpen(true)}
        >
          {searchOpen ? <X size={15} /> : <Search size={15} />}
        </button>
      </legend>
      {searchOpen && (
        <input
          autoFocus
          id={searchId}
          className="avatar-search-input"
          type="search"
          aria-label={t("avatarSearch")}
          placeholder={t("avatarSearch")}
          value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              closeSearch();
            }
            if (event.key === "Enter") event.preventDefault();
          }}
        />
      )}
      <div className="avatar-picker">
        {filteredAvatars.map(avatar => {
          const name = t(`avatarNames.${avatar}`);
          return (
            <button type="button" key={avatar} className={value === avatar ? "avatar active" : "avatar"} aria-label={t("avatarLabel", { avatar: name })} title={name} aria-pressed={value === avatar} onClick={() => onChange(avatar)}>
              {avatar}
            </button>
          );
        })}
      </div>
      {!filteredAvatars.length && <p className="avatar-search-empty" role="status">{t("avatarNoResults")}</p>}
    </fieldset>
  );
}
