import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AgplSourceLink } from "../components/AgplSourceLink";

export function PublicLayout() {
  const location = useLocation();
  // Landing page renders its own full footer which already includes the Source link.
  const showMinimalFooter = location.pathname !== "/";

  return (
    <main className="public-content">
      <AnimatePresence mode="wait">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
          style={{ width: "100%", height: "100%" }}
        >
          <Outlet />
        </motion.div>
      </AnimatePresence>
      {showMinimalFooter && (
        <div
          style={{
            padding: "0.75rem 1rem",
            textAlign: "center",
            borderTop: "1px solid rgba(148, 163, 184, 0.15)",
            background: "transparent",
          }}
        >
          <AgplSourceLink />
        </div>
      )}
    </main>
  );
}
