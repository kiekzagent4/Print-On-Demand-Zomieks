import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { API_BASE, resolveAssetUrl } from "../../lib/api";
import { StorefrontShell } from "../../components/StorefrontShell";
import type { ShellTheme, ShellSettings } from "../../components/StorefrontShell";

type BlogPost = {
  id: string;
  title: string;
  slug: string;
  content?: string;
  excerpt: string;
  cover_image_url: string | null;
  published_at: string;
};

type StoreData = {
  sellerId: string;
  storeName: string;
  settings: ShellSettings;
  theme: ShellTheme;
  planCode: string;
};

export function StoreBlogPage() {
  const { storeSlug, postSlug } = useParams<{ storeSlug: string; postSlug?: string }>();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [singlePost, setSinglePost] = useState<BlogPost | null>(null);
  const [store, setStore] = useState<StoreData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!storeSlug) return;
    // Fetch store info for shell
    fetch(`${API_BASE}/stores/${storeSlug}`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data) setStore(data); })
      .catch(() => {});

    // Fetch blog posts
    fetch(`${API_BASE}/stores/${storeSlug}/blog`)
      .then((r) => r.ok ? r.json() : { posts: [] })
      .then((data) => {
        const allPosts = data.posts || [];
        setPosts(allPosts);
        if (postSlug) {
          const found = allPosts.find((p: BlogPost) => p.slug === postSlug || p.id === postSlug);
          if (found) {
            // Fetch full content
            setSinglePost(found);
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [storeSlug, postSlug]);

  const content = (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: "2rem 1rem", minHeight: "60vh" }}>
      {loading ? (
        <div style={{ textAlign: "center", padding: "4rem" }}><div className="spinner" /></div>
      ) : postSlug && singlePost ? (
        /* Single post view */
        <article>
          <Link to={`/store/${storeSlug}/blog`} style={{ color: "#6366f1", fontSize: "0.85rem", textDecoration: "none", marginBottom: 16, display: "inline-block" }}>
            ← Back to blog
          </Link>
          {singlePost.cover_image_url && (
            <img src={resolveAssetUrl(singlePost.cover_image_url) || ""} alt={singlePost.title}
              style={{ width: "100%", borderRadius: 12, marginBottom: 20, maxHeight: 400, objectFit: "cover" }} />
          )}
          <h1 style={{ fontSize: "2rem", fontWeight: 800, marginBottom: 8, color: "#111827" }}>{singlePost.title}</h1>
          <time style={{ fontSize: "0.82rem", color: "#9ca3af", display: "block", marginBottom: 24 }}>
            {new Date(singlePost.published_at).toLocaleDateString("en-ZA", { year: "numeric", month: "long", day: "numeric" })}
          </time>
          <div style={{ fontSize: "1rem", lineHeight: 1.8, color: "#374151", whiteSpace: "pre-wrap" }}>
            {singlePost.content || singlePost.excerpt || "No content yet."}
          </div>
        </article>
      ) : (
        /* Blog listing */
        <>
          <h1 style={{ fontSize: "1.8rem", fontWeight: 800, marginBottom: 8, color: "#111827" }}>Blog</h1>
          <p style={{ color: "#6b7280", marginBottom: 32, fontSize: "0.9rem" }}>
            Latest posts from {store?.storeName || "this store"}
          </p>
          {posts.length === 0 ? (
            <div style={{ textAlign: "center", padding: "3rem", color: "#9ca3af" }}>
              <div style={{ fontSize: "3rem", marginBottom: 12 }}>📝</div>
              <p>No blog posts yet.</p>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 24 }}>
              {posts.map((post) => (
                <Link key={post.id} to={`/store/${storeSlug}/blog/${post.slug}`}
                  style={{ textDecoration: "none", color: "inherit", display: "flex", gap: 16, padding: 16, borderRadius: 12, border: "1px solid #e5e7eb", background: "#fff", transition: "box-shadow 0.2s" }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = "0 4px 16px rgba(0,0,0,0.08)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = "none"; }}>
                  {post.cover_image_url && (
                    <img src={resolveAssetUrl(post.cover_image_url) || ""} alt={post.title}
                      style={{ width: 120, height: 90, objectFit: "cover", borderRadius: 8, flexShrink: 0 }} />
                  )}
                  <div>
                    <h2 style={{ margin: "0 0 4px", fontSize: "1.1rem", fontWeight: 700, color: "#111827" }}>{post.title}</h2>
                    <time style={{ fontSize: "0.75rem", color: "#9ca3af" }}>
                      {new Date(post.published_at).toLocaleDateString("en-ZA")}
                    </time>
                    {post.excerpt && <p style={{ margin: "6px 0 0", fontSize: "0.85rem", color: "#6b7280", lineHeight: 1.4 }}>{post.excerpt}</p>}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );

  if (!store) return content;

  return (
    <StorefrontShell
      storeSlug={storeSlug || null}
      storeName={store.storeName}
      settings={store.settings}
      theme={store.theme}
      sellerPlanCode={store.planCode}
      themeIsFree={true}
    >
      {content}
    </StorefrontShell>
  );
}
