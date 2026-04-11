import { useState, useEffect, useCallback } from "react";
import { API_BASE } from "../lib/api";
import { motion, AnimatePresence } from "framer-motion";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

interface PartnerInfo {
  name: string;
  companyName: string | null;
  logoUrl: string | null;
  shortBio: string | null;
  locationCity: string | null;
  locationProvince: string | null;
  avgRating: number;
  reviewCount: number;
  qualityTier: string;
  featured: boolean;
}

interface PartnerTemplateCard {
  partnerTemplateId: string;
  partnerId: string;
  templateName: string;
  templateDescription: string | null;
  partnerPrice: number;
  shippingPrice: number;
  basePrice: number;
  estimatedDays: number;
  category: string;
  qualityNotes: string | null;
  baseTemplateId: string | null;
  partner: PartnerInfo;
  viewCount: number;
  colorCount: number;
  sizeCount: number;
  pricing: { baseFee: number; commissionPct: number; sellerFeePct: number };
}

interface CategoryInfo {
  category: string;
  templateCount: number;
  partnerCount: number;
  minPrice: number;
  maxPrice: number;
  minShipping: number;
  maxShipping: number;
}

interface SupplierPickerProps {
  onSelect: (partnerTemplateId: string, partnerId: string, basePrice: number, shippingPrice: number, sellerFeePct: number) => void;
  onClose?: () => void;
}

/* ------------------------------------------------------------------ */
/* Category icons                                                      */
/* ------------------------------------------------------------------ */

const categoryIcons: Record<string, string> = {
  tshirt: "\uD83D\uDC55",
  hoodie: "\uD83E\uDDE5",
  mug: "\u2615",
  cap: "\uD83E\uDDE2",
  tote: "\uD83D\uDC5C",
};

const categoryLabels: Record<string, string> = {
  tshirt: "T-Shirts",
  hoodie: "Hoodies",
  mug: "Mugs",
  cap: "Caps",
  tote: "Tote Bags",
};

/* ------------------------------------------------------------------ */
/* Quality tier badges                                                 */
/* ------------------------------------------------------------------ */

function QualityBadge({ tier }: { tier: string }) {
  const colors: Record<string, string> = {
    budget: "bg-green-100 text-green-800",
    standard: "bg-blue-100 text-blue-800",
    premium: "bg-purple-100 text-purple-800",
  };
  return (
    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${colors[tier] || colors.standard}`}>
      {tier.charAt(0).toUpperCase() + tier.slice(1)}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Star rating                                                         */
/* ------------------------------------------------------------------ */

function StarRating({ rating, count }: { rating: number; count: number }) {
  const stars = Math.round(rating * 2) / 2;
  return (
    <div className="flex items-center gap-1 text-sm">
      <div className="flex">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={i <= stars ? "text-yellow-400" : i - 0.5 <= stars ? "text-yellow-400" : "text-gray-300"}>
            {i <= stars ? "\u2605" : "\u2606"}
          </span>
        ))}
      </div>
      <span className="text-gray-500">({count})</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main SupplierPicker component                                       */
/* ------------------------------------------------------------------ */

export default function SupplierPicker({ onSelect, onClose }: SupplierPickerProps) {
  const [stage, setStage] = useState<"categories" | "partners">("categories");
  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [partners, setPartners] = useState<PartnerTemplateCard[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [sortBy, setSortBy] = useState("price_asc");
  const [loading, setLoading] = useState(true);
  const [compareIds, setCompareIds] = useState<Set<string>>(new Set());

  // Fetch categories on mount
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/seller/marketplace/categories`, { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          setCategories(data.categories || []);
        }
      } catch (err) {
        console.error("Failed to load categories:", err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Fetch partners when category selected
  const fetchPartners = useCallback(async (category: string, sort: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `${API_BASE}/seller/marketplace/partners?category=${encodeURIComponent(category)}&sort=${sort}`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setPartners(data.partners || []);
      }
    } catch (err) {
      console.error("Failed to load partners:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleCategorySelect = (category: string) => {
    setSelectedCategory(category);
    setStage("partners");
    fetchPartners(category, sortBy);
  };

  const handleSortChange = (sort: string) => {
    setSortBy(sort);
    fetchPartners(selectedCategory, sort);
  };

  const handleBack = () => {
    setStage("categories");
    setPartners([]);
    setCompareIds(new Set());
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < 3) next.add(id);
      return next;
    });
  };

  /* ---- Stage 1: Category Cards ---- */
  if (stage === "categories") {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Choose a Product Type</h2>
            <p className="text-gray-500 mt-1">Select what you want to create, then pick your printing partner</p>
          </div>
          {onClose && (
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl">&times;</button>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
          </div>
        ) : categories.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <p className="text-lg font-medium">No suppliers available yet</p>
            <p className="mt-1">Check back soon as printing partners set up their offerings.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {categories.map((cat) => (
              <motion.button
                key={cat.category}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => handleCategorySelect(cat.category)}
                className="bg-white rounded-xl border-2 border-gray-200 hover:border-indigo-400 p-6 text-left transition-colors shadow-sm hover:shadow-md"
              >
                <div className="text-4xl mb-3">{categoryIcons[cat.category] || "\uD83D\uDCE6"}</div>
                <h3 className="text-lg font-semibold text-gray-900">
                  {categoryLabels[cat.category] || cat.category}
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  From <span className="font-medium text-gray-900">R{cat.minPrice}</span>
                  {cat.minPrice !== cat.maxPrice && <span> - R{cat.maxPrice}</span>}
                </p>
                <div className="flex items-center gap-3 mt-3 text-xs text-gray-400">
                  <span>{cat.partnerCount} {cat.partnerCount === 1 ? "partner" : "partners"}</span>
                  <span>{cat.templateCount} {cat.templateCount === 1 ? "option" : "options"}</span>
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </div>
    );
  }

  /* ---- Stage 2: Partner Cards ---- */
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={handleBack}
            className="flex items-center gap-1 text-sm text-indigo-600 hover:text-indigo-800 font-medium"
          >
            <span>&larr;</span> Back
          </button>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              {categoryIcons[selectedCategory]} {categoryLabels[selectedCategory] || selectedCategory} Suppliers
            </h2>
            <p className="text-gray-500 text-sm">{partners.length} options available</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-500">Sort:</label>
          <select
            value={sortBy}
            onChange={(e) => handleSortChange(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white"
          >
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
            <option value="speed">Fastest Delivery</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
        </div>
      ) : partners.length === 0 ? (
        <div className="text-center py-16 text-gray-500">
          <p className="text-lg font-medium">No partners available for this category</p>
          <button onClick={handleBack} className="mt-3 text-indigo-600 hover:text-indigo-800 font-medium">
            &larr; Choose a different category
          </button>
        </div>
      ) : (
        <AnimatePresence mode="popLayout">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {partners.map((pt) => (
              <motion.div
                key={pt.partnerTemplateId}
                layout
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={`bg-white rounded-xl border-2 p-5 transition-colors shadow-sm hover:shadow-md ${
                  compareIds.has(pt.partnerTemplateId)
                    ? "border-indigo-500 ring-2 ring-indigo-200"
                    : "border-gray-200 hover:border-gray-300"
                }`}
              >
                {/* Partner Header */}
                <div className="flex items-start gap-3 mb-4">
                  {pt.partner.logoUrl ? (
                    <img
                      src={pt.partner.logoUrl}
                      alt={pt.partner.name}
                      className="w-12 h-12 rounded-lg object-cover border border-gray-200"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-white font-bold text-lg">
                      {pt.partner.name.charAt(0)}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-gray-900 truncate">{pt.partner.name}</h3>
                      {pt.partner.featured && (
                        <span className="bg-yellow-100 text-yellow-800 text-xs px-1.5 py-0.5 rounded font-medium">Featured</span>
                      )}
                    </div>
                    {pt.partner.locationCity && (
                      <p className="text-xs text-gray-400">{pt.partner.locationCity}, {pt.partner.locationProvince}</p>
                    )}
                    <StarRating rating={pt.partner.avgRating} count={pt.partner.reviewCount} />
                  </div>
                </div>

                {/* Template Info */}
                <div className="space-y-2 mb-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-500">Base Price</span>
                    <span className="font-bold text-lg text-gray-900">R{pt.basePrice.toFixed(0)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-500">Shipping</span>
                    <span className="font-medium text-gray-700">R{pt.shippingPrice.toFixed(0)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-500">Delivery</span>
                    <span className="font-medium text-gray-700">{pt.estimatedDays} days</span>
                  </div>
                </div>

                {/* Meta */}
                <div className="flex items-center gap-2 mb-4 flex-wrap">
                  <QualityBadge tier={pt.partner.qualityTier} />
                  <span className="text-xs text-gray-400">{pt.viewCount} views</span>
                  <span className="text-xs text-gray-400">{pt.colorCount} colors</span>
                  <span className="text-xs text-gray-400">{pt.sizeCount} sizes</span>
                </div>

                {pt.partner.shortBio && (
                  <p className="text-xs text-gray-500 mb-4 line-clamp-2">{pt.partner.shortBio}</p>
                )}

                {/* Actions */}
                <div className="flex gap-2">
                  <button
                    onClick={() => onSelect(
                      pt.partnerTemplateId,
                      pt.partnerId,
                      pt.basePrice,
                      pt.shippingPrice,
                      pt.pricing.sellerFeePct
                    )}
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium py-2 px-4 rounded-lg transition-colors"
                  >
                    Select
                  </button>
                  <button
                    onClick={() => toggleCompare(pt.partnerTemplateId)}
                    className={`text-sm px-3 py-2 rounded-lg border transition-colors ${
                      compareIds.has(pt.partnerTemplateId)
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                        : "border-gray-300 text-gray-500 hover:border-gray-400"
                    }`}
                    title="Compare"
                  >
                    Compare
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        </AnimatePresence>
      )}
    </div>
  );
}
