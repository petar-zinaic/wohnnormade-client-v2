"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";

interface LanguageContextType {
  currentLanguage: string;
  changeLanguage: (language: string) => void;
  availableLanguages: { code: string; name: string; nativeName: string }[];
}

const LanguageContext = createContext<LanguageContextType | undefined>(
  undefined
);

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
};

interface LanguageProviderProps {
  children: React.ReactNode;
}

const AVAILABLE_LANGUAGES = [
  { code: "en", name: "English", nativeName: "English" },
  { code: "de", name: "German", nativeName: "Deutsch" },
];

export const LanguageProvider: React.FC<LanguageProviderProps> = ({
  children,
}) => {
  const { i18n } = useTranslation();
  const [currentLanguage, setCurrentLanguage] = useState<string>("de");

  const changeLanguage = useCallback(
    (language: string) => {
      if (typeof window !== "undefined") {
        i18n.changeLanguage(language);
        setCurrentLanguage(language);
        localStorage.setItem("i18nextLng", language);
      }
    },
    [i18n]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleLanguageChange = (lng: string) => {
      setCurrentLanguage(lng);
    };

    const handleInitialized = () => {
      setCurrentLanguage(i18n.language || "de");
    };

    // Wait for i18n to be ready
    if (i18n.isInitialized) {
      handleInitialized();
    } else {
      i18n.on("initialized", handleInitialized);
    }

    i18n.on("languageChanged", handleLanguageChange);

    // Set initial language from localStorage or default to 'de'
    const savedLanguage = localStorage.getItem("i18nextLng") ?? "de";
    const restoreTimer = window.setTimeout(() => {
      if (savedLanguage !== i18n.language) {
        i18n.changeLanguage(savedLanguage);
      }
    }, 0);

    return () => {
      window.clearTimeout(restoreTimer);
      i18n.off("languageChanged", handleLanguageChange);
      i18n.off("initialized", handleInitialized);
    };
  }, [i18n]);

  const value = useMemo<LanguageContextType>(
    () => ({
      currentLanguage,
      changeLanguage,
      availableLanguages: AVAILABLE_LANGUAGES,
    }),
    [currentLanguage, changeLanguage]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
};
