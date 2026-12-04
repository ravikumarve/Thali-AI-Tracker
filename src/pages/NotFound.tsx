import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import { Link } from "react-router";

export default function NotFound() {
  return (
    <motion.main
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="grid min-h-screen place-items-center px-4 py-10"
    >
      <div className="clay-lg w-full max-w-md p-8 text-center">
        <div className="flex justify-center">
          <BrandMark className="size-14" />
        </div>
        <p className="mt-5 font-display text-5xl font-extrabold text-primary">404</p>
        <h1 className="mt-2 font-display text-2xl font-extrabold">
          This plate is empty
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          The page you were looking for isn’t on the menu. Let’s get you back to
          your thali.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button asChild className="flex-1">
            <Link to="/">Back home</Link>
          </Button>
          <Button asChild variant="secondary" className="flex-1">
            <Link to="/today">Open app</Link>
          </Button>
        </div>
      </div>
    </motion.main>
  );
}
