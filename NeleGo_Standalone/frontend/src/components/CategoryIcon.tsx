/** Shared categoryicon component. */
import { Landmark, Mountain, Waves, Compass } from "lucide-react";

export default function CategoryIcon({ category, size = 16 }: { category: string; size?: number }) {
  const C =
    category === "heritage"
      ? Landmark
      : category === "coast"
        ? Waves
        : category === "all"
          ? Compass
          : Mountain;
  return <C size={size} strokeWidth={1.6} />;
}
