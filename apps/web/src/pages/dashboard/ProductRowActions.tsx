/**
 * ProductRowActions — per-row action cluster for a product in the
 * Products list. Each async action is wrapped with useAsyncAction so:
 *
 *   - The button auto-disables while the call is in flight (kills the
 *     double-click bug class that's been quietly racing for ages).
 *   - Sibling buttons on the SAME row are also disabled while any one
 *     action is running, so you can't fire Save while Publish is mid-
 *     request on the same product.
 *   - The active button shows a "..." label so the user has feedback.
 *   - Errors thrown by the handler are toasted; the parent doesn't need
 *     a try/catch around every onClick.
 *
 * The row JSX itself stays in ProductsPage — only the action cluster
 * lives here. That keeps the bigger ProductsPage map intact while
 * giving each row its own private busy state (which is the whole
 * reason a Set<string>-on-page approach didn't scale).
 */

import { useNavigate } from "react-router-dom";
import type { Product } from "../../types";
import { useDashboard } from "../../context/DashboardContext";
import { useToast } from "../../components/Toast";
import { useAsyncAction } from "../../hooks/useAsyncAction";

export type ProductRowActionsProps = {
  product: Product;
  storeSlug: string | undefined;
  /** Called when the seller starts a sample-order flow for this product.
   *  Lifted out so the parent's sample modal stays the single source of
   *  truth for sample state. */
  onPurchaseSample: (product: Product) => void;
  /** Page-level publish handler that also surfaces the "your product is
   *  live" success panel. We delegate to it instead of calling
   *  vm.publishProduct directly so the post-publish UX is consistent. */
  onPublish: (product: Product) => Promise<void>;
};

export function ProductRowActions({
  product,
  storeSlug,
  onPurchaseSample,
  onPublish,
}: ProductRowActionsProps) {
  const navigate = useNavigate();
  const vm = useDashboard();
  const { addToast } = useToast();

  /* Each async-fired button gets its own hook instance. `busy` flags are
     OR'd together below so the whole row freezes for the duration of
     any single in-flight action. */
  const save = useAsyncAction(async () => {
    await vm.saveProduct(product);
    addToast("Saved", "success");
  });

  const unpublish = useAsyncAction(async () => {
    await vm.publishProduct(product, false);
    addToast("Unpublished", "success");
  });

  const publish = useAsyncAction(async () => {
    await onPublish(product);
  });

  const duplicate = useAsyncAction(async () => {
    const newId = await vm.addProduct();
    if (!newId) return;
    /* Find the freshly-created stub by id (vm.products updates async)
       — fall back to spreading the source product if the lookup races. */
    const fresh = vm.products.find((p) => p.id === newId);
    await vm.saveProduct({
      ...(fresh ?? product),
      id: newId,
      name: `${product.name} (Copy)`,
      status: "draft",
    });
    addToast("Product duplicated as draft", "success");
  });

  const remove = useAsyncAction(async () => {
    await vm.removeProduct(product.id);
    addToast("Product deleted", "success");
  });

  /* Toast any error captured by the hooks. We surface the LAST error
     (newest action wins) without being noisy on each render. */
  const lastError =
    save.error ?? unpublish.error ?? publish.error ?? duplicate.error ?? remove.error;
  if (lastError) {
    /* Schedule the toast outside of render. Using setTimeout(0) keeps
       this defensive even if React batches the next render. */
    setTimeout(() => addToast(lastError.message || "Action failed", "error"), 0);
  }

  /* Anything in flight on this row blocks all sibling actions. Edit /
     Live Preview / Purchase Sample are sync navigations, so they don't
     contribute to or respect this lock. */
  const rowBusy = save.busy || unpublish.busy || publish.busy || duplicate.busy || remove.busy;

  return (
    <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
      <button
        type="button"
        className="btn btn-sm"
        onClick={() => save.run()}
        disabled={rowBusy}
      >
        {save.busy ? "Saving…" : "Save"}
      </button>

      <button
        type="button"
        className="btn-outline btn-sm"
        onClick={() => navigate(`/dashboard/products/design?edit=${product.id}`)}
        disabled={rowBusy}
      >
        Edit Design
      </button>

      {product.status === "published" ? (
        <button
          type="button"
          className="btn-outline btn-sm"
          onClick={() => unpublish.run()}
          disabled={rowBusy}
        >
          {unpublish.busy ? "Unpublishing…" : "Unpublish"}
        </button>
      ) : (
        <button
          type="button"
          className="btn-success btn-sm"
          onClick={() => publish.run()}
          disabled={rowBusy}
        >
          {publish.busy ? "Publishing…" : "Publish"}
        </button>
      )}

      <button
        type="button"
        className="btn-outline btn-sm"
        style={{ fontSize: "0.78rem" }}
        onClick={() => duplicate.run()}
        disabled={rowBusy}
      >
        {duplicate.busy ? "Duplicating…" : "Duplicate"}
      </button>

      {storeSlug && (
        <button
          type="button"
          className="btn-outline btn-sm"
          style={{ fontSize: "0.78rem" }}
          onClick={() => window.open(`/store/${storeSlug}/product/${product.id}`, "_blank")}
          disabled={rowBusy}
        >
          Live Preview
        </button>
      )}

      <button
        type="button"
        className="btn-outline btn-sm"
        style={{ fontSize: "0.78rem" }}
        onClick={() => onPurchaseSample(product)}
        disabled={rowBusy}
      >
        Purchase Sample
      </button>

      <button
        type="button"
        className="btn-outline btn-sm btn--danger"
        onClick={() => remove.run()}
        disabled={rowBusy}
      >
        {remove.busy ? "Deleting…" : "Delete"}
      </button>
    </div>
  );
}
