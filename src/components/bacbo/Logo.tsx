import { memo } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/** Wordmark limpo — identidade Bac Bo Live. */
export const Logo = memo(function Logo({ className }: { className?: string }) {
  return (
    <motion.div
      className={cn("flex flex-col items-center justify-center text-center", className)}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      <span className="font-display text-[1.625rem] font-bold leading-none tracking-[0.16em] text-foreground sm:text-[1.75rem] text-center pl-[0.16em]">
        BAC BO
      </span>
      <span className="mt-2 flex items-center justify-center gap-2.5 text-[0.625rem] font-semibold uppercase tracking-[0.42em] text-muted-foreground pl-[0.42em]">
        <span className="h-px w-7 bg-gradient-to-r from-transparent to-player" />
        Live
        <span className="h-px w-7 bg-gradient-to-l from-transparent to-banker" />
      </span>
    </motion.div>
  );
});
