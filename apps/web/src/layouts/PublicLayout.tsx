import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";

export function PublicLayout() {
  const location = useLocation();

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
    </main>
  );
}
