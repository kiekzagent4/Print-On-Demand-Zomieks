/* ------------------------------------------------------------------ *
 *  Item 13: Multi-language support (EN / AF / ZU)                      *
 * ------------------------------------------------------------------ */

import { useState, useEffect, useCallback } from "react";

export type Locale = "en" | "af" | "zu";

export const LOCALES: Record<Locale, { name: string; flag: string }> = {
  en: { name: "English", flag: "🇬🇧" },
  af: { name: "Afrikaans", flag: "🇿🇦" },
  zu: { name: "isiZulu", flag: "🇿🇦" },
};

const translations: Record<Locale, Record<string, string>> = {
  en: {
    // Navigation
    "nav.home": "Home",
    "nav.shop": "Shop",
    "nav.about": "About",
    "nav.contact": "Contact",
    "nav.cart": "Cart",
    "nav.login": "Sign In",
    "nav.register": "Register",
    "nav.dashboard": "Dashboard",
    "nav.logout": "Sign Out",
    // Common
    "common.add_to_cart": "Add to Cart",
    "common.buy_now": "Buy Now",
    "common.checkout": "Checkout",
    "common.continue_shopping": "Continue Shopping",
    "common.loading": "Loading...",
    "common.save": "Save",
    "common.cancel": "Cancel",
    "common.delete": "Delete",
    "common.edit": "Edit",
    "common.price": "Price",
    "common.total": "Total",
    "common.quantity": "Quantity",
    "common.size": "Size",
    "common.color": "Color",
    // Product
    "product.reviews": "Reviews",
    "product.questions": "Questions & Answers",
    "product.recently_viewed": "Recently Viewed",
    "product.related": "You May Also Like",
    "product.out_of_stock": "Out of Stock",
    "product.sale_ends": "Sale ends in",
    "product.only_left": "Only {count} left!",
    // Cart
    "cart.empty": "Your cart is empty",
    "cart.subtotal": "Subtotal",
    "cart.shipping": "Shipping",
    "cart.tax": "Tax",
    // Checkout
    "checkout.title": "Checkout",
    "checkout.shipping_address": "Shipping Address",
    "checkout.payment_method": "Payment Method",
    "checkout.place_order": "Place Order",
  },
  af: {
    "nav.home": "Tuisblad",
    "nav.shop": "Winkel",
    "nav.about": "Oor Ons",
    "nav.contact": "Kontak",
    "nav.cart": "Mandjie",
    "nav.login": "Teken In",
    "nav.register": "Registreer",
    "nav.dashboard": "Paneelbord",
    "nav.logout": "Teken Uit",
    "common.add_to_cart": "Voeg by Mandjie",
    "common.buy_now": "Koop Nou",
    "common.checkout": "Gaan na Kassa",
    "common.continue_shopping": "Hou aan Koop",
    "common.loading": "Laai...",
    "common.save": "Stoor",
    "common.cancel": "Kanselleer",
    "common.delete": "Verwyder",
    "common.edit": "Wysig",
    "common.price": "Prys",
    "common.total": "Totaal",
    "common.quantity": "Hoeveelheid",
    "common.size": "Grootte",
    "common.color": "Kleur",
    "product.reviews": "Resensies",
    "product.questions": "Vrae & Antwoorde",
    "product.recently_viewed": "Onlangs Besigtig",
    "product.related": "Jy Sal Dalk Ook Hou",
    "product.out_of_stock": "Uitverkoop",
    "product.sale_ends": "Uitverkoping eindig in",
    "product.only_left": "Net {count} oor!",
    "cart.empty": "Jou mandjie is leeg",
    "cart.subtotal": "Subtotaal",
    "cart.shipping": "Versending",
    "cart.tax": "BTW",
    "checkout.title": "Kassa",
    "checkout.shipping_address": "Afleweringsadres",
    "checkout.payment_method": "Betaalmetode",
    "checkout.place_order": "Plaas Bestelling",
  },
  zu: {
    "nav.home": "Ikhaya",
    "nav.shop": "Isitolo",
    "nav.about": "Mayelana",
    "nav.contact": "Xhumana",
    "nav.cart": "Ukalishi",
    "nav.login": "Ngena",
    "nav.register": "Bhalisa",
    "nav.dashboard": "Ibhodi",
    "nav.logout": "Phuma",
    "common.add_to_cart": "Engeza Kukalishi",
    "common.buy_now": "Thenga Manje",
    "common.checkout": "Khokha",
    "common.continue_shopping": "Qhubeka Uthenga",
    "common.loading": "Iyalayisha...",
    "common.save": "Gcina",
    "common.cancel": "Khansela",
    "common.delete": "Susa",
    "common.edit": "Hlela",
    "common.price": "Inani",
    "common.total": "Isamba",
    "common.quantity": "Inani",
    "common.size": "Usayizi",
    "common.color": "Umbala",
    "product.reviews": "Izibuyekezo",
    "product.questions": "Imibuzo Nezimpendulo",
    "product.recently_viewed": "Okubuke Muva",
    "product.related": "Ungase Uzithande",
    "product.out_of_stock": "Akusekho",
    "product.sale_ends": "Ukuthengisa kuphela nge",
    "product.only_left": "Kusele {count} kuphela!",
    "cart.empty": "Ikalishi yakho ayinalutho",
    "cart.subtotal": "Isamba",
    "cart.shipping": "Ukuthumela",
    "cart.tax": "Intela",
    "checkout.title": "Khokha",
    "checkout.shipping_address": "Ikheli Lokuthumela",
    "checkout.payment_method": "Indlela Yokukhokha",
    "checkout.place_order": "Faka I-oda",
  },
};

const LOCALE_KEY = "zomieks_locale";

/**
 * Get current locale from localStorage or auto-detect from browser.
 */
export function getLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_KEY) as Locale | null;
    if (saved && LOCALES[saved]) return saved;
  } catch { /* storage disabled */ }

  // Auto-detect from browser
  const browserLang = navigator.language?.toLowerCase() || "en";
  if (browserLang.startsWith("af")) return "af";
  if (browserLang.startsWith("zu")) return "zu";
  return "en";
}

export function setLocale(locale: Locale): void {
  try {
    localStorage.setItem(LOCALE_KEY, locale);
    document.documentElement.lang = locale;
    window.dispatchEvent(new CustomEvent("zomieks:locale-change", { detail: locale }));
  } catch { /* noop */ }
}

/**
 * Translate a key with optional replacement values.
 * Example: t("product.only_left", { count: 3 }) → "Only 3 left!"
 */
export function translate(key: string, locale: Locale = getLocale(), vars?: Record<string, string | number>): string {
  const dict = translations[locale] || translations.en;
  let text = dict[key] || translations.en[key] || key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(`{${k}}`, String(v));
    }
  }
  return text;
}

/**
 * React hook for reactive translations.
 */
export function useTranslation(): {
  t: (key: string, vars?: Record<string, string | number>) => string;
  locale: Locale;
  setLocale: (l: Locale) => void;
} {
  const [locale, setLocaleState] = useState<Locale>(getLocale());

  useEffect(() => {
    const handler = (e: Event) => {
      const ce = e as CustomEvent<Locale>;
      setLocaleState(ce.detail);
    };
    window.addEventListener("zomieks:locale-change", handler);
    return () => window.removeEventListener("zomieks:locale-change", handler);
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => translate(key, locale, vars),
    [locale],
  );

  const changeLocale = useCallback((l: Locale) => {
    setLocale(l);
    setLocaleState(l);
  }, []);

  return { t, locale, setLocale: changeLocale };
}
