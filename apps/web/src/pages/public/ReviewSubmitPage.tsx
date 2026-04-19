import { type FormEvent, useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { API_BASE } from "../../lib/api";

/**
 * /review/:token — buyer-facing review submission page.
 *
 * Lifecycle:
 *  1. Mount: GET /reviews/token/:token resolves the token to a product
 *     (and any prefilled name/rating/comment from a previous draft).
 *  2. Submit: POST /products/:productId/reviews with the token in the
 *     body. Server re-verifies the token, sets verified_purchase = 1,
 *     stores review_token on the row.
 *
 * Failure modes surfaced to the user:
 *  - Bad / unknown token → "this link is invalid or expired"
 *  - Already submitted → show the previous submission and a thank-you,
 *    no edit (admins can hide; buyers can't double-post).
 *  - Network error during submit → keep the form so they can retry.
 *
 * No auth required — the token IS the credential.
 */

type LoadedProduct = {
  product: { id: string; name: string; mockupUrl: string; storeSlug: string };
  prefilled: { buyerName: string; rating: number; comment: string } | null;
  alreadySubmitted: boolean;
};

export function ReviewSubmitPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<LoadedProduct | null>(null);
  const [loadError, setLoadError] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!token) {
      setLoadError("Missing review link.");
      return;
    }
    const controller = new AbortController();
    fetch(`${API_BASE}/reviews/token/${encodeURIComponent(token)}`, { signal: controller.signal })
      .then(async (r) => {
        if (controller.signal.aborted) return;
        if (!r.ok) {
          const err = await r.json().catch(() => ({}));
          setLoadError(err.error || "This review link is invalid or has expired.");
          return;
        }
        const payload = (await r.json()) as LoadedProduct;
        setData(payload);
        if (payload.prefilled) {
          setRating(payload.prefilled.rating || 5);
          setComment(payload.prefilled.comment || "");
          setName(payload.prefilled.buyerName || "");
        }
        if (payload.alreadySubmitted) setSubmitted(true);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        setLoadError("Couldn't load this review link. Please try again.");
      });
    return () => controller.abort();
  }, [token]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!data || !token) return;
    if (rating < 1 || rating > 5) {
      setSubmitError("Please pick a rating from 1 to 5.");
      return;
    }
    setSubmitting(true);
    setSubmitError("");
    try {
      const res = await fetch(`${API_BASE}/products/${encodeURIComponent(data.product.id)}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment: comment.trim(), buyerName: name.trim(), token }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setSubmitError(err.error || "Couldn't submit your review. Please try again.");
        setSubmitting(false);
        return;
      }
      setSubmitted(true);
    } catch {
      setSubmitError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <div style={{ maxWidth: 520, margin: "5rem auto", padding: "2rem", textAlign: "center" }}>
        <h1 style={{ fontSize: "1.5rem", marginBottom: "1rem" }}>Review link unavailable</h1>
        <p style={{ color: "#64748b" }}>{loadError}</p>
        <Link to="/" style={{ display: "inline-block", marginTop: "1.5rem", color: "#7b2cbf" }}>← Back to ZomieksPOD</Link>
      </div>
    );
  }

  if (!data) {
    return (
      <div style={{ maxWidth: 520, margin: "5rem auto", padding: "2rem", textAlign: "center", color: "#94a3b8" }}>
        Loading your review…
      </div>
    );
  }

  if (submitted) {
    return (
      <div style={{ maxWidth: 520, margin: "5rem auto", padding: "2rem", textAlign: "center" }}>
        <div style={{ fontSize: "3rem" }}>★</div>
        <h1 style={{ fontSize: "1.5rem", marginTop: "0.75rem" }}>Thanks for your review!</h1>
        <p style={{ color: "#64748b", marginTop: "0.5rem" }}>
          Your feedback on <strong>{data.product.name}</strong> is live. It helps other shoppers decide and rewards the maker for the quality.
        </p>
        {data.product.storeSlug ? (
          <Link to={`/stores/${data.product.storeSlug}`} style={{ display: "inline-block", marginTop: "1.5rem", color: "#7b2cbf" }}>
            ← Back to the store
          </Link>
        ) : null}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 560, margin: "3rem auto", padding: "2rem" }}>
      <h1 style={{ fontSize: "1.5rem", marginBottom: "0.5rem" }}>Leave a review</h1>
      <p style={{ color: "#64748b", marginBottom: "1.5rem" }}>How was your experience with this product?</p>

      <div style={{ display: "flex", gap: "1rem", alignItems: "center", marginBottom: "1.5rem", padding: "1rem", background: "#f8fafc", borderRadius: 8 }}>
        {data.product.mockupUrl ? (
          <img src={data.product.mockupUrl} alt={data.product.name} width={64} height={64} style={{ width: 64, height: 64, objectFit: "contain", borderRadius: 4 }} loading="lazy" decoding="async" />
        ) : (
          <div style={{ width: 64, height: 64, background: "#e2e8f0", borderRadius: 4, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.5rem", color: "#94a3b8" }}>👕</div>
        )}
        <div style={{ fontWeight: 600 }}>{data.product.name}</div>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <fieldset style={{ border: "none", padding: 0, margin: "0 0 1.5rem" }}>
          <legend style={{ fontWeight: 600, marginBottom: "0.5rem" }}>Rating</legend>
          <div role="radiogroup" aria-label="Star rating" style={{ display: "flex", gap: "0.25rem" }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n === 1 ? "" : "s"}`}
                onClick={() => setRating(n)}
                style={{
                  background: "none",
                  border: "none",
                  padding: 4,
                  cursor: "pointer",
                  fontSize: "2rem",
                  lineHeight: 1,
                  color: n <= rating ? "#fbbf24" : "#cbd5e1",
                }}
              >
                ★
              </button>
            ))}
          </div>
        </fieldset>

        <label style={{ display: "block", marginBottom: "1rem" }}>
          <span style={{ fontWeight: 600, display: "block", marginBottom: "0.25rem" }}>Your name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="How you'd like to be shown"
            maxLength={100}
            style={{ width: "100%", padding: "0.5rem 0.75rem", border: "1px solid #cbd5e1", borderRadius: 6 }}
          />
        </label>

        <label style={{ display: "block", marginBottom: "1.5rem" }}>
          <span style={{ fontWeight: 600, display: "block", marginBottom: "0.25rem" }}>What did you think? <span style={{ color: "#94a3b8", fontWeight: 400 }}>(optional)</span></span>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Was the print quality, fit, and shipping what you expected?"
            maxLength={2000}
            rows={5}
            style={{ width: "100%", padding: "0.5rem 0.75rem", border: "1px solid #cbd5e1", borderRadius: 6, resize: "vertical" }}
          />
          <span style={{ display: "block", textAlign: "right", color: "#94a3b8", fontSize: "0.75rem", marginTop: "0.25rem" }}>
            {comment.length} / 2000
          </span>
        </label>

        {submitError ? (
          <div role="alert" style={{ marginBottom: "1rem", padding: "0.75rem 1rem", background: "#fee2e2", color: "#991b1b", borderRadius: 6 }}>
            {submitError}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          style={{
            width: "100%",
            padding: "0.75rem",
            background: submitting ? "#a3a3a3" : "#7b2cbf",
            color: "#fff",
            border: "none",
            borderRadius: 6,
            fontWeight: 600,
            fontSize: "1rem",
            cursor: submitting ? "wait" : "pointer",
          }}
        >
          {submitting ? "Submitting…" : "Submit review"}
        </button>
      </form>
    </div>
  );
}
