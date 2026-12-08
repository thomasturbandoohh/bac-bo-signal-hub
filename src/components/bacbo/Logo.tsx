import { memo } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/** Wordmark Bac Bo Live: "BAC BO" em branco e "LIVE" em dourado. */
export const Logo = memo(function Logo({
  className,
  size = "md",
}: {
  className?: string;
  size?: "md" | "lg";
}) {
  const lg = size === "lg";
  return (
    <motion.div
      className={cn("flex flex-col items-center justify-center text-center", className)}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      <span
        className={cn(
          "pl-[0.14em] font-display font-black leading-none tracking-[0.14em] text-foreground drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)]",
          lg ? "text-[2rem] sm:text-[2.25rem]" : "text-[1.25rem] sm:text-[1.375rem]",
        )}
      >
        BAC BO
      </span>
      <span
        className={cn(
          "flex items-center justify-center gap-2 pl-[0.42em] font-bold uppercase tracking-[0.42em] text-tie-glow",
          lg ? "mt-2.5 text-[0.6875rem]" : "mt-1.5 text-[0.5625rem]",
        )}
      >
        <span className={cn("h-px bg-gradient-to-r from-transparent to-player-glow", lg ? "w-8" : "w-5")} />
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-tie-glow shadow-[0_0_8px_var(--tie-glow)]" />
          Live
        </span>
        <span className={cn("h-px bg-gradient-to-l from-transparent to-banker-glow", lg ? "w-8" : "w-5")} />
      </span>
    </motion.div>
  );
});
